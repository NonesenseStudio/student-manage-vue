CREATE TABLE roles (
  id TEXT PRIMARY KEY NOT NULL,
  code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  builtin INTEGER NOT NULL DEFAULT 0 CHECK (builtin IN (0, 1))
);

CREATE TABLE user_roles (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roles (id) ON DELETE RESTRICT,
  PRIMARY KEY (user_id, role_id)
);

CREATE INDEX user_roles_role_id ON user_roles (role_id);

INSERT INTO roles (id, code, name, builtin) VALUES
  ('admin', 'admin', '管理员', 1),
  ('teacher', 'teacher', '教师', 1),
  ('student', 'student', '学生', 1);

INSERT INTO user_roles (user_id, role_id) SELECT id, role FROM users;
