-- Labels tag a project's tasks, any number per task. Deleting a label takes it off its tasks.
CREATE TABLE labels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  -- The name in lowercase (JavaScript, so Vietnamese letters too): one project cannot have "UI" and "ui".
  nameKey TEXT NOT NULL,
  color TEXT NOT NULL CHECK (color IN ('neutral', 'violet', 'blue', 'teal', 'orange', 'rose')),
  createdAt TEXT NOT NULL,
  UNIQUE (projectId, nameKey)
) STRICT;

CREATE TABLE task_labels (
  taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  labelId INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (taskId, labelId)
) STRICT;
CREATE INDEX task_labels_label ON task_labels(labelId);
