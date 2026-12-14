UPDATE menus SET component='/System/User/Users.vue' WHERE component='/System/School/Users.vue' AND permission='system:user:list';
-- Preserve the original /teaching route and its grants for subject maintenance.
UPDATE menus SET title='科目管理' WHERE id='teaching-manage' AND title='教学管理';
UPDATE menus SET title='维护科目' WHERE id='btn-teaching-edit';
INSERT INTO menus(id,type,title,sort) VALUES ('examinations','group','考试管理',16);
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','examinations');
INSERT INTO menus(id,parent_id,type,title,name,path,component,layout,sort,permission)
VALUES ('school-assignment','teaching','page','任课管理','school-assignment','/school/assignment','/System/School/Assignments.vue','main',23,'school:assignment:list');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','school-assignment');
INSERT INTO menus(id,parent_id,type,title,sort,permission)
VALUES ('btn-assignment-edit','school-assignment','button','配置任课',10,'school:assignment:edit');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','btn-assignment-edit');
INSERT INTO menus(id,parent_id,type,title,name,path,component,layout,sort,permission)
VALUES ('school-timetable','teaching','page','课程表','school-timetable','/school/timetable','/System/School/Timetable.vue','main',36,'school:timetable:list');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','school-timetable');
INSERT INTO menus(id,parent_id,type,title,sort,permission)
VALUES ('btn-timetable-edit','school-timetable','button','编排课表',10,'school:timetable:edit');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','btn-timetable-edit');
INSERT INTO menus(id,parent_id,type,title,name,path,component,layout,sort,permission)
VALUES ('school-exam','examinations','page','考试安排','school-exam','/school/exam','/System/School/Exams.vue','main',44,'school:exam:list');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','school-exam');
INSERT INTO menus(id,parent_id,type,title,sort,permission)
VALUES ('btn-exam-edit','school-exam','button','管理考试',10,'school:exam:edit');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','btn-exam-edit');
INSERT INTO menus(id,parent_id,type,title,name,path,component,layout,sort,permission)
VALUES ('school-score','examinations','page','成绩录入','school-score','/school/score','/System/School/Scores.vue','main',50,'school:score:list');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','school-score');
INSERT INTO menus(id,parent_id,type,title,sort,permission)
VALUES ('btn-score-edit','school-score','button','保存成绩',10,'school:score:edit');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','btn-score-edit');
INSERT INTO menus(id,parent_id,type,title,name,path,component,layout,sort,permission)
VALUES ('school-audit',NULL,'page','操作日志','school-audit','/school/audit','/System/School/Audit.vue','main',66,'school:audit:list');
INSERT INTO role_menus(role_id,menu_id) VALUES ('admin','school-audit');

CREATE INDEX courses_teacher ON course_assignments(teacher_id, academic_year, term);
ALTER TABLE exams ADD COLUMN state TEXT NOT NULL DEFAULT 'draft'
  CHECK(state IN ('draft','open','review','published','archived'));
UPDATE exams SET state='open' WHERE EXISTS (SELECT 1 FROM exam_subjects WHERE exam_id=exams.id);

-- Historical scores can have different classes by subject after a transfer.
CREATE TABLE exam_roster (
  exam_subject_id INTEGER NOT NULL REFERENCES exam_subjects(id),
  student_id TEXT NOT NULL REFERENCES students(user_id),
  class_id INTEGER NOT NULL REFERENCES classes(id),
  PRIMARY KEY(exam_subject_id,student_id),
  UNIQUE(exam_subject_id,student_id,class_id)
);
CREATE INDEX roster_class ON exam_roster(exam_subject_id,class_id);
INSERT INTO exam_roster SELECT exam_subject_id,student_id,class_id FROM scores;
INSERT OR IGNORE INTO exam_roster
 SELECT es.id,s.user_id,s.class_id FROM exam_subjects es CROSS JOIN students s
 JOIN classes c ON c.id=s.class_id WHERE c.archived_year IS NULL;

CREATE TABLE score_records (
  exam_subject_id INTEGER NOT NULL,
  student_id TEXT NOT NULL,
  class_id INTEGER NOT NULL,
  score REAL CHECK(score IS NULL OR score>=0),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(exam_subject_id,student_id),
  FOREIGN KEY(exam_subject_id,student_id,class_id)
    REFERENCES exam_roster(exam_subject_id,student_id,class_id)
);
INSERT INTO score_records SELECT exam_subject_id,student_id,class_id,score,1 FROM scores;
DROP TABLE scores;
ALTER TABLE score_records RENAME TO scores;

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  before_value TEXT,
  after_value TEXT
);
-- Insert and remove the context inside the same serialized D1 batch.
CREATE TABLE audit_context(id INTEGER PRIMARY KEY CHECK(id=1), actor TEXT NOT NULL);
CREATE TRIGGER score_guard BEFORE INSERT ON scores BEGIN
  SELECT RAISE(ABORT,'score locked') WHERE NOT EXISTS (
    SELECT 1 FROM exam_subjects es JOIN exams e ON e.id=es.exam_id
    WHERE es.id=NEW.exam_subject_id AND e.state='open'
      AND (NEW.score IS NULL OR NEW.score<=es.max_score));
  SELECT RAISE(ABORT,'score stale') WHERE NEW.version<>1+COALESCE((
    SELECT version FROM scores WHERE exam_subject_id=NEW.exam_subject_id AND student_id=NEW.student_id),0);
END;
CREATE TRIGGER score_update_guard BEFORE UPDATE ON scores BEGIN
  SELECT RAISE(ABORT,'score locked') WHERE NEW.version<>OLD.version+1
    OR NEW.student_id<>OLD.student_id OR NEW.exam_subject_id<>OLD.exam_subject_id OR NEW.class_id<>OLD.class_id
    OR NOT EXISTS (SELECT 1 FROM exam_subjects es JOIN exams e ON e.id=es.exam_id
      WHERE es.id=NEW.exam_subject_id AND e.state='open' AND (NEW.score IS NULL OR NEW.score<=es.max_score));
END;
CREATE TRIGGER subject_guard BEFORE INSERT ON exam_subjects BEGIN
  SELECT RAISE(ABORT,'exam locked') WHERE (SELECT state FROM exams WHERE id=NEW.exam_id)<>'draft';
END;
CREATE TRIGGER audit_scores_insert AFTER INSERT ON scores BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'录入成绩',(SELECT e.name||' / '||s.name FROM exam_subjects es JOIN exams e ON e.id=es.exam_id JOIN subjects s ON s.id=es.subject_id WHERE es.id=NEW.exam_subject_id)||' / '||(SELECT username FROM users WHERE id=NEW.student_id),NULL,COALESCE(NEW.score,'缺考') FROM audit_context;
END;
CREATE TRIGGER audit_scores_update AFTER UPDATE ON scores BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'修改成绩',(SELECT e.name||' / '||s.name FROM exam_subjects es JOIN exams e ON e.id=es.exam_id JOIN subjects s ON s.id=es.subject_id WHERE es.id=NEW.exam_subject_id)||' / '||(SELECT username FROM users WHERE id=NEW.student_id),COALESCE(OLD.score,'缺考'),COALESCE(NEW.score,'缺考') FROM audit_context;
END;
CREATE TRIGGER audit_exams_update AFTER UPDATE ON exams WHEN NEW.state<>OLD.state BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'考试状态',NEW.name,OLD.state,NEW.state FROM audit_context;
END;
CREATE TRIGGER audit_students_update AFTER UPDATE ON students WHEN OLD.class_id<>NEW.class_id BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'学生转班',NEW.user_id,OLD.class_id,NEW.class_id FROM audit_context;
END;
CREATE TRIGGER audit_users_update AFTER UPDATE ON users WHEN OLD.disabled<>NEW.disabled BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'账号停用状态',NEW.username,OLD.disabled,NEW.disabled FROM audit_context;
END;
CREATE TRIGGER audit_password_reset AFTER UPDATE ON users WHEN OLD.password_hash<>NEW.password_hash AND NEW.must_change_password=1 BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'重置密码',NEW.username,NULL,NULL FROM audit_context;
END;
CREATE TRIGGER audit_school_settings_update AFTER UPDATE ON school_settings WHEN NEW.academic_year<>OLD.academic_year BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'切换学年','全校',OLD.academic_year,NEW.academic_year FROM audit_context;
END;
CREATE TRIGGER audit_classes_update AFTER UPDATE ON classes WHEN OLD.head_teacher_id IS NOT NEW.head_teacher_id BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'更换班主任',NEW.name,OLD.head_teacher_id,NEW.head_teacher_id FROM audit_context;
END;
CREATE TRIGGER audit_class_archive AFTER UPDATE ON classes WHEN OLD.archived_year IS NOT NEW.archived_year BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'毕业归档',NEW.name,OLD.archived_year,NEW.archived_year FROM audit_context;
END;
CREATE TRIGGER audit_role_menus_insert AFTER INSERT ON role_menus BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'授予权限',NEW.role_id,NULL,NEW.menu_id FROM audit_context;
END;
CREATE TRIGGER audit_role_menus_delete AFTER DELETE ON role_menus BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'移除权限',OLD.role_id,OLD.menu_id,NULL FROM audit_context;
END;
CREATE TRIGGER audit_course_assignments_insert AFTER INSERT ON course_assignments BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'新增任课',NEW.teacher_id,NULL,NEW.academic_year||' / '||NEW.term||' / '||NEW.class_id||' / '||NEW.subject_id FROM audit_context;
END;
CREATE TRIGGER audit_course_assignments_delete AFTER DELETE ON course_assignments BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'取消任课',OLD.teacher_id,OLD.academic_year||' / '||OLD.term||' / '||OLD.class_id||' / '||OLD.subject_id,NULL FROM audit_context;
END;
CREATE TRIGGER timetable_insert_guard BEFORE INSERT ON timetable_entries BEGIN
  SELECT RAISE(ABORT,'class archived') WHERE EXISTS (
    SELECT 1 FROM course_assignments a JOIN classes c ON c.id=a.class_id
    WHERE a.id=NEW.assignment_id AND c.archived_year IS NOT NULL);
END;
CREATE TRIGGER timetable_update_guard BEFORE UPDATE ON timetable_entries BEGIN
  SELECT RAISE(ABORT,'class archived') WHERE EXISTS (
    SELECT 1 FROM course_assignments a JOIN classes c ON c.id=a.class_id
    WHERE a.id=NEW.assignment_id AND c.archived_year IS NOT NULL);
END;
CREATE TRIGGER timetable_delete_guard BEFORE DELETE ON timetable_entries BEGIN
  SELECT RAISE(ABORT,'class archived') WHERE EXISTS (
    SELECT 1 FROM course_assignments a JOIN classes c ON c.id=a.class_id
    WHERE a.id=OLD.assignment_id AND c.archived_year IS NOT NULL);
END;
CREATE TRIGGER assignment_delete_guard BEFORE DELETE ON course_assignments BEGIN
  SELECT RAISE(ABORT,'class archived') WHERE EXISTS (SELECT 1 FROM classes WHERE id=OLD.class_id AND archived_year IS NOT NULL);
END;

INSERT INTO menus(id,parent_id,type,title,sort,permission)
SELECT 'btn-student-export',id,'button','导出学生名单',40,'system:user:export'
FROM menus WHERE type='page' AND permission='system:user:list' ORDER BY hidden,id LIMIT 1;
INSERT INTO role_menus(role_id,menu_id) SELECT 'admin',id FROM menus WHERE id='btn-student-export';

ALTER TABLE roles ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER role_version BEFORE UPDATE OF version ON roles
WHEN NEW.version<>OLD.version+1 BEGIN
  SELECT RAISE(ABORT,'role stale');
END;

CREATE TRIGGER assignment_insert_guard BEFORE INSERT ON course_assignments BEGIN
  SELECT RAISE(ABORT,'assignment unavailable') WHERE
    NOT EXISTS(SELECT 1 FROM classes WHERE id=NEW.class_id AND archived_year IS NULL)
    OR NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.teacher_id AND disabled=0)
    OR NOT EXISTS(SELECT 1 FROM subjects WHERE id=NEW.subject_id AND enabled=1);
END;
CREATE TRIGGER audit_user_role_insert AFTER INSERT ON user_roles BEGIN
  INSERT INTO audit_log(actor,action,target,after_value)
  SELECT actor,'分配角色',u.username,r.name FROM audit_context JOIN users u ON u.id=NEW.user_id JOIN roles r ON r.id=NEW.role_id WHERE r.builtin=0;
END;
CREATE TRIGGER audit_user_role_delete AFTER DELETE ON user_roles BEGIN
  INSERT INTO audit_log(actor,action,target,before_value)
  SELECT actor,'移除角色',u.username,r.name FROM audit_context JOIN users u ON u.id=OLD.user_id JOIN roles r ON r.id=OLD.role_id WHERE r.builtin=0;
END;

CREATE TRIGGER audit_menu_update AFTER UPDATE ON menus BEGIN
  INSERT INTO audit_log(actor,action,target,before_value,after_value)
  SELECT actor,'修改菜单',NEW.title,
    COALESCE(OLD.permission,OLD.title)||CASE OLD.enabled WHEN 0 THEN '（停用）' ELSE '（启用）' END,
    COALESCE(NEW.permission,NEW.title)||CASE NEW.enabled WHEN 0 THEN '（停用）' ELSE '（启用）' END
    FROM audit_context;
END;
CREATE TRIGGER audit_menu_delete AFTER DELETE ON menus BEGIN
  INSERT INTO audit_log(actor,action,target,before_value)
  SELECT actor,'删除菜单',OLD.title,OLD.permission FROM audit_context;
END;
CREATE TRIGGER audit_menu_insert AFTER INSERT ON menus BEGIN
  INSERT INTO audit_log(actor,action,target,after_value)
  SELECT actor,'新增菜单',NEW.title,NEW.permission FROM audit_context;
END;

ALTER TABLE users ADD COLUMN profile_version INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER profile_version_check BEFORE UPDATE OF profile_version ON users
WHEN NEW.profile_version<>OLD.profile_version+1 BEGIN
  SELECT RAISE(ABORT,'profile stale');
END;
CREATE TRIGGER student_profile_changed AFTER UPDATE ON students BEGIN
  UPDATE users SET profile_version=profile_version+1 WHERE id=NEW.user_id;
END;
CREATE TRIGGER disabled_profile_changed AFTER UPDATE OF disabled ON users
WHEN NEW.disabled<>OLD.disabled AND NEW.profile_version=OLD.profile_version BEGIN
  UPDATE users SET profile_version=profile_version+1 WHERE id=NEW.id;
END;

ALTER TABLE teachers ADD COLUMN course_version INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER course_version_check BEFORE UPDATE OF course_version ON teachers
WHEN NEW.course_version<>OLD.course_version+1 BEGIN
  SELECT RAISE(ABORT,'course stale');
END;
CREATE TRIGGER course_added AFTER INSERT ON course_assignments BEGIN
  UPDATE teachers SET course_version=course_version+1 WHERE user_id=NEW.teacher_id;
END;
CREATE TRIGGER course_removed AFTER DELETE ON course_assignments BEGIN
  UPDATE teachers SET course_version=course_version+1 WHERE user_id=OLD.teacher_id;
END;
