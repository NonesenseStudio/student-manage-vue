CREATE TABLE menus (
  id TEXT PRIMARY KEY NOT NULL,
  parent_id TEXT REFERENCES menus (id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('group', 'page')),
  title TEXT NOT NULL,
  name TEXT COLLATE NOCASE UNIQUE,
  path TEXT COLLATE NOCASE UNIQUE,
  component TEXT,
  layout TEXT CHECK (layout IN ('main', 'blank')),
  icon TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  CHECK (
    (type = 'group' AND name IS NULL AND path IS NULL AND component IS NULL AND layout IS NULL) OR
    (type = 'page' AND name IS NOT NULL AND path IS NOT NULL AND component IS NOT NULL AND layout IS NOT NULL)
  )
);

CREATE INDEX menus_parent_id ON menus (parent_id);

CREATE TRIGGER validate_new_menu_parent
BEFORE INSERT ON menus WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'invalid menu parent')
  WHERE NOT EXISTS (SELECT 1 FROM menus WHERE id = NEW.parent_id AND type = 'group');
END;

CREATE TRIGGER validate_updated_menu_tree
BEFORE UPDATE OF parent_id, type ON menus
BEGIN
  SELECT RAISE(ABORT, 'invalid menu parent')
  WHERE NEW.parent_id IS NOT NULL AND (
    NOT EXISTS (SELECT 1 FROM menus WHERE id = NEW.parent_id AND type = 'group') OR
    EXISTS (
      WITH RECURSIVE ancestors(id, parent_id) AS (
        SELECT id, parent_id FROM menus WHERE id = NEW.parent_id
        UNION ALL
        SELECT m.id, m.parent_id FROM menus m JOIN ancestors a ON m.id = a.parent_id
      )
      SELECT 1 FROM ancestors WHERE id = OLD.id
    )
  );

  SELECT RAISE(ABORT, 'menu has children')
  WHERE NEW.type = 'page' AND EXISTS (SELECT 1 FROM menus WHERE parent_id = OLD.id);
END;

INSERT INTO menus (id, type, title, icon, sort) VALUES
  ('school', 'group', '学校管理', 'school', 10),
  ('system', 'group', '系统管理', 'settings', 20);

INSERT INTO menus (id, parent_id, type, title, name, path, component, layout, icon, sort) VALUES
  ('teachers', 'school', 'page', '教师管理', 'teachers', '/teachers', '/System/School/Teachers.vue', 'main', 'person', 10),
  ('students', 'school', 'page', '学生管理', 'students', '/students', '/System/School/Students.vue', 'main', 'people', 20),
  ('classes', 'school', 'page', '班级管理', 'classes', '/classes', '/System/School/Classes.vue', 'main', 'school', 30),
  ('roles', 'system', 'page', '角色管理', 'roles', '/roles', '/System/Role/role.vue', 'main', 'shield', 10),
  ('manage-menus', NULL, 'page', '菜单管理', 'menus', '/menus', '/System/Menu/Menus.vue', 'main', 'list', 30),
  ('class-students', NULL, 'page', '本班学生', 'class-students', '/class-students', '/Teacher/ClassStudents.vue', 'main', 'people', 10);
