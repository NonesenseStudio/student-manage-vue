import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { sign } from "hono/jwt";
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith(".") &&
      context.parentURL?.endsWith(".ts") &&
      !specifier.endsWith(".ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { apiRoutes } = await import("../src/routes/index.ts");
const migrations = new URL("../migrations/", import.meta.url);
const sql = new DatabaseSync(":memory:");
const DB = {
  prepare(query) {
    const stmt = sql.prepare(query);
    let params = [];
    return {
      bind(...args) {
        params = args;
        return this;
      },
      first(key) {
        const row = stmt.get(...params);
        return key ? row?.[key] : row;
      },
      all() {
        const results = stmt.all(...params);
        return {
          results,
          meta: sql
            .prepare(
              "SELECT changes() AS changes,last_insert_rowid() AS last_row_id",
            )
            .get(),
        };
      },
      run() {
        return this.all();
      },
    };
  },
  batch(stmts) {
    sql.exec("BEGIN");
    try {
      const result = stmts.map((s) => s.all());
      sql.exec("COMMIT");
      return result;
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  },
};
const JWT_SECRET = "local-test-only-key-".repeat(3);
async function request(
  path,
  body,
  status = 200,
  user = "admin",
  method = body ? "POST" : "GET",
) {
  const token = await sign(
    {
      sub: user,
      jti: user,
      iss: "student-manage",
      aud: "student-manage-api",
      exp: Math.floor(Date.now() / 1000) + 600,
    },
    JWT_SECRET,
  );
  const r = await apiRoutes.request(
    "http://localhost" + path,
    {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    { DB, JWT_SECRET },
  );
  const text = await r.text();
  assert.equal(r.status, status, path + " " + text);
  return text ? JSON.parse(text) : null;
}
for (const f of readdirSync(migrations).sort()) {
  if (f.startsWith("0010"))
    sql.exec(`
 UPDATE school_settings SET academic_year=2026;
 INSERT INTO classes(id,name,entry_year,class_number) VALUES(1,'A',2026,1),(2,'B',2026,2);
 INSERT INTO users(id,username,password_hash,role) VALUES('admin','admin','x','admin'),('s1','01','x','student'),('s2','02','x','student'),('t','03','x','teacher');
 INSERT INTO user_roles SELECT id,role FROM users;
 INSERT INTO sessions SELECT id,id,9999999999999 FROM users;
 INSERT INTO teachers(user_id,name) VALUES ('t','Teacher');
 INSERT INTO students(user_id,name,class_id) VALUES ('s1','One',1),('s2','Two',1);
 INSERT INTO subjects(name) VALUES('Math');
 INSERT INTO exams(name,academic_year,term) VALUES('Legacy',2025,1);
 INSERT INTO exam_subjects(exam_id,subject_id,max_score) VALUES(1,1,100);
 INSERT INTO scores VALUES(1,'s1',1,0);
 UPDATE students SET class_id=2 WHERE user_id='s1';`);
  sql.exec(readFileSync(new URL(f, migrations), "utf8"));
}
test("升级保留转班前零分，按当前名单补齐历史未录入学生", async () => {
  assert.equal(
    sql.prepare("SELECT COUNT(*) n FROM exam_roster WHERE class_id=1").get().n,
    2,
  );
  assert.equal(sql.prepare("SELECT score FROM scores").get().score, 0);
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(), []);
  sql.exec("UPDATE students SET class_id=1 WHERE user_id='s1'");
});
test("教学查看权限不能跨班查询成绩或读取审计日志", async () => {
  sql.exec(
    "INSERT INTO role_menus(role_id,menu_id) VALUES ('teacher','teaching-manage'),('teacher','school-score')",
  );
  await request("/exams/scores?classId=1&examSubjectId=1", undefined, 403, "t");
  await request("/exams/audit", undefined, 403, "s1");
  await request("/teaching/score", {}, 403, "t");
  const nav = await request("/navigation");
  assert(nav.menus.some((m) => m.path === "/school/score"));
  assert(
    nav.menus.some(
      (m) => m.path === "/users" && m.component === "/System/User/Users.vue",
    ),
  );
});
test("按班排课，冲突拦截，个人课表只返回本人课程", async () => {
  for (const classId of [1, 2])
    await request(
      "/teaching/assignment",
      { academicYear: 2026, term: 1, subjectId: 1, classId, teacherId: "t" },
      204,
    );
  await request(
    "/teaching/entry",
    { assignmentId: 1, weekday: 1, period: 1 },
    204,
  );
  await request(
    "/teaching/entry",
    { assignmentId: 2, weekday: 1, period: 1 },
    409,
  );
  assert.equal(
    (await request("/profile/school", undefined, 200, "s1")).courses.length,
    1,
  );
  assert.equal(
    (await request("/profile", undefined, 200, "t")).profile.teachingClasses
      .length,
    2,
  );
  assert.equal(
    (await request("/teaching/timetable?classId=1")).entries.length,
    1,
  );
});
test("考试名单锁定、批量原子写入、版本、审计及发布范围", async () => {
  const exam = (action, extra = {}, status = 204) =>
    request("/exams/exam", { action, examId: 2, ...extra }, status);
  await exam("create", { name: "Final", year: 2026, term: 1 });
  await exam("subject", { subjectId: 1, maxScore: 100 });
  await exam("start", { classIds: [1] });
  await exam("review", {}, 409);
  sql.exec("UPDATE students SET class_id=2 WHERE user_id='s1'");
  assert.equal(
    (await request("/exams/scores?classId=1&examSubjectId=2")).items.length,
    2,
  );
  const save = (rows, status = 204) =>
    request(
      "/exams/scores",
      { rows, classId: 1, examSubjectId: 2 },
      status,
      "admin",
      "PUT",
    );
  const a = { id: "s1", score: 0, version: 0 },
    b = { id: "s2", score: null, absent: true, version: 0 };
  await save([a, { ...b, score: 110, absent: false }], 409);
  assert.equal(
    sql.prepare("SELECT count(*) n FROM scores WHERE exam_subject_id=2").get()
      .n,
    0,
  );
  await save([a, b]);
  await save([{ ...a, version: 1, score: 10 }, b], 409);
  await save([{ ...a, version: 1, score: 20 }]);
  assert.equal((await request("/exams/score")).exams[0].done, 2);
  assert.equal(
    (await request("/profile/school", undefined, 200, "s1")).scores.length,
    0,
  );
  await exam("review");
  await save([{ ...a, version: 2 }], 409);
  await exam("publish");
  const mine = (await request("/profile/school", undefined, 200, "s1")).scores;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].score, 20);
  await exam("archive");
  assert.equal(
    (await request("/exams/audit")).items.filter((i) => i.action === "修改成绩")
      .length,
    1,
  );
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM audit_context").get().n, 0);
});

test("并发修改教师资料与批量任课时拒绝旧版本", async () => {
  const { person } = await request("/users/t");
  const body = {
    name: "Teacher",
    version: person.version,
    disabled: false,
    roleIds: [],
  };
  await request("/users/t", body, 204, "admin", "PUT");
  await request("/users/t", body, 409, "admin", "PUT");
  const { teachers } = await request("/teaching/assignment?teacherId=t");
  const changes = {
    version: teachers[0].version,
    academicYear: 2026,
    term: 1,
    subjectId: 1,
    classIds: [1],
  };
  await request(
    "/teaching/teacher-assignments/t",
    changes,
    204,
    "admin",
    "PUT",
  );
  await request(
    "/teaching/teacher-assignments/t",
    { ...changes, classIds: [1, 2] },
    409,
    "admin",
    "PUT",
  );
  assert.equal(
    (await request("/profile", undefined, 200, "t")).profile.teachingClasses
      .length,
    1,
  );
});
test("名单预检、受限导出、批量转班并发保护及停用撤销会话", async () => {
  const { items } = await request("/users/student-check", {
    usernames: ["01", "02"],
  });
  assert.equal(items.length, 2);
  const rows = items.map(({ username, classId }) => ({ username, classId }));
  await request(
    "/users/student-batch",
    {
      action: "transfer",
      classId: 2,
      rows: [rows[0], { ...rows[1], classId: 99 }],
    },
    409,
  );
  assert.equal(
    (await request("/users/student-export", { classId: 1, keyword: "" })).items
      .length,
    1,
  );
  await request("/users/student-export", { keyword: "" }, 403, "t");
  await request(
    "/users/student-batch",
    { action: "transfer", classId: 2, rows },
    204,
  );
  await request(
    "/users/student-batch",
    { action: "disable", rows: rows.map((r) => ({ ...r, classId: 2 })) },
    204,
  );
  await request("/profile", undefined, 401, "s1");
  assert.equal((await request("/teaching/overview")).students, 0);
});
test("学年冲突校验、毕业归档、角色恢复入口和日志", async () => {
  await request(
    "/classes/school-year",
    { previousYear: 2025, academicYear: 2029 },
    409,
    "admin",
    "PUT",
  );
  await request(
    "/classes/school-year",
    { previousYear: 2026, academicYear: 2029 },
    204,
    "admin",
    "PUT",
  );
  assert.equal(
    (await request("/classes")).items.find((c) => c.id === 2).studentCount,
    2,
  );
  await request("/classes/1/archive", {}, 204);
  await request(
    "/classes/archive-batch",
    { year: 2029, classIds: [1, 2] },
    409,
  );
  await request("/classes/archive-batch", { year: 2029, classIds: [2] }, 204);
  await request("/teaching/delete-entry", { id: 1 }, 409);
  const { role } = await request("/roles/admin");
  await request("/roles/admin", { ...role, menuIds: [] }, 400, "admin", "PUT");
  await request("/roles/admin", role, 200, "admin", "PUT");
  await request("/roles/admin", role, 409, "admin", "PUT");
  const logs = (await request("/exams/audit")).items;
  assert(logs.some((i) => i.action === "切换学年" && i.actor === "admin"));
  assert(logs.some((i) => i.action === "毕业归档"));
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(), []);
});
