-- Reports, plans and other texts Agents write for the owner to read again, kept per project.
CREATE TABLE documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  -- The task it was written for; a document outlives it.
  taskId TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  titleKey TEXT NOT NULL,
  body TEXT NOT NULL,
  -- The text before the latest change, to go back to.
  previous TEXT,
  actor TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  -- Null until the owner opens it, and again once it changes.
  readAt TEXT,
  UNIQUE (projectId, titleKey)
) STRICT;

-- Images only a document shows.
ALTER TABLE attachments ADD COLUMN documentId INTEGER REFERENCES documents(id) ON DELETE CASCADE;
