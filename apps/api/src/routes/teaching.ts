import { audited } from "../services/audit";
import { Hono } from "hono";
import {
  access,
  cleanText,
  jsonBody,
  managementBodyLimit,
  type SignedIn,
} from "./access";

export const teachingRoutes = new Hono<SignedIn>();
teachingRoutes.use("*", managementBodyLimit);
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= min &&
  value <= max;

teachingRoutes.get("/overview", access("school:teaching:list"), async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT
    (SELECT COUNT(*) FROM students s JOIN classes c ON c.id=s.class_id JOIN users u ON u.id=s.user_id WHERE c.archived_year IS NULL AND u.disabled=0) AS students,
    (SELECT COUNT(*) FROM teachers t JOIN users u ON u.id=t.user_id WHERE u.disabled=0) AS teachers,
    (SELECT COUNT(*) FROM classes WHERE archived_year IS NULL) AS classes,
    (SELECT COUNT(*) FROM classes WHERE archived_year IS NULL AND head_teacher_id IS NULL) AS vacant,
    (SELECT COUNT(*) FROM classes WHERE archived_year IS NULL AND entry_year+3 <= (SELECT academic_year FROM school_settings WHERE id=1)) AS graduating,
    (SELECT academic_year FROM school_settings WHERE id=1) AS academicYear`,
  ).first();
  return c.json(row);
});

teachingRoutes.get("/subjects", access("school:teaching:list"), async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id,name,enabled FROM subjects ORDER BY name",
  ).all();
  return c.json({ subjects: results });
});

for (const section of ["assignment", "timetable"] as const) {
  teachingRoutes.get(
    "/" + section,
    access(`school:${section}:list`),
    async (c) => {
      if (c.get("user").role !== "admin")
        return c.json({ error: "仅管理员可访问全校教学数据。" }, 403);
      const db = c.env.DB;
      const teacherId = c.req.query("teacherId");
      const classId = Number(c.req.query("classId") || 0);
      const year = Number(
        c.req.query("year") ||
          (await db
            .prepare("SELECT academic_year FROM school_settings WHERE id=1")
            .first("academic_year")),
      );
      const term = Number(c.req.query("term") || 1);
      if (
        !integer(year, 1900, 9998) ||
        !integer(term, 1, 2) ||
        !integer(classId, 0, 2147483647)
      )
        return c.json({ error: "请选择有效学年、学期和班级。" }, 400);
      const filter =
        teacherId && section === "assignment"
          ? "teacher_id=?"
          : "class_id=? AND academic_year=? AND term=?";
      const [subjects, classes, teachers, assignments, entries] =
        await db.batch([
          db.prepare("SELECT id,name,enabled FROM subjects ORDER BY name"),
          db.prepare(
            "SELECT id,name,archived_year AS archivedYear FROM classes ORDER BY archived_year IS NOT NULL,name",
          ),
          db.prepare(
            "SELECT t.user_id AS id,t.name,u.username,t.course_version AS version FROM teachers t JOIN users u ON u.id=t.user_id WHERE u.disabled=0 ORDER BY t.name",
          ),
          db
            .prepare(
              "SELECT id,academic_year AS academicYear,term,class_id AS classId,subject_id AS subjectId,teacher_id AS teacherId FROM course_assignments WHERE " +
                filter,
            )
            .bind(
              ...(teacherId && section === "assignment"
                ? [teacherId]
                : [classId, year, term]),
            ),
          db
            .prepare(
              "SELECT e.id,assignment_id AS assignmentId,weekday,period FROM timetable_entries e JOIN course_assignments a ON e.assignment_id=a.id WHERE a.class_id=? AND a.academic_year=? AND a.term=?",
            )
            .bind(section === "timetable" ? classId : 0, year, term),
        ]);
      return c.json({
        academicYear: year,
        subjects: subjects.results,
        classes: classes.results,
        teachers: teachers.results,
        assignments: assignments.results,
        entries: entries.results,
      });
    },
  );
}

teachingRoutes.put(
  "/teacher-assignments/:teacherId",
  access("school:assignment:edit"),
  async (c) => {
    if (c.get("user").role !== "admin")
      return c.json({ error: "仅管理员可维护教学数据。" }, 403);
    const teacherId = c.req.param("teacherId");
    const body = await jsonBody(c.req);
    const classIds = body?.classIds;
    if (
      !cleanText(teacherId, 100) ||
      !Number.isSafeInteger(body?.version) ||
      !integer(body?.academicYear, 1900, 9998) ||
      !integer(body?.term, 1, 2) ||
      !integer(body?.subjectId, 1, 2147483647) ||
      !Array.isArray(classIds) ||
      classIds.length > 500 ||
      classIds.some((id) => !integer(id, 1, 2147483647)) ||
      new Set(classIds).size !== classIds.length
    )
      return c.json({ error: "请选择有效的学年、学期、科目和班级。" }, 400);

    const { academicYear, term, subjectId } = body;
    const encoded = JSON.stringify(classIds);
    const [teacher, subject, available, conflicts] = await c.env.DB.batch<{
      count: number;
    }>([
      c.env.DB.prepare(
        "SELECT COUNT(*) AS count FROM teachers t JOIN users u ON u.id=t.user_id WHERE t.user_id=? AND u.disabled=0",
      ).bind(teacherId),
      c.env.DB.prepare(
        "SELECT COUNT(*) AS count FROM subjects WHERE id=? AND enabled=1",
      ).bind(subjectId),
      c.env.DB.prepare(
        "SELECT COUNT(*) AS count FROM classes WHERE archived_year IS NULL AND id IN (SELECT value FROM json_each(?))",
      ).bind(encoded),
      c.env.DB.prepare(
        "SELECT COUNT(*) AS count FROM course_assignments WHERE academic_year=? AND term=? AND subject_id=? AND teacher_id<>? AND class_id IN (SELECT value FROM json_each(?))",
      ).bind(academicYear, term, subjectId, teacherId, encoded),
    ]);
    if (
      !teacher.results[0]?.count ||
      !subject.results[0]?.count ||
      available.results[0]?.count !== classIds.length
    )
      return c.json({ error: "教师、科目或班级不存在，或已停用、归档。" }, 409);
    if (conflicts.results[0]?.count)
      return c.json(
        { error: "所选班级中已有其他教师负责该学期科目，请先处理原任课配置。" },
        409,
      );
    try {
      await audited(c.env.DB, c.get("user"), [
        c.env.DB.prepare(
          "UPDATE teachers SET course_version=?+1 WHERE user_id=?",
        ).bind(body.version, teacherId),
        c.env.DB.prepare(
          `DELETE FROM course_assignments WHERE teacher_id=? AND academic_year=? AND term=? AND subject_id=?
        AND class_id IN (SELECT id FROM classes WHERE archived_year IS NULL)
        AND class_id NOT IN (SELECT value FROM json_each(?))`,
        ).bind(teacherId, academicYear, term, subjectId, encoded),
        c.env.DB.prepare(
          `INSERT INTO course_assignments(academic_year,term,class_id,subject_id,teacher_id)
        SELECT ?,?,value,?,? FROM json_each(?) j WHERE NOT EXISTS (
          SELECT 1 FROM course_assignments a WHERE a.academic_year=? AND a.term=? AND a.subject_id=? AND a.class_id=j.value AND a.teacher_id=?
        )`,
        ).bind(
          academicYear,
          term,
          subjectId,
          teacherId,
          encoded,
          academicYear,
          term,
          subjectId,
          teacherId,
        ),
      ]);
    } catch (error) {
      if (String(error).includes("course stale"))
        return c.json({ error: "该教师的任课已变化，请重新打开核对。" }, 409);
      return c.json(
        {
          error:
            "保存失败：班级已有其他任课教师，或取消的任课已用于课表。请刷新或先移除相关课表。",
        },
        409,
      );
    }
    return c.body(null, 204);
  },
);

teachingRoutes.post(
  "/:action",
  async (c, next) => {
    const action = c.req.param("action");
    const permission = action.includes("entry")
      ? "school:timetable:edit"
      : action.includes("assignment")
        ? "school:assignment:edit"
        : "school:teaching:edit";
    return access(permission)(c, next);
  },
  async (c) => {
    if (c.get("user").role !== "admin")
      return c.json({ error: "仅管理员可维护教学数据。" }, 403);
    const body = await jsonBody(c.req);
    if (!body) return c.json({ error: "请求数据不正确。" }, 400);
    const action = c.req.param("action");
    let sql = "";
    let args: (string | number)[] = [];
    if (action === "subject" && cleanText(body.name, 100)) {
      sql = "INSERT INTO subjects(name) VALUES (?)";
      args = [body.name.trim()];
    } else if (
      action === "subject-update" &&
      integer(body.id, 1, 2147483647) &&
      cleanText(body.name, 100) &&
      (body.enabled === 0 || body.enabled === 1)
    ) {
      sql = "UPDATE subjects SET name=?, enabled=? WHERE id=?";
      args = [body.name.trim(), body.enabled, body.id];
    } else if (
      action === "assignment" &&
      integer(body.academicYear, 1900, 9998) &&
      integer(body.term, 1, 2) &&
      integer(body.classId, 1, 2147483647) &&
      integer(body.subjectId, 1, 2147483647) &&
      cleanText(body.teacherId, 100)
    ) {
      sql =
        "INSERT INTO course_assignments(academic_year,term,class_id,subject_id,teacher_id) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM classes WHERE id=? AND archived_year IS NULL) AND EXISTS (SELECT 1 FROM subjects WHERE id=? AND enabled=1) AND EXISTS (SELECT 1 FROM teachers t JOIN users u ON u.id=t.user_id WHERE t.user_id=? AND u.disabled=0)";
      args = [
        body.academicYear,
        body.term,
        body.classId,
        body.subjectId,
        body.teacherId,
        body.classId,
        body.subjectId,
        body.teacherId,
      ];
    } else if (
      action === "entry" &&
      integer(body.assignmentId, 1, 2147483647) &&
      integer(body.weekday, 1, 5) &&
      integer(body.period, 1, 8)
    ) {
      sql =
        "INSERT INTO timetable_entries(assignment_id,weekday,period) VALUES (?,?,?)";
      args = [body.assignmentId, body.weekday, body.period];
    } else if (
      action === "update-entry" &&
      integer(body.id, 1, 2147483647) &&
      integer(body.assignmentId, 1, 2147483647)
    ) {
      sql = `UPDATE timetable_entries SET assignment_id=? WHERE id=? AND EXISTS (
      SELECT 1 FROM course_assignments old JOIN course_assignments next
        ON next.academic_year=old.academic_year AND next.term=old.term AND next.class_id=old.class_id
      WHERE old.id=timetable_entries.assignment_id AND next.id=? AND NOT EXISTS (
        SELECT 1 FROM timetable_entries e JOIN course_assignments other ON other.id=e.assignment_id
        WHERE e.id<>timetable_entries.id AND e.weekday=timetable_entries.weekday AND e.period=timetable_entries.period
          AND other.academic_year=next.academic_year AND other.term=next.term
          AND (other.class_id=next.class_id OR other.teacher_id=next.teacher_id)
      )
    )`;
      args = [body.assignmentId, body.id, body.assignmentId];
    } else if (
      action === "delete-assignment" &&
      integer(body.id, 1, 2147483647)
    ) {
      sql = "DELETE FROM course_assignments WHERE id=?";
      args = [body.id];
    } else if (action === "delete-entry" && integer(body.id, 1, 2147483647)) {
      sql = "DELETE FROM timetable_entries WHERE id=?";
      args = [body.id];
    } else return c.json({ error: "请填写有效的教学数据。" }, 400);
    const timetable = action.includes("entry");
    async function conflict() {
      const clash = await c.env.DB.prepare(
        `SELECT e.weekday,e.period,c.name AS className,t.name AS teacher,s.name AS subject
FROM course_assignments a JOIN course_assignments other ON a.academic_year=other.academic_year AND a.term=other.term
AND (a.teacher_id=other.teacher_id OR a.class_id=other.class_id)
JOIN timetable_entries e ON e.assignment_id=other.id JOIN classes c ON c.id=other.class_id
JOIN teachers t ON t.user_id=other.teacher_id JOIN subjects s ON s.id=other.subject_id
WHERE a.id=? AND e.id<>? AND e.weekday=COALESCE(?,(SELECT weekday FROM timetable_entries WHERE id=?))
AND e.period=COALESCE(?,(SELECT period FROM timetable_entries WHERE id=?)) LIMIT 1`,
      )
        .bind(
          body?.assignmentId,
          body?.id ?? 0,
          action === "entry" ? body?.weekday : null,
          body?.id ?? 0,
          action === "entry" ? body?.period : null,
          body?.id ?? 0,
        )
        .first<{
          weekday: number;
          period: number;
          className: string;
          teacher: string;
          subject: string;
        }>();
      if (clash)
        return {
          code: "TIMETABLE_CONFLICT",
          error: `周${"一二三四五"[clash.weekday - 1]}第 ${clash.period} 节，${clash.className}已有${clash.teacher}的${clash.subject}课，请调整节次或教师。`,
        };
      return {
        code: "TIMETABLE_CONFLICT",
        error: "该节次已有班级或教师安排，请选择其他节次或教师。",
      };
    }
    try {
      const [result] = await audited(c.env.DB, c.get("user"), [
        c.env.DB.prepare(sql).bind(...args),
      ]);
      if (!result?.meta.changes)
        return c.json(
          action === "update-entry"
            ? await conflict()
            : { error: "记录不存在或已停用，请刷新后重试。" },
          409,
        );
      return c.body(null, 204);
    } catch (error) {
      if (!/constraint|conflict|archived/i.test(String(error))) throw error;
      if (/class archived/.test(String(error)))
        return c.json({ error: "已归档班级的课表和任课不可修改。" }, 409);
      if (timetable) return c.json(await conflict(), 409);
      return c.json(
        {
          error:
            action === "delete-assignment"
              ? "请先移除课表中的相关课程。"
              : action === "assignment"
                ? "该班级本学期已配置此科目。"
                : "科目名称已存在。",
        },
        409,
      );
    }
  },
);
