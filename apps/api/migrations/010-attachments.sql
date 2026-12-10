-- Images pasted into a task's text, which refers to them as /api/attachments/<id>.
-- taskId is null from the upload until the text is saved; unsaved ones are cleared later.
CREATE TABLE attachments (
  id TEXT PRIMARY KEY,
  taskId TEXT REFERENCES tasks(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  data BLOB NOT NULL,
  createdAt TEXT NOT NULL
) STRICT;
CREATE INDEX attachments_task ON attachments(taskId);
