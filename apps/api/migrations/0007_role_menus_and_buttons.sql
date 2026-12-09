CREATE TABLE menus_v7 (
  id TEXT PRIMARY KEY NOT NULL,
  parent_id TEXT REFERENCES menus_v7 (id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('group', 'page', 'button')),
  title TEXT NOT NULL,
  name TEXT COLLATE NOCASE UNIQUE,
  path TEXT COLLATE NOCASE UNIQUE,
  component TEXT,
  layout TEXT CHECK (layout IN ('main', 'blank')),
  icon TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  permission TEXT,
  CHECK (
    (type = 'group' AND name IS NULL AND path IS NULL AND component IS NULL AND layout IS NULL AND permission IS NULL) OR
    (type = 'page' AND name IS NOT NULL AND path IS NOT NULL AND component IS NOT NULL AND layout IS NOT NULL AND permission IS NOT NULL) OR
    (type = 'button' AND parent_id IS NOT NULL AND name IS NULL AND path IS NULL AND component IS NULL AND layout IS NULL AND icon IS NULL AND hidden = 0 AND permission IS NOT NULL)
  )
);

INSERT INTO menus_v7 (id, parent_id, type, title, name, path, component, layout, icon, sort, enabled, hidden, permission)
SELECT id, parent_id, type, title, name, path, component, layout, icon, sort, enabled, hidden,
  CASE WHEN type = 'page' THEN COALESCE(permission, 'system:menu:list') END
FROM menus;

UPDATE menus SET parent_id = NULL WHERE parent_id IS NOT NULL;
DROP TABLE menus;
ALTER TABLE menus_v7 RENAME TO menus;

CREATE INDEX menus_parent_id ON menus (parent_id);
CREATE UNIQUE INDEX menus_button_permission ON menus (parent_id, permission) WHERE type = 'button';

CREATE TRIGGER validate_new_menu_parent
BEFORE INSERT ON menus WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'invalid menu parent')
  WHERE NOT EXISTS (
    SELECT 1 FROM menus WHERE id = NEW.parent_id
      AND type = CASE NEW.type WHEN 'button' THEN 'page' ELSE 'group' END
  );
END;

CREATE TRIGGER validate_updated_menu_tree
BEFORE UPDATE OF parent_id, type ON menus
BEGIN
  SELECT RAISE(ABORT, 'invalid menu parent')
  WHERE NEW.parent_id IS NOT NULL AND (
    NOT EXISTS (
      SELECT 1 FROM menus WHERE id = NEW.parent_id
        AND type = CASE NEW.type WHEN 'button' THEN 'page' ELSE 'group' END
    ) OR EXISTS (
      WITH RECURSIVE ancestors(id, parent_id) AS (
        SELECT id, parent_id FROM menus WHERE id = NEW.parent_id
        UNION ALL
        SELECT m.id, m.parent_id FROM menus m JOIN ancestors a ON m.id = a.parent_id
      )
      SELECT 1 FROM ancestors WHERE id = OLD.id
    )
  );

  SELECT RAISE(ABORT, 'incompatible child menu')
  WHERE EXISTS (
    SELECT 1 FROM menus WHERE parent_id = OLD.id
      AND CASE type WHEN 'button' THEN 'page' ELSE 'group' END <> NEW.type
  );
END;

WITH buttons(id, page_permission, title, permission, sort) AS (
  VALUES
    ('btn-user-add', 'system:user:list', '新增用户', 'system:user:add', 10),
    ('btn-user-edit', 'system:user:list', '编辑用户', 'system:user:edit', 20),
    ('btn-user-password', 'system:user:list', '重置密码', 'system:user:resetPwd', 30),
    ('btn-class-add', 'system:class:list', '新增班级', 'system:class:add', 10),
    ('btn-class-edit', 'system:class:list', '编辑班级', 'system:class:edit', 20),
    ('btn-class-year', 'system:class:list', '切换学年', 'system:class:schoolYear', 30),
    ('btn-class-archive', 'system:class:list', '毕业归档', 'system:class:archive', 40),
    ('btn-menu-add', 'system:menu:list', '新增菜单', 'system:menu:add', 10),
    ('btn-menu-edit', 'system:menu:list', '编辑菜单', 'system:menu:edit', 20),
    ('btn-menu-remove', 'system:menu:list', '删除菜单', 'system:menu:remove', 30),
    ('btn-role-add', 'system:role:list', '新增角色', 'system:role:add', 10),
    ('btn-role-edit', 'system:role:list', '编辑角色', 'system:role:edit', 20),
    ('btn-role-remove', 'system:role:list', '删除角色', 'system:role:remove', 30),
    ('btn-class-student-edit', 'school:classStudent:list', '修改本班学生姓名', 'school:classStudent:edit', 10)
)
INSERT INTO menus (id, parent_id, type, title, permission, sort)
SELECT b.id,
  (SELECT id FROM menus WHERE type = 'page' AND permission = b.page_permission
    ORDER BY id = 'manage-menus' DESC, enabled DESC, hidden, sort, id LIMIT 1),
  'button', b.title, b.permission, b.sort
FROM buttons b
WHERE EXISTS (SELECT 1 FROM menus WHERE type = 'page' AND permission = b.page_permission);

CREATE TABLE role_menus (
  role_id TEXT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  menu_id TEXT NOT NULL REFERENCES menus (id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, menu_id)
);
CREATE INDEX role_menus_menu_id ON role_menus (menu_id);

INSERT INTO role_menus (role_id, menu_id)
SELECT rp.role_id, m.id FROM role_permissions rp JOIN menus m ON m.permission = rp.permission;

DROP TABLE role_permissions;
