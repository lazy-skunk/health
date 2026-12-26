CREATE TABLE body_compositions (
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  weight REAL NOT NULL CHECK(weight BETWEEN 0.1 AND 300),
  body_fat REAL CHECK(body_fat BETWEEN 0.1 AND 99.9),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0),
  PRIMARY KEY(user_id, date)
);

CREATE TRIGGER body_revision_guard BEFORE UPDATE ON body_compositions
  WHEN NEW.revision != OLD.revision + 1
  BEGIN SELECT RAISE(ABORT, 'EDIT_CONFLICT'); END;
