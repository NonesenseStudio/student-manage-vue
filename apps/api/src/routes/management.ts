import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getBearerToken, getSessionUser } from "../services/auth";
import {
  hashPassword,
  isValidPasswordInput,
  usernamePattern,
} from "../services/password";
import type { Bindings } from "../types/bindings";

type Variables = {
  user: { id: string; username: string; role: "admin" | "teacher" | "student" };
};
export const managementRoutes = new Hono<{
  Bindings: Bindings;
  Variables: Variables;
}>();

managementRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  const secret = c.env.JWT_SECRET;
  if (!secret || secret.length < 32)
    return c.json({ error: "登录服务尚未配置。" }, 503);
  const session = await getSessionUser(
    c.env.DB,
    getBearerToken(c.req.header("Authorization")),
    secret,
  );
  if (session.state !== "active") return c.json({ error: "请先登录。" }, 401);
  if (session.user.role !== "admin")
    return c.json({ error: "没有操作权限。" }, 403);
  c.set("user", session.user);
  if (!["GET", "HEAD"].includes(c.req.method)) {
    const site = c.req.header("Sec-Fetch-Site");
    if (site && site !== "same-origin" && site !== "none")
      return c.json({ error: "不允许跨站请求。" }, 403);
    if (
      ["POST", "PUT", "PATCH"].includes(c.req.method) &&
      c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase() !==
        "application/json"
    )
      return c.json({ error: "请求需使用 JSON 格式。" }, 415);
  }
  await next();
});
managementRoutes.use(
  "*",
  bodyLimit({
    maxSize: 16384,
    onError: (c) => c.json({ error: "请求过大。" }, 413),
  }),
);

const codePattern = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/;
const identities = ["admin", "teacher", "student"];
const cleanText = (value: unknown, max: number) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= max;
async function jsonBody(req: { json: () => Promise<unknown> }) {
  const value = await req.json().catch(() => null);
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function pagination(page: unknown, size: unknown) {
  const p = page === undefined ? 1 : page,
    s = size === undefined ? 20 : size;
  return typeof p === "number" &&
    Number.isSafeInteger(p) &&
    p > 0 &&
    typeof s === "number" &&
    Number.isSafeInteger(s) &&
    s > 0 &&
    s <= 100 &&
    Number.isSafeInteger((p - 1) * s)
    ? { limit: s, offset: (p - 1) * s, page: p }
    : null;
}
async function validRoles(db: D1Database, ids: unknown): Promise<boolean> {
  if (
    !Array.isArray(ids) ||
    ids.length > 100 ||
    ids.some((id) => typeof id !== "string" || !id) ||
    new Set(ids).size !== ids.length
  )
    return false;
  if (!ids.length) return true;
  const result = await db
    .prepare(
      `SELECT COUNT(*) AS count FROM roles WHERE id IN (${ids.map(() => "?").join(",")})`,
    )
    .bind(...ids)
    .first<{ count: number }>();
  return result?.count === ids.length;
}
async function userDetails(db: D1Database, id: string) {
  const user = await db
    .prepare("SELECT id, username, role, disabled FROM users WHERE id = ?")
    .bind(id)
    .first();
  if (!user) return null;
  const roles = await db
    .prepare(
      "SELECT roles.id, roles.code, roles.name FROM roles JOIN user_roles ON roles.id = user_roles.role_id WHERE user_roles.user_id = ? ORDER BY roles.code",
    )
    .bind(id)
    .all();
  return { ...user, roles: roles.results };
}

managementRoutes.post("/users/page", async (c) => {
  const body = await jsonBody(c.req);
  if (!body) return c.json({ error: "查询参数不正确。" }, 400);
  const paging = pagination(body.page, body.pageSize);
  const role = body.role ?? "";
  const disabled = body.disabled ?? "";
  if (
    !paging ||
    typeof role !== "string" ||
    (role && !identities.includes(role)) ||
    !["", "0", "1"].includes(disabled as string) ||
    (body.username != null && typeof body.username !== "string")
  )
    return c.json({ error: "查询参数不正确。" }, 400);
  const name = typeof body.username === "string" ? body.username.trim() : "";
  if (name.length > 64) return c.json({ error: "查询参数不正确。" }, 400);
  const where =
    "WHERE (? = '' OR instr(lower(username), lower(?)) > 0) AND (? = '' OR role = ?) AND (? = '' OR disabled = ?)";
  const params = [
    name,
    name,
    role ?? "",
    role ?? "",
    disabled ?? "",
    disabled ?? "",
  ];
  const count = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total FROM users ${where}`,
  )
    .bind(...params)
    .first<{ total: number }>();
  const rows = await c.env.DB.prepare(
    `SELECT id, username, role, disabled FROM users ${where} ORDER BY username, id LIMIT ? OFFSET ?`,
  )
    .bind(...params, paging.limit, paging.offset)
    .all();
  return c.json({
    items: rows.results,
    total: count?.total ?? 0,
    page: paging.page,
    pageSize: paging.limit,
  });
});
managementRoutes.get("/users/:id", async (c) => {
  const user = await userDetails(c.env.DB, c.req.param("id"));
  return user ? c.json({ user }) : c.json({ error: "用户不存在。" }, 404);
});
managementRoutes.post("/users", async (c) => {
  const body = await jsonBody(c.req);
  if (
    !body ||
    typeof body.username !== "string" ||
    !usernamePattern.test(body.username.trim()) ||
    !isValidPasswordInput(body.password) ||
    typeof body.role !== "string" ||
    !identities.includes(body.role) ||
    (body.disabled !== undefined && typeof body.disabled !== "boolean") ||
    !(await validRoles(c.env.DB, body.roleIds ?? [body.role]))
  )
    return c.json({ error: "用户信息不正确。" }, 400);
  if (
    !c.env.PASSWORD_PEPPER ||
    c.env.PASSWORD_PEPPER.length < 32 ||
    c.env.PASSWORD_PEPPER === c.env.JWT_SECRET
  )
    return c.json({ error: "登录服务尚未配置。" }, 503);
  const username = body.username.trim();
  if (
    await c.env.DB.prepare("SELECT id FROM users WHERE username = ?")
      .bind(username)
      .first()
  )
    return c.json({ error: "用户名已存在。" }, 409);
  const id = crypto.randomUUID(),
    roleIds = (body.roleIds ?? [body.role]) as string[];
  const hash = await hashPassword(body.password, c.env.PASSWORD_PEPPER);
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO users (id, username, password_hash, role, disabled) VALUES (?, ?, ?, ?, ?)",
      ).bind(id, username, hash, body.role, body.disabled ? 1 : 0),
      ...roleIds.map((roleId) =>
        c.env.DB.prepare(
          "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
        ).bind(id, roleId),
      ),
    ]);
  } catch {
    return c.json({ error: "用户名已存在或角色不可用。" }, 409);
  }
  return c.json({ user: await userDetails(c.env.DB, id) }, 201);
});
managementRoutes.put("/users/:id", async (c) => {
  const id = c.req.param("id"),
    body = await jsonBody(c.req);
  const current = await c.env.DB.prepare(
    "SELECT id, role FROM users WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; role: string }>();
  if (!current) return c.json({ error: "用户不存在。" }, 404);
  if (
    !body ||
    typeof body.username !== "string" ||
    !usernamePattern.test(body.username.trim()) ||
    typeof body.disabled !== "boolean" ||
    !(await validRoles(c.env.DB, body.roleIds)) ||
    (body.password !== undefined && !isValidPasswordInput(body.password))
  )
    return c.json({ error: "用户信息不正确。" }, 400);
  if (id === c.get("user").id && body.disabled)
    return c.json({ error: "不能停用当前账号。" }, 400);
  if (
    await c.env.DB.prepare(
      "SELECT id FROM users WHERE username = ? AND id != ?",
    )
      .bind(body.username.trim(), id)
      .first()
  )
    return c.json({ error: "用户名已存在。" }, 409);
  if (
    body.password !== undefined &&
    (!c.env.PASSWORD_PEPPER ||
      c.env.PASSWORD_PEPPER.length < 32 ||
      c.env.PASSWORD_PEPPER === c.env.JWT_SECRET)
  )
    return c.json({ error: "登录服务尚未配置。" }, 503);
  const hash =
    body.password !== undefined
      ? await hashPassword(body.password as string, c.env.PASSWORD_PEPPER!)
      : null;
  const statements = [
    c.env.DB.prepare(
      "UPDATE users SET username = ?, disabled = ?, password_hash = COALESCE(?, password_hash) WHERE id = ?",
    ).bind(body.username.trim(), body.disabled ? 1 : 0, hash, id),
    c.env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(id),
    ...(body.roleIds as string[]).map((roleId) =>
      c.env.DB.prepare(
        "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
      ).bind(id, roleId),
    ),
  ];
  if (hash || body.disabled)
    statements.push(
      c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
    );
  try {
    await c.env.DB.batch(statements);
  } catch {
    return c.json({ error: "用户名已存在或角色不可用。" }, 409);
  }
  return c.json({ user: await userDetails(c.env.DB, id) });
});
managementRoutes.delete("/users/:id", async (c) => {
  const id = c.req.param("id");
  if (id === c.get("user").id)
    return c.json({ error: "不能删除当前账号。" }, 400);
  try {
    const result = await c.env.DB.prepare("DELETE FROM users WHERE id = ?")
      .bind(id)
      .run();
    return result.meta.changes
      ? c.body(null, 204)
      : c.json({ error: "用户不存在。" }, 404);
  } catch {
    return c.json({ error: "该用户关联的资料仍在使用，无法删除。" }, 409);
  }
});

managementRoutes.post("/roles/page", async (c) => {
  const body = await jsonBody(c.req);
  if (!body) return c.json({ error: "查询参数不正确。" }, 400);
  const paging = pagination(body.page, body.pageSize);
  if (!paging || (body.name != null && typeof body.name !== "string"))
    return c.json({ error: "查询参数不正确。" }, 400);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length > 100) return c.json({ error: "查询参数不正确。" }, 400);
  const count = await c.env.DB.prepare(
    "SELECT COUNT(*) AS total FROM roles WHERE ? = '' OR instr(lower(name), lower(?)) > 0",
  )
    .bind(name, name)
    .first<{ total: number }>();
  const rows = await c.env.DB.prepare(
    "SELECT id, code, name, description, builtin FROM roles WHERE ? = '' OR instr(lower(name), lower(?)) > 0 ORDER BY builtin DESC, code LIMIT ? OFFSET ?",
  )
    .bind(name, name, paging.limit, paging.offset)
    .all();
  return c.json({
    items: rows.results,
    total: count?.total ?? 0,
    page: paging.page,
    pageSize: paging.limit,
  });
});
managementRoutes.get("/roles/:id", async (c) => {
  const role = await c.env.DB.prepare(
    "SELECT id, code, name, description, builtin FROM roles WHERE id = ?",
  )
    .bind(c.req.param("id"))
    .first();
  return role ? c.json({ role }) : c.json({ error: "角色不存在。" }, 404);
});
managementRoutes.post("/roles", async (c) => {
  const body = await jsonBody(c.req);
  if (
    !body ||
    typeof body.code !== "string" ||
    !codePattern.test(body.code) ||
    !cleanText(body.name, 100) ||
    (body.description !== undefined &&
      (typeof body.description !== "string" || body.description.length > 500))
  )
    return c.json({ error: "角色信息不正确。" }, 400);
  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      "INSERT INTO roles (id, code, name, description) VALUES (?, ?, ?, ?)",
    )
      .bind(id, body.code, (body.name as string).trim(), body.description ?? "")
      .run();
  } catch {
    return c.json({ error: "角色编码已存在。" }, 409);
  }
  return c.json(
    {
      role: {
        id,
        code: body.code,
        name: (body.name as string).trim(),
        description: body.description ?? "",
        builtin: 0,
      },
    },
    201,
  );
});
managementRoutes.put("/roles/:id", async (c) => {
  const id = c.req.param("id"),
    body = await jsonBody(c.req);
  const current = await c.env.DB.prepare(
    "SELECT id, code, builtin FROM roles WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; code: string; builtin: number }>();
  if (!current) return c.json({ error: "角色不存在。" }, 404);
  if (
    !body ||
    typeof body.code !== "string" ||
    !codePattern.test(body.code) ||
    !cleanText(body.name, 100) ||
    typeof body.description !== "string" ||
    body.description.length > 500 ||
    (current.builtin && body.code !== current.code)
  )
    return c.json({ error: "角色信息不正确，内置角色编码不可修改。" }, 400);
  try {
    await c.env.DB.prepare(
      "UPDATE roles SET code = ?, name = ?, description = ? WHERE id = ?",
    )
      .bind(body.code, (body.name as string).trim(), body.description, id)
      .run();
  } catch {
    return c.json({ error: "角色编码已存在。" }, 409);
  }
  return c.json({
    role: {
      id,
      code: body.code,
      name: (body.name as string).trim(),
      description: body.description,
      builtin: current.builtin,
    },
  });
});
managementRoutes.delete("/roles/:id", async (c) => {
  const id = c.req.param("id");
  const role = await c.env.DB.prepare("SELECT builtin FROM roles WHERE id = ?")
    .bind(id)
    .first<{ builtin: number }>();
  if (!role) return c.json({ error: "角色不存在。" }, 404);
  if (role.builtin) return c.json({ error: "内置角色不可删除。" }, 409);
  try {
    await c.env.DB.prepare("DELETE FROM roles WHERE id = ?").bind(id).run();
  } catch {
    return c.json({ error: "角色仍被用户使用，无法删除。" }, 409);
  }
  return c.body(null, 204);
});
