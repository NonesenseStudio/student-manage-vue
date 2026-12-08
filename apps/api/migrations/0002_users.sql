CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  UNIQUE (id, role)
);

CREATE TABLE teachers (
  user_id TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL DEFAULT 'teacher' CHECK (role = 'teacher'),
  name TEXT NOT NULL,
  FOREIGN KEY (user_id, role) REFERENCES users (id, role) ON DELETE CASCADE
);

CREATE TABLE classes (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  head_teacher_id TEXT UNIQUE REFERENCES teachers (user_id) ON DELETE RESTRICT
);

CREATE TABLE students (
  user_id TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role = 'student'),
  name TEXT NOT NULL,
  class_id INTEGER NOT NULL REFERENCES classes (id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, role) REFERENCES users (id, role) ON DELETE CASCADE
);

CREATE INDEX students_class_id ON students (class_id);

CREATE TABLE teaching_assignments (
  teacher_id TEXT NOT NULL REFERENCES teachers (user_id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes (id) ON DELETE CASCADE,
  PRIMARY KEY (teacher_id, class_id)
);

CREATE INDEX teaching_assignments_class_id ON teaching_assignments (class_id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE INDEX sessions_user_id ON sessions (user_id);
CREATE INDEX sessions_expires_at ON sessions (expires_at);
