CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  repoPath TEXT NOT NULL,
  color TEXT NOT NULL,
  isDemo INTEGER NOT NULL DEFAULT 0 CHECK (isDemo IN (0, 1)),
  nextNumber INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL
) STRICT;

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  result TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high')),
  assignee TEXT NOT NULL CHECK (assignee IN ('unassigned', 'me', 'agent')),
  version INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
) STRICT;
CREATE INDEX tasks_project_status ON tasks(projectId, status);
