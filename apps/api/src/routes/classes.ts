import { audited } from "../services/audit";
import { Hono } from "hono";
import {
  classLabel,
  gradeLabel,
  maxSchoolYear,
  minSchoolYear,
  schoolYears,
} from "../../../../shared/school";
import {
  access,
  cleanText,
  jsonBody,
  managementBodyLimit,
  type SignedIn,
} from "./access";

type ClassRow = {
  id: number;
  name: string;
  entryYear: number | null;
  classNumber: number | null;
  archivedYear: number | null;
  headTeacherId: string | null;
  headTeacherName: string | null;
};

function inRange(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

function readClass(body: Record<string, unknown> | null) {
  const { entryYear, classNumber } = body ?? {};
  const headTeacherId = body?.headTeacherId ?? null;
  if (
    !inRange(entryYear, minSchoolYear, maxSchoolYear) ||
    !inRange(classNumber, 1, 999) ||
    (headTeacherId !== null && !cleanText(headTeacherId, 100))
  )
    return null;
  return {
    entryYear,
    classNumber,
    headTeacherId,
    name: entryYear + "级" + classNumber + "班",
  };
}

export const classRoutes = new Hono<SignedIn>();
classRoutes.use("*", managementBodyLimit);

classRoutes.get("/", access("system:class:list"), async (c) => {
  const [settings, rows] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare("SELECT academic_year FROM school_settings WHERE id = 1"),
    c.env.DB.prepare(
      "SELECT c.id, c.name,(SELECT COUNT(*) FROM students s WHERE s.class_id=c.id) AS studentCount, c.entry_year AS entryYear, c.class_number AS classNumber, c.archived_year AS archivedYear, c.head_teacher_id AS headTeacherId, t.name AS headTeacherName FROM classes c LEFT JOIN teachers t ON t.user_id = COALESCE(c.head_teacher_id, c.archived_head_teacher_id) ORDER BY c.archived_year IS NOT NULL, c.entry_year DESC, c.class_number, c.name, c.id",
    ),
  ]);
  const academicYear = Number(settings.results[0]?.academic_year);
  return c.json({
    academicYear,
    items: rows.results.map((record) => {
      const row = record as ClassRow;
      return {
        ...row,
        name: classLabel(
          row.name,
          row.entryYear,
          row.classNumber,
          row.archivedYear ?? academicYear,
        ),
        grade: gradeLabel(row.entryYear, academicYear, row.archivedYear),
      };
    }),
  });
});

classRoutes.get("/teacher-options", access("system:class:edit"), async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT t.user_id AS id, t.name, u.username, c.id AS classId FROM teachers t JOIN users u ON u.id = t.user_id LEFT JOIN classes c ON c.head_teacher_id = t.user_id ORDER BY t.name, u.username",
  ).all();
  return c.json({ items: results });
});

classRoutes.put(
  "/school-year",
  access("system:class:schoolYear"),
  async (c) => {
    const body = await jsonBody(c.req);
    if (!inRange(body?.academicYear, minSchoolYear, maxSchoolYear))
      return c.json({ error: "请填写有效的学年起始年份。" }, 400);
    const [result] = await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare(
        "UPDATE school_settings SET academic_year=? WHERE id=1 AND academic_year=?",
      ).bind(body.academicYear, body.previousYear ?? null),
    ]);
    if (!result?.meta.changes)
      return c.json({ error: "当前学年已变化，请刷新后重试。" }, 409);
    return c.body(null, 204);
  },
);

classRoutes.post("/", access("system:class:add"), async (c) => {
  const data = readClass(await jsonBody(c.req));
  if (!data) return c.json({ error: "请填写入学年份和班号。" }, 400);
  try {
    const result = await c.env.DB.prepare(
      "INSERT INTO classes (name, entry_year, class_number, head_teacher_id) VALUES (?, ?, ?, ?)",
    )
      .bind(data.name, data.entryYear, data.classNumber, data.headTeacherId)
      .run();
    return c.json({ id: result.meta.last_row_id }, 201);
  } catch {
    return c.json({ error: "该入学年份和班号已存在，或班主任不可用。" }, 409);
  }
});

classRoutes.put("/:id", access("system:class:edit"), async (c) => {
  const id = Number(c.req.param("id"));
  const data = readClass(await jsonBody(c.req));
  if (!Number.isSafeInteger(id) || !data)
    return c.json({ error: "班级信息不正确。" }, 400);
  try {
    const row = (
      await audited(c.env.DB, c.get("user"), [
        c.env.DB.prepare(
          "UPDATE classes SET name = ?, entry_year = ?, class_number = ?, head_teacher_id = ? WHERE id = ? AND archived_year IS NULL RETURNING id",
        ).bind(
          data.name,
          data.entryYear,
          data.classNumber,
          data.headTeacherId,
          id,
        ),
      ])
    )[0]?.results[0];
    return row
      ? c.body(null, 204)
      : c.json({ error: "班级不存在或已归档。" }, 404);
  } catch {
    return c.json(
      { error: "班号已存在，或该教师不可用或已担任其他班的班主任。" },
      409,
    );
  }
});

classRoutes.post(
  "/archive-batch",
  access("system:class:archive"),
  async (c) => {
    const b = await jsonBody(c.req),
      ids = b?.classIds;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      !ids.every(Number.isSafeInteger) ||
      !Number.isSafeInteger(b?.year)
    )
      return c.json({ error: "请确认待归档班级和学年。" }, 400);
    const [result] = await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare(
        `WITH eligible AS MATERIALIZED (
 SELECT id FROM classes WHERE id IN (SELECT value FROM json_each(?)) AND archived_year IS NULL AND entry_year+?<=? AND ?=(SELECT academic_year FROM school_settings WHERE id=1))
 UPDATE classes SET archived_year=?,archived_head_teacher_id=head_teacher_id,head_teacher_id=NULL
 WHERE id IN eligible AND (SELECT COUNT(*) FROM eligible)=?`,
      ).bind(
        JSON.stringify(ids),
        schoolYears,
        b?.year,
        b?.year,
        b?.year,
        ids.length,
      ),
    ]);
    if (!result?.meta.changes)
      return c.json({ error: "学年或班级状态已变化，请重新确认。" }, 409);
    return c.body(null, 204);
  },
);
classRoutes.post("/:id/archive", access("system:class:archive"), async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isSafeInteger(id))
    return c.json({ error: "班级编号不正确。" }, 400);
  const row = (
    await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare(
        "UPDATE classes SET archived_year = (SELECT academic_year FROM school_settings WHERE id = 1), archived_head_teacher_id = head_teacher_id, head_teacher_id = NULL WHERE id = ? AND archived_year IS NULL AND entry_year + ? <= (SELECT academic_year FROM school_settings WHERE id = 1) RETURNING id",
      ).bind(id, schoolYears),
    ])
  )[0]?.results[0];
  return row
    ? c.body(null, 204)
    : c.json({ error: "该班级尚未满足毕业归档条件，或已经归档。" }, 409);
});

export const classStudentRoutes = new Hono<SignedIn>();
classStudentRoutes.use("*", managementBodyLimit);

classStudentRoutes.get("/", access("school:classStudent:list"), async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT s.user_id AS id, s.name, c.name AS className, c.entry_year AS entryYear, c.class_number AS classNumber, sy.academic_year AS academicYear FROM students s JOIN classes c ON s.class_id = c.id CROSS JOIN school_settings sy WHERE c.head_teacher_id = ? AND c.archived_year IS NULL ORDER BY s.name, s.user_id",
  )
    .bind(c.get("user").id)
    .all<{
      id: string;
      name: string;
      className: string;
      entryYear: number | null;
      classNumber: number | null;
      academicYear: number;
    }>();
  return c.json({
    items: results.map((item) => ({
      id: item.id,
      name: item.name,
      className: classLabel(
        item.className,
        item.entryYear,
        item.classNumber,
        item.academicYear,
      ),
    })),
  });
});

classStudentRoutes.put(
  "/:id",
  access("school:classStudent:edit"),
  async (c) => {
    const body = await jsonBody(c.req);
    if (!cleanText(body?.name, 100))
      return c.json({ error: "请填写学生姓名。" }, 400);
    const row = await c.env.DB.prepare(
      "UPDATE students SET name = ? WHERE user_id = ? AND class_id IN (SELECT id FROM classes WHERE head_teacher_id = ? AND archived_year IS NULL) RETURNING user_id",
    )
      .bind(body.name.trim(), c.req.param("id"), c.get("user").id)
      .first();
    return row ? c.body(null, 204) : c.json({ error: "本班没有该学生。" }, 404);
  },
);
