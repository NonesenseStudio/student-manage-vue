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
        EXISTS (SELECT 1 FROM teaching_assignments a WHERE a.teacher_id = ? AND a.class_id = c.id) AS isTeaching
       FROM classes c CROSS JOIN school_settings s
       WHERE s.id = 1 AND (
         (? = 'student' AND c.id = (SELECT class_id FROM students WHERE user_id = ?))
         OR (? = 'teacher' AND (c.head_teacher_id = ? OR EXISTS (
           SELECT 1 FROM teaching_assignments a WHERE a.teacher_id = ? AND a.class_id = c.id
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
