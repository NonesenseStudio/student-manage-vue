CREATE TABLE subjects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))
);

CREATE TABLE course_assignments (
  id INTEGER PRIMARY KEY,
  academic_year INTEGER NOT NULL CHECK (academic_year BETWEEN 1900 AND 9998),
  term INTEGER NOT NULL CHECK (term IN (1, 2)),
  class_id INTEGER NOT NULL REFERENCES classes(id),
  subject_id INTEGER NOT NULL REFERENCES subjects(id),
  teacher_id TEXT NOT NULL REFERENCES teachers(user_id),
  UNIQUE (academic_year, term, class_id, subject_id)
);

CREATE TABLE timetable_entries (
  id INTEGER PRIMARY KEY,
  assignment_id INTEGER NOT NULL REFERENCES course_assignments(id) ON DELETE RESTRICT,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 5),
  period INTEGER NOT NULL CHECK (period BETWEEN 1 AND 8),
  UNIQUE (assignment_id, weekday, period)
);

CREATE TRIGGER timetable_conflict BEFORE INSERT ON timetable_entries BEGIN
 SELECT RAISE(ABORT, 'timetable conflict') WHERE EXISTS (
   SELECT 1 FROM timetable_entries e JOIN course_assignments old ON old.id = e.assignment_id
   JOIN course_assignments new ON new.id = NEW.assignment_id
   WHERE old.academic_year = new.academic_year AND old.term = new.term
     AND e.weekday = NEW.weekday AND e.period = NEW.period
     AND (old.class_id = new.class_id OR old.teacher_id = new.teacher_id)
 );
END;

CREATE TABLE exams (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  academic_year INTEGER NOT NULL CHECK (academic_year BETWEEN 1900 AND 9998),
  term INTEGER NOT NULL CHECK (term IN (1, 2)),
  UNIQUE(name, academic_year, term)
);
CREATE TABLE exam_subjects (
  id INTEGER PRIMARY KEY,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id),
  max_score REAL NOT NULL CHECK (max_score > 0 AND max_score <= 1000),
  UNIQUE(exam_id, subject_id)
);
CREATE TABLE scores (
  exam_subject_id INTEGER NOT NULL REFERENCES exam_subjects(id),
  student_id TEXT NOT NULL REFERENCES students(user_id),
  class_id INTEGER NOT NULL REFERENCES classes(id),
  score REAL NOT NULL CHECK (score >= 0),
  PRIMARY KEY(exam_subject_id, student_id)
);
CREATE TRIGGER validate_score_insert BEFORE INSERT ON scores BEGIN
 SELECT RAISE(ABORT, 'invalid score') WHERE NEW.score > (SELECT max_score FROM exam_subjects WHERE id = NEW.exam_subject_id)
 OR (NOT EXISTS (SELECT 1 FROM students WHERE user_id = NEW.student_id AND class_id = NEW.class_id)
     AND NOT EXISTS (SELECT 1 FROM scores WHERE exam_subject_id = NEW.exam_subject_id AND student_id = NEW.student_id AND class_id = NEW.class_id));
END;
CREATE TRIGGER validate_score_update BEFORE UPDATE ON scores BEGIN
 SELECT RAISE(ABORT, 'invalid score') WHERE NEW.score > (SELECT max_score FROM exam_subjects WHERE id = NEW.exam_subject_id)
 OR NEW.class_id <> OLD.class_id OR NEW.student_id <> OLD.student_id OR NEW.exam_subject_id <> OLD.exam_subject_id;
END;

INSERT INTO menus (id, type, title, icon, sort) VALUES ('teaching', 'group', '教学管理', 'SchoolOutline', 15);
INSERT INTO menus (id, parent_id, type, title, name, path, component, layout, sort, permission)
VALUES ('teaching-manage', 'teaching', 'page', '教学管理', 'teaching-manage', '/teaching', '/System/School/Teaching.vue', 'main', 10, 'school:teaching:list');
INSERT INTO menus (id, parent_id, type, title, sort, permission)
VALUES ('btn-teaching-edit', 'teaching-manage', 'button', '维护教学数据', 10, 'school:teaching:edit');
INSERT INTO role_menus(role_id, menu_id) VALUES ('admin', 'teaching'), ('admin', 'teaching-manage'), ('admin', 'btn-teaching-edit');
