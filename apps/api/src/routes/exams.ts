import { Hono } from "hono";
import {
  access,
  cleanText,
  jsonBody,
  batchBodyLimit,
  type SignedIn,
} from "./access";
import { audited } from "../services/audit";

export const examRoutes = new Hono<SignedIn>();
examRoutes.use("*", batchBodyLimit);
const id = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const forbidden = { error: "仅管理员可访问全校考试数据。" };

for (const section of ["exam", "score"] as const) {
  examRoutes.get("/" + section, access(`school:${section}:list`), async (c) => {
    if (c.get("user").role !== "admin") return c.json(forbidden, 403);
    const db = c.env.DB;
    const year = Number(
      c.req.query("year") ||
        (await db
          .prepare("SELECT academic_year FROM school_settings WHERE id=1")
          .first("academic_year")),
    );
    const term = Number(c.req.query("term") || 1);
    if (!id(year) || ![1, 2].includes(term))
      return c.json({ error: "请选择学年和学期。" }, 400);
    const [exams, subjects, classes, options] = await db.batch([
      db
        .prepare(
          `SELECT e.id,e.name,e.state,COUNT(r.student_id) AS total,COUNT(s.student_id) AS done FROM exams e
 LEFT JOIN exam_subjects es ON es.exam_id=e.id LEFT JOIN exam_roster r ON r.exam_subject_id=es.id
 LEFT JOIN scores s ON s.exam_subject_id=es.id AND s.student_id=r.student_id
 WHERE e.academic_year=? AND e.term=? GROUP BY e.id ORDER BY e.id DESC`,
        )
        .bind(year, term),
      db
        .prepare(
          `SELECT es.id,es.exam_id AS examId,s.name,es.max_score AS maxScore FROM exam_subjects es JOIN exams e ON es.exam_id=e.id JOIN subjects s ON es.subject_id=s.id WHERE e.academic_year=? AND e.term=? ORDER BY es.id`,
        )
        .bind(year, term),
      db
        .prepare(
          section === "exam"
            ? "SELECT id,name FROM classes WHERE archived_year IS NULL ORDER BY name"
            : `SELECT DISTINCT c.id,c.name,r.exam_subject_id AS subjectId FROM exam_roster r JOIN classes c ON c.id=r.class_id JOIN exam_subjects es ON es.id=r.exam_subject_id JOIN exams e ON e.id=es.exam_id WHERE e.academic_year=? AND e.term=? ORDER BY c.name`,
        )
        .bind(...(section === "exam" ? [] : [year, term])),
      db.prepare("SELECT id,name FROM subjects WHERE enabled=1 ORDER BY name"),
    ]);
    return c.json({
      year,
      exams: exams.results,
      subjects: subjects.results,
      classes: classes.results,
      options: options.results,
    });
  });
}

examRoutes.post("/exam", access("school:exam:edit"), async (c) => {
  const user = c.get("user"),
    db = c.env.DB;
  if (user.role !== "admin") return c.json(forbidden, 403);
  const b = await jsonBody(c.req);
  let statements: D1PreparedStatement[] = [];
  if (
    b?.action === "create" &&
    cleanText(b.name, 100) &&
    id(b.year) &&
    b.year >= 1900 &&
    b.year <= 9998 &&
    (b.term === 1 || b.term === 2)
  ) {
    statements = [
      db
        .prepare("INSERT INTO exams(name,academic_year,term) VALUES (?,?,?)")
        .bind(b.name.trim(), b.year, b.term),
    ];
  } else if (
    b?.action === "subject" &&
    id(b.examId) &&
    id(b.subjectId) &&
    typeof b.maxScore === "number" &&
    b.maxScore > 0 &&
    b.maxScore <= 1000
  ) {
    statements = [
      db
        .prepare(
          "INSERT INTO exam_subjects(exam_id,subject_id,max_score) SELECT ?,id,? FROM subjects WHERE id=? AND enabled=1",
        )
        .bind(b.examId, b.maxScore, b.subjectId),
    ];
  } else if (
    b?.action === "start" &&
    id(b.examId) &&
    Array.isArray(b.classIds) &&
    b.classIds.length &&
    b.classIds.every(id)
  ) {
    const classes = JSON.stringify(b.classIds);
    statements = [
      db
        .prepare(
          `INSERT INTO exam_roster(exam_subject_id,student_id,class_id)
 SELECT es.id,s.user_id,s.class_id FROM exam_subjects es JOIN exams e ON e.id=es.exam_id CROSS JOIN students s
 WHERE e.id=? AND e.state='draft' AND s.class_id IN (SELECT value FROM json_each(?))
 AND (SELECT COUNT(DISTINCT c.id) FROM classes c JOIN students st ON st.class_id=c.id WHERE c.archived_year IS NULL AND c.id IN (SELECT value FROM json_each(?)))=?`,
        )
        .bind(b.examId, classes, classes, b.classIds.length),
      db
        .prepare(
          "UPDATE exams SET state='open' WHERE id=? AND state='draft' AND EXISTS(SELECT 1 FROM exam_roster r JOIN exam_subjects es ON es.id=r.exam_subject_id WHERE es.exam_id=exams.id)",
        )
        .bind(b.examId),
    ];
  } else if (b && id(b.examId) && typeof b.action === "string") {
    const transition = new Map([
      ["review", ["open", "review"]],
      ["reopen", ["review", "open"]],
      ["publish", ["review", "published"]],
      ["archive", ["published", "archived"]],
    ]).get(b.action);
    if (!transition) return c.json({ error: "考试操作无效。" }, 400);
    statements = [
      db
        .prepare(
          `UPDATE exams SET state=? WHERE id=? AND state=? AND
 EXISTS(SELECT 1 FROM exam_subjects es JOIN exam_roster r ON r.exam_subject_id=es.id WHERE es.exam_id=exams.id)
 AND (?='open' OR NOT EXISTS(SELECT 1 FROM exam_subjects es JOIN exam_roster r ON r.exam_subject_id=es.id
 LEFT JOIN scores s ON s.exam_subject_id=r.exam_subject_id AND s.student_id=r.student_id
 WHERE es.exam_id=exams.id AND s.student_id IS NULL))`,
        )
        .bind(transition[1], b.examId, transition[0], transition[1]),
    ];
  } else return c.json({ error: "请填写完整的考试信息。" }, 400);
  try {
    const result = await audited(db, user, statements);
    if (!result.at(-1)?.meta.changes)
      return c.json(
        {
          error:
            b.action === "start"
              ? "请确认考试已有科目，且所选班级均有学生。"
              : "请检查考试状态和未录入成绩。",
        },
        409,
      );
    return c.body(null, 204);
  } catch (error) {
    if (!/constraint|exam locked/i.test(String(error))) throw error;
    return c.json({ error: "考试或科目重复，或考试已开始。" }, 409);
  }
});

examRoutes.get("/scores", access("school:score:list"), async (c) => {
  if (c.get("user").role !== "admin") return c.json(forbidden, 403);
  const subject = Number(c.req.query("examSubjectId")),
    classId = Number(c.req.query("classId"));
  if (!id(subject) || !id(classId))
    return c.json({ error: "请选择考试科目和班级。" }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT r.student_id AS id,u.username,st.name,s.score,COALESCE(s.version,0) AS version
 FROM exam_roster r JOIN students st ON st.user_id=r.student_id JOIN users u ON u.id=r.student_id
 LEFT JOIN scores s ON s.student_id=r.student_id AND s.exam_subject_id=r.exam_subject_id
 WHERE r.exam_subject_id=? AND r.class_id=? ORDER BY u.username`,
  )
    .bind(subject, classId)
    .all();
  return c.json({ items: results });
});

examRoutes.put("/scores", access("school:score:edit"), async (c) => {
  const user = c.get("user"),
    db = c.env.DB;
  if (user.role !== "admin") return c.json(forbidden, 403);
  const b = await jsonBody(c.req),
    rows = b?.rows;
  if (
    !b ||
    !id(b.examSubjectId) ||
    !id(b.classId) ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.some(
      (r) =>
        !r ||
        !cleanText(r.id, 100) ||
        !Number.isSafeInteger(r.version) ||
        r.version < 0 ||
        !(
          (r.score === null && r.absent === true) ||
          (typeof r.score === "number" &&
            r.score >= 0 &&
            r.score <= 1000 &&
            !r.absent)
        ),
    ) ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  )
    return c.json({ error: "请检查学生、成绩和缺考标记。" }, 400);
  try {
    await audited(db, user, [
      db
        .prepare(
          `INSERT INTO scores(exam_subject_id,class_id,student_id,score,version)
 SELECT ?,?,json_extract(value,'$.id'),json_extract(value,'$.score'),json_extract(value,'$.version')+1
 FROM json_each(?) WHERE true ON CONFLICT(exam_subject_id,student_id) DO UPDATE SET
 score=excluded.score,version=excluded.version,class_id=excluded.class_id`,
        )
        .bind(b.examSubjectId, b.classId, JSON.stringify(rows)),
    ]);
    return c.body(null, 204);
  } catch (error) {
    if (/score stale/i.test(String(error)))
      return c.json(
        {
          code: "SCORE_STALE",
          error: "成绩已被其他人修改。本次未保存，请核对后重新加载。",
        },
        409,
      );
    if (!/constraint|score locked/i.test(String(error))) throw error;
    return c.json(
      { error: "本次未保存，请检查考试状态、参考名单和满分。" },
      409,
    );
  }
});

examRoutes.get("/audit", access("school:audit:list"), async (c) => {
  if (c.get("user").role !== "admin")
    return c.json({ error: "仅管理员可查阅操作日志。" }, 403);
  const page = Number(c.req.query("page") || 1);
  if (!id(page) || page > 1000000) return c.json({ error: "页码无效。" }, 400);
  const { results } = await c.env.DB.prepare(
    "SELECT id,created_at AS createdAt,actor,action,target,before_value AS previous,after_value AS current FROM audit_log ORDER BY id DESC LIMIT 51 OFFSET ?",
  )
    .bind((page - 1) * 50)
    .all();
  return c.json({ items: results.slice(0, 50), more: results.length > 50 });
});
