import { Hono } from "hono";
import { classLabel } from "../../../../shared/school";
import { hashPassword } from "../services/password";
import {
  access,
  cleanText,
  jsonBody,
  managementBodyLimit,
  pagination,
  type SignedIn,
} from "./access";

type Identity = "teacher" | "student";
type PersonRow = {
  id: string;
  role: Identity;
  username: string;
  disabled: number;
  name: string | null;
  classId: number | null;
  className: string | null;
  entryYear: number | null;
  classNumber: number | null;
  academicYear: number;
};

const fields =
  "u.id, u.role, u.username, u.disabled, COALESCE(s.name, t.name) AS name, s.class_id AS classId, c.name AS className, c.entry_year AS entryYear, c.class_number AS classNumber, COALESCE(c.archived_year, sy.academic_year) AS academicYear";
const profileJoins =
  "FROM users u LEFT JOIN students s ON s.user_id = u.id LEFT JOIN teachers t ON t.user_id = u.id LEFT JOIN classes c ON c.id = s.class_id CROSS JOIN school_settings sy";
const managedIdentities = "u.role IN ('teacher', 'student')";

function formatPerson({
  entryYear,
  classNumber,
  academicYear,
  className,
  ...person
}: PersonRow) {
  return {
    ...person,
    className:
      className === null
        ? null
        : classLabel(className, entryYear, classNumber, academicYear),
  };
}

function isIdentity(value: unknown): value is Identity {
  return value === "teacher" || value === "student";
}

async function existingClass(db: D1Database, id: unknown, currentId?: string) {
  if (typeof id !== "number" || !Number.isSafeInteger(id)) return false;
  return !!(await db
    .prepare(
      "SELECT id FROM classes WHERE id = ? AND (archived_year IS NULL OR id = (SELECT class_id FROM students WHERE user_id = ?))",
    )
    .bind(id, currentId ?? null)
    .first());
}

function writeProfile(
  db: D1Database,
  id: string,
  role: Identity,
  name: string,
  classId: unknown,
) {
  return role === "student"
    ? db
        .prepare(
          "INSERT INTO students (user_id, name, class_id) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, class_id = excluded.class_id",
        )
        .bind(id, name, classId)
    : db
        .prepare(
          "INSERT INTO teachers (user_id, name) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET name = excluded.name",
        )
        .bind(id, name);
}

async function teacherAssignments(
  db: D1Database,
  id: string,
  role: Identity,
  body: Record<string, unknown>,
) {
  const statements: D1PreparedStatement[] = [];
  const { teachingClassIds, roleIds } = body;
  if (
    role === "student" &&
    (teachingClassIds !== undefined || roleIds !== undefined)
  )
    return null;
  if (teachingClassIds !== undefined) {
    if (
      !Array.isArray(teachingClassIds) ||
      teachingClassIds.some((classId) => !Number.isSafeInteger(classId)) ||
      new Set(teachingClassIds).size !== teachingClassIds.length
    )
      return null;
    const classes = JSON.stringify(teachingClassIds);
    const available = await db
      .prepare(
        "SELECT COUNT(*) AS count FROM classes WHERE archived_year IS NULL AND id IN (SELECT value FROM json_each(?))",
      )
      .bind(classes)
      .first<{ count: number }>();
    if (available?.count !== teachingClassIds.length) return null;
    statements.push(
      db
        .prepare(
          "DELETE FROM teaching_assignments WHERE teacher_id = ? AND class_id IN (SELECT id FROM classes WHERE archived_year IS NULL)",
        )
        .bind(id),
      db
        .prepare(
          "INSERT INTO teaching_assignments (teacher_id, class_id) SELECT ?, value FROM json_each(?)",
        )
        .bind(id, classes),
    );
  }
  if (roleIds !== undefined) {
    if (
      !Array.isArray(roleIds) ||
      roleIds.some((roleId) => typeof roleId !== "string") ||
      new Set(roleIds).size !== roleIds.length
    )
      return null;
    const roles = JSON.stringify(roleIds);
    const available = await db
      .prepare(
        "SELECT COUNT(*) AS count FROM roles WHERE builtin = 0 AND id IN (SELECT value FROM json_each(?))",
      )
      .bind(roles)
      .first<{ count: number }>();
    if (available?.count !== roleIds.length) return null;
    statements.push(
      db
        .prepare(
          "DELETE FROM user_roles WHERE user_id = ? AND role_id IN (SELECT id FROM roles WHERE builtin = 0)",
        )
        .bind(id),
      db
        .prepare(
          "INSERT INTO user_roles (user_id, role_id) SELECT ?, value FROM json_each(?)",
        )
        .bind(id, roles),
    );
  }
  return statements;
}

export const userRoutes = new Hono<SignedIn>();
userRoutes.use("*", managementBodyLimit);

userRoutes.post("/page", access("system:user:list"), async (c) => {
  const body = await jsonBody(c.req);
  const paging = body && pagination(body.page, body.pageSize);
  const keyword = body?.keyword ?? "";
  const role = body?.role ?? null;
  const classId = body?.classId ?? null;
  const disabled = body?.disabled ?? null;
  if (
    !paging ||
    typeof keyword !== "string" ||
    keyword.length > 100 ||
    (role !== null && !isIdentity(role)) ||
    (classId !== null &&
      (typeof classId !== "number" || !Number.isSafeInteger(classId))) ||
    (disabled !== null && disabled !== 0 && disabled !== 1)
  )
    return c.json({ error: "查询条件不正确。" }, 400);

  const term = keyword.trim();
  const where = [
    managedIdentities,
    "(? = '' OR instr(lower(u.username), lower(?)) > 0 OR instr(COALESCE(s.name, t.name), ?) > 0)",
  ];
  const params: (string | number)[] = [term, term, term];
  if (role !== null) {
    where.push("u.role = ?");
    params.push(role);
  }
  if (disabled !== null) {
    where.push("u.disabled = ?");
    params.push(disabled);
  }
  if (classId !== null) {
    where.push(
      "(s.class_id = ? OR EXISTS (SELECT 1 FROM teaching_assignments ta WHERE ta.class_id = ? AND ta.teacher_id = u.id) OR EXISTS (SELECT 1 FROM classes WHERE id = ? AND u.id IN (head_teacher_id, archived_head_teacher_id)))",
    );
    params.push(classId, classId, classId);
  }
  const filter = profileJoins + " WHERE " + where.join(" AND ");
  const [count, rows] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare("SELECT COUNT(*) AS total " + filter).bind(...params),
    c.env.DB.prepare(
      "SELECT " +
        fields +
        " " +
        filter +
        " ORDER BY u.username, u.id LIMIT ? OFFSET ?",
    ).bind(...params, paging.limit, paging.offset),
  ]);
  return c.json({
    items: rows.results.map((row) => formatPerson(row as PersonRow)),
    total: Number(count.results[0]?.total ?? 0),
    page: paging.page,
    pageSize: paging.limit,
  });
});

userRoutes.get("/role-options", access("system:user:list"), async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, name FROM roles WHERE builtin = 0 ORDER BY name, id",
  ).all();
  return c.json({ items: results });
});

userRoutes.get("/:id", access("system:user:list"), async (c) => {
  const id = c.req.param("id");
  const row = await c.env.DB.prepare(
    "SELECT " +
      fields +
      " " +
      profileJoins +
      " WHERE " +
      managedIdentities +
      " AND u.id = ?",
  )
    .bind(id)
    .first<PersonRow>();
  if (!row) return c.json({ error: "用户不存在。" }, 404);
  const person = formatPerson(row);
  if (row.role === "student") return c.json({ person });
  const [assignments, roles] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare(
      "SELECT ta.class_id FROM teaching_assignments ta JOIN classes c ON c.id = ta.class_id WHERE ta.teacher_id = ? AND c.archived_year IS NULL",
    ).bind(id),
    c.env.DB.prepare(
      "SELECT r.id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? AND r.builtin = 0",
    ).bind(id),
  ]);
  return c.json({
    person: {
      ...person,
      teachingClassIds: assignments.results.map(
        (assignment) => assignment.class_id,
      ),
      roleIds: roles.results.map((role) => role.id),
    },
  });
});

userRoutes.post("/", access("system:user:add"), async (c) => {
  const body = await jsonBody(c.req);
  const username = typeof body?.username === "string" ? body.username : "";
  if (!body || !cleanText(body.name, 100) || !isIdentity(body.role))
    return c.json({ error: "请填写姓名、有效的登录名和账号身份。" }, 400);
  const role = body.role;
  if (!/^[0-9]{1,64}$/.test(username))
    return c.json(
      {
        error:
          role === "student"
            ? "学号须为 1 至 64 位数字。"
            : "工号须为 1 至 64 位数字。",
      },
      400,
    );
  if (role === "student" && !(await existingClass(c.env.DB, body.classId)))
    return c.json({ error: "请选择可用的班级。" }, 400);
  const id = crypto.randomUUID();
  const assignments = await teacherAssignments(c.env.DB, id, role, body);
  if (!assignments) return c.json({ error: "任课班级或权限角色不可用。" }, 400);
  const pepper = c.env.PASSWORD_PEPPER;
  if (!pepper || pepper.length < 32 || pepper === c.env.JWT_SECRET)
    return c.json({ error: "登录服务尚未配置。" }, 503);
  const password = crypto.randomUUID();
  const hash = await hashPassword(password, pepper);
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO users (id, username, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 1)",
      ).bind(id, username, hash, role),
      writeProfile(c.env.DB, id, role, body.name.trim(), body.classId),
      c.env.DB.prepare(
        "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
      ).bind(id, role),
      ...assignments,
    ]);
  } catch {
    return c.json({ error: "登录名已存在，或班级、角色已变更。" }, 409);
  }
  return c.json({ id, username, password }, 201);
});

userRoutes.put("/:id", access("system:user:edit"), async (c) => {
  const id = c.req.param("id");
  const body = await jsonBody(c.req);
  if (!body || !cleanText(body.name, 100) || typeof body.disabled !== "boolean")
    return c.json({ error: "请填写姓名和账号状态。" }, 400);
  const account = await c.env.DB.prepare(
    "SELECT u.role FROM users u WHERE " + managedIdentities + " AND u.id = ?",
  )
    .bind(id)
    .first<{ role: Identity }>();
  if (!account) return c.json({ error: "用户不存在。" }, 404);
  if (body.role !== undefined && body.role !== account.role)
    return c.json({ error: "账号身份在开户时确定。" }, 400);
  if (
    account.role === "student" &&
    !(await existingClass(c.env.DB, body.classId, id))
  )
    return c.json({ error: "请选择可用的班级。" }, 400);
  const assignments = await teacherAssignments(
    c.env.DB,
    id,
    account.role,
    body,
  );
  if (!assignments) return c.json({ error: "任课班级或权限角色不可用。" }, 400);
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE users SET disabled = ? WHERE id = ? AND role = ?",
      ).bind(Number(body.disabled), id, account.role),
      writeProfile(c.env.DB, id, account.role, body.name.trim(), body.classId),
      ...assignments,
    ]);
  } catch {
    return c.json({ error: "班级或角色已变更，请刷新后重试。" }, 409);
  }
  return c.body(null, 204);
});

userRoutes.post(
  "/:id/reset-password",
  access("system:user:resetPwd"),
  async (c) => {
    const pepper = c.env.PASSWORD_PEPPER;
    if (!pepper || pepper.length < 32 || pepper === c.env.JWT_SECRET)
      return c.json({ error: "登录服务尚未配置。" }, 503);
    const password = crypto.randomUUID();
    const hash = await hashPassword(password, pepper);
    const account = await c.env.DB.prepare(
      "UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ? AND role IN ('teacher', 'student') RETURNING username",
    )
      .bind(hash, c.req.param("id"))
      .first<{ username: string }>();
    return account
      ? c.json({ username: account.username, password })
      : c.json({ error: "用户不存在。" }, 404);
  },
);
