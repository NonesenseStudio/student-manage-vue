import { Hono } from "hono";
import { classLabel } from "../../../../shared/school";
import { access, type SignedIn } from "./access";

export const profileRoutes = new Hono<SignedIn>();

profileRoutes.get("/", access(), async (c) => {
  const user = c.get("user");
  let name: string | null = null;
  let studentClass: string | null = null;
  let teachingClasses: string[] = [];
  let headClass: string | null = null;

  if (user.role !== "admin") {
    const row = await c.env.DB.prepare(
      `SELECT name FROM ${user.role === "teacher" ? "teachers" : "students"} WHERE user_id = ?`,
    )
      .bind(user.id)
      .first<{ name: string }>();
    name = row?.name ?? null;

    const rows = await c.env.DB.prepare(
      `SELECT c.name, c.entry_year AS entryYear, c.class_number AS classNumber,
        c.archived_year AS archivedYear, s.academic_year AS academicYear,
        c.head_teacher_id = ? AS isHead,
        EXISTS (SELECT 1 FROM course_assignments a WHERE a.academic_year=s.academic_year AND c.archived_year IS NULL AND a.teacher_id = ? AND a.class_id = c.id) AS isTeaching
       FROM classes c CROSS JOIN school_settings s
       WHERE s.id = 1 AND (
         (? = 'student' AND c.id = (SELECT class_id FROM students WHERE user_id = ?))
         OR (? = 'teacher' AND (c.head_teacher_id = ? OR EXISTS (
           SELECT 1 FROM course_assignments a WHERE a.academic_year=s.academic_year AND c.archived_year IS NULL AND a.teacher_id = ? AND a.class_id = c.id
         )))
       ) ORDER BY c.archived_year IS NOT NULL, c.entry_year DESC, c.class_number, c.id`,
    )
      .bind(user.id, user.id, user.role, user.id, user.role, user.id, user.id)
      .all<{
        name: string;
        entryYear: number | null;
        classNumber: number | null;
        archivedYear: number | null;
        academicYear: number;
        isHead: number;
        isTeaching: number;
      }>();
    const label = (row: (typeof rows.results)[number]) =>
      classLabel(
        row.name,
        row.entryYear,
        row.classNumber,
        row.archivedYear ?? row.academicYear,
      ) + (row.archivedYear === null ? "" : "（已归档）");
    if (user.role === "student")
      studentClass = rows.results[0] ? label(rows.results[0]) : null;
    else {
      const head = rows.results.find((row) => row.isHead);
      headClass = head ? label(head) : null;
      teachingClasses = rows.results.filter((row) => row.isTeaching).map(label);
    }
  }
  return c.json({
    profile: {
      username: user.username,
      role: user.role,
      name,
      studentClass,
      teachingClasses,
      headClass,
    },
  });
});

profileRoutes.get("/school", access(), async (c) => {
  const user = c.get("user"),
    db = c.env.DB;
  if (user.role === "admin")
    return c.json({ error: "此页面仅供师生查询。" }, 403);
  const student = user.role === "student";
  const { results: courses } = await db
    .prepare(
      `SELECT a.term,t.weekday,t.period,c.name AS className,s.name AS subject,p.name AS teacher
FROM timetable_entries t JOIN course_assignments a ON a.id=t.assignment_id
JOIN subjects s ON s.id=a.subject_id JOIN teachers p ON p.user_id=a.teacher_id
JOIN classes c ON c.id=a.class_id JOIN school_settings sy ON sy.id=1
WHERE c.archived_year IS NULL AND a.academic_year=sy.academic_year AND ${student ? "a.class_id=(SELECT class_id FROM students WHERE user_id=?)" : "a.teacher_id=?"}
ORDER BY a.term,t.weekday,t.period`,
    )
    .bind(user.id)
    .all();
  const scores = student
    ? (
        await db
          .prepare(
            `SELECT e.name,e.academic_year AS year,e.term,s.name AS subject,m.score,es.max_score AS maxScore
FROM scores m JOIN exam_subjects es ON m.exam_subject_id=es.id JOIN exams e ON e.id=es.exam_id JOIN subjects s ON s.id=es.subject_id
WHERE m.student_id=? AND e.state IN ('published','archived') ORDER BY e.academic_year DESC,e.term DESC,e.id DESC,s.name`,
          )
          .bind(user.id)
          .all()
      ).results
    : [];
  return c.json({ courses, scores });
});
