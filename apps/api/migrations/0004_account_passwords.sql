ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0
  CHECK (must_change_password IN (0, 1));

CREATE TRIGGER revoke_changed_user_sessions
AFTER UPDATE OF password_hash, disabled ON users
WHEN OLD.password_hash <> NEW.password_hash OR (OLD.disabled = 0 AND NEW.disabled = 1)
BEGIN
  DELETE FROM sessions WHERE user_id = NEW.id;
END;
