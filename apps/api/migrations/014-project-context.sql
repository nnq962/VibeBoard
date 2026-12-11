-- What every Agent should know about a project, written by the owner.
ALTER TABLE projects ADD COLUMN context TEXT NOT NULL DEFAULT '';

-- What Agents suggest adding to it, until the owner takes or drops it.
CREATE TABLE context_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  body TEXT NOT NULL,
  createdAt TEXT NOT NULL
) STRICT;
CREATE INDEX context_notes_project ON context_notes(projectId, id);
