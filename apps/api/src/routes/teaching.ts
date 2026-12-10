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
    (SELECT COUNT(*) FROM students) AS students,
    (SELECT COUNT(*) FROM teachers) AS teachers,
    (SELECT COUNT(*) FROM classes WHERE archived_year IS NULL) AS classes,
    (SELECT academic_year FROM school_settings WHERE id=1) AS academicYear`,
  ).first();
  return c.json(row);
});

teachingRoutes.get("/", access("school:teaching:list"), async (c) => {
  const statements = [
    "SELECT id, name, enabled FROM subjects ORDER BY name",
    "SELECT id, name, archived_year AS archivedYear FROM classes ORDER BY archived_year IS NOT NULL, name",
    "SELECT t.user_id AS id, t.name, u.username FROM teachers t JOIN users u ON u.id=t.user_id WHERE u.disabled=0 ORDER BY t.name",
    "SELECT id, academic_year AS academicYear, term, class_id AS classId, subject_id AS subjectId, teacher_id AS teacherId FROM course_assignments ORDER BY id DESC",
    "SELECT id, assignment_id AS assignmentId, weekday, period FROM timetable_entries ORDER BY weekday, period",
    "SELECT id, name, academic_year AS academicYear, term FROM exams ORDER BY academic_year DESC, term DESC, id DESC",
    "SELECT id, exam_id AS examId, subject_id AS subjectId, max_score AS maxScore FROM exam_subjects ORDER BY id",
    "SELECT academic_year AS academicYear FROM school_settings WHERE id=1",
  ];
  const results = await c.env.DB.batch<Record<string, unknown>>(
    statements.map((sql) => c.env.DB.prepare(sql)),
  );
  return c.json({
    subjects: results[0]!.results,
    classes: results[1]!.results,
    teachers: results[2]!.results,
    assignments: results[3]!.results,
    entries: results[4]!.results,
    exams: results[5]!.results,
    examSubjects: results[6]!.results,
    academicYear: results[7]!.results[0]?.academicYear,
  });
});

teachingRoutes.put(
  "/teacher-assignments/:teacherId",
  access("school:teaching:edit"),
  async (c) => {
    if (c.get("user").role !== "admin")
      return c.json({ error: "仅管理员可维护教学数据。" }, 403);
    const teacherId = c.req.param("teacherId");
    const body = await jsonBody(c.req);
    const classIds = body?.classIds;
    if (
      !cleanText(teacherId, 100) ||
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
      await c.env.DB.batch([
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
        c.env.DB.prepare(
          "INSERT OR IGNORE INTO teaching_assignments(teacher_id,class_id) SELECT ?,value FROM json_each(?)",
        ).bind(teacherId, encoded),
      ]);
    } catch {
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

teachingRoutes.post("/:action", access("school:teaching:edit"), async (c) => {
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
  } else if (
    action === "exam" &&
    cleanText(body.name, 100) &&
    integer(body.academicYear, 1900, 9998) &&
    integer(body.term, 1, 2)
  ) {
    sql = "INSERT INTO exams(name,academic_year,term) VALUES (?,?,?)";
    args = [body.name.trim(), body.academicYear, body.term];
  } else if (
    action === "exam-subject" &&
    integer(body.examId, 1, 2147483647) &&
    integer(body.subjectId, 1, 2147483647) &&
    typeof body.maxScore === "number" &&
    Number.isFinite(body.maxScore) &&
    body.maxScore > 0 &&
    body.maxScore <= 1000
  ) {
    sql =
      "INSERT INTO exam_subjects(exam_id,subject_id,max_score) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM subjects WHERE id=? AND enabled=1)";
    args = [body.examId, body.subjectId, body.maxScore, body.subjectId];
  } else if (
    action === "score" &&
    integer(body.examSubjectId, 1, 2147483647) &&
    integer(body.classId, 1, 2147483647) &&
    cleanText(body.studentId, 100) &&
    typeof body.score === "number" &&
    Number.isFinite(body.score) &&
    body.score >= 0
  ) {
    sql =
      "INSERT INTO scores(exam_subject_id,student_id,class_id,score) VALUES (?,?,?,?) ON CONFLICT(exam_subject_id,student_id) DO UPDATE SET score=excluded.score WHERE scores.class_id=excluded.class_id";
    args = [body.examSubjectId, body.studentId, body.classId, body.score];
  } else return c.json({ error: "请填写有效的教学数据。" }, 400);
  try {
    const result = await c.env.DB.prepare(sql)
      .bind(...args)
      .run();
    if (!result.meta.changes)
      return c.json({ error: "记录不存在、不可用或历史班级不匹配。" }, 409);
    return c.body(null, 204);
  } catch {
    return c.json(
      {
        error:
          "保存失败：数据重复、关联不可用、成绩超出满分或课表存在班级/教师时间冲突。",
      },
      409,
    );
  }
});

teachingRoutes.get("/scores", access("school:teaching:list"), async (c) => {
  const examSubjectId = Number(c.req.query("examSubjectId"));
  const classId = Number(c.req.query("classId"));
  if (
    !integer(examSubjectId, 1, 2147483647) ||
    !integer(classId, 1, 2147483647)
  )
    return c.json({ error: "请选择考试科目和班级。" }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT s.user_id AS id, s.name, u.username, score.score, score.class_id AS scoreClassId
    FROM students s JOIN users u ON u.id=s.user_id
    LEFT JOIN scores score ON score.student_id=s.user_id AND score.exam_subject_id=? AND score.class_id=?
    WHERE s.class_id=? OR score.class_id=? ORDER BY s.name, u.username`,
  )
    .bind(examSubjectId, classId, classId, classId)
    .all();
  return c.json({ items: results });
});
