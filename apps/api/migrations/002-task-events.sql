ALTER TABLE tasks ADD COLUMN updatedBy TEXT NOT NULL DEFAULT '';

CREATE TABLE task_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('created', 'updated', 'comment')),
  body TEXT NOT NULL DEFAULT '',
  changes TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(changes)),
  createdAt TEXT NOT NULL
) STRICT;
CREATE INDEX task_events_task ON task_events(taskId, id);
