CREATE TABLE school_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  academic_year INTEGER NOT NULL CHECK (academic_year BETWEEN 1900 AND 9998)
);

INSERT INTO school_settings (id, academic_year)
VALUES (1, CAST(strftime('%Y', 'now', '+08:00', '-8 months') AS INTEGER));

ALTER TABLE classes ADD COLUMN entry_year INTEGER CHECK (entry_year BETWEEN 1900 AND 9998);
ALTER TABLE classes ADD COLUMN class_number INTEGER CHECK (class_number BETWEEN 1 AND 999);
ALTER TABLE classes ADD COLUMN archived_year INTEGER CHECK (archived_year BETWEEN 1900 AND 9998);
ALTER TABLE classes ADD COLUMN archived_head_teacher_id TEXT REFERENCES teachers (user_id) ON DELETE SET NULL;

CREATE UNIQUE INDEX classes_cohort_number ON classes (entry_year, class_number);
CREATE TRIGGER prevent_archived_class_enrollment
BEFORE INSERT ON students
WHEN EXISTS (SELECT 1 FROM classes WHERE id = NEW.class_id AND archived_year IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM students WHERE user_id = NEW.user_id AND class_id = NEW.class_id)
BEGIN
  SELECT RAISE(ABORT, 'class archived');
END;

CREATE TRIGGER prevent_transfer_to_archived_class
BEFORE UPDATE OF class_id ON students
WHEN NEW.class_id <> OLD.class_id
  AND EXISTS (SELECT 1 FROM classes WHERE id = NEW.class_id AND archived_year IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'class archived');
END;

CREATE TABLE role_permissions (
  role_id TEXT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  permission TEXT NOT NULL CHECK (permission IN ('school:classStudent:list', 'school:classStudent:edit')),
  PRIMARY KEY (role_id, permission)
);

INSERT INTO role_permissions (role_id, permission) VALUES
  ('teacher', 'school:classStudent:list'),
  ('teacher', 'school:classStudent:edit');

INSERT OR IGNORE INTO user_roles (user_id, role_id) SELECT id, role FROM users;

CREATE TRIGGER prevent_archived_teaching_assignment
BEFORE INSERT ON teaching_assignments
WHEN EXISTS (SELECT 1 FROM classes WHERE id = NEW.class_id AND archived_year IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'class archived');
END;

UPDATE menus
SET title = '用户管理',
    path = CASE WHEN NOT EXISTS (SELECT 1 FROM menus WHERE path = '/users') THEN '/users' ELSE path END,
    name = CASE WHEN NOT EXISTS (SELECT 1 FROM menus WHERE name = 'users') THEN 'users' ELSE name END
WHERE id = 'teachers' AND component = '/System/School/Teachers.vue';

UPDATE menus SET hidden = 1
WHERE id = 'students' AND component = '/System/School/Students.vue'
  AND EXISTS (
    SELECT 1 FROM menus
    WHERE id = 'teachers' AND component = '/System/School/Teachers.vue'
      AND enabled = 1 AND hidden = 0
  );

UPDATE menus SET title = '用户管理'
WHERE id = 'students' AND component = '/System/School/Students.vue' AND hidden = 0;

UPDATE menus SET component = '/System/School/Users.vue'
WHERE component IN ('/System/School/Teachers.vue', '/System/School/Students.vue');

ALTER TABLE menus ADD COLUMN permission TEXT;
UPDATE menus
SET permission = CASE component
  WHEN '/System/School/Users.vue' THEN 'system:user:list'
  WHEN '/System/School/Classes.vue' THEN 'system:class:list'
  WHEN '/System/Menu/Menus.vue' THEN 'system:menu:list'
  WHEN '/System/Role/role.vue' THEN 'system:role:list'
  WHEN '/Teacher/ClassStudents.vue' THEN 'school:classStudent:list'
END
WHERE type = 'page';
