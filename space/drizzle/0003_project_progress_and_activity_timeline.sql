ALTER TABLE projects ADD COLUMN progress INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'system',
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
