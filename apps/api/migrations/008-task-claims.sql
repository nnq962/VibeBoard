-- The Agent session working on a task. Kept on disk so a claim survives a restart of the board.
CREATE TABLE task_claims (
  taskId TEXT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  sessionId TEXT NOT NULL,
  actor TEXT NOT NULL
) STRICT;
