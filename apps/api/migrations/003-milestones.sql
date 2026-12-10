-- Milestones group a project's tasks into stages such as releases. Deleting a project deletes its milestones;
-- deleting a milestone leaves its tasks, and a project's active milestone, without one.
CREATE TABLE milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  -- The name in lowercase (JavaScript, so Vietnamese letters too): one project cannot have "Beta" and "beta".
  nameKey TEXT NOT NULL,
  position INTEGER NOT NULL,
  dueDate TEXT CHECK (dueDate IS NULL OR dueDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  closed INTEGER NOT NULL DEFAULT 0 CHECK (closed IN (0, 1)),
  createdAt TEXT NOT NULL,
  UNIQUE (projectId, nameKey)
) STRICT;

ALTER TABLE projects ADD COLUMN activeMilestoneId INTEGER REFERENCES milestones(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN milestoneId INTEGER REFERENCES milestones(id) ON DELETE SET NULL;
CREATE INDEX tasks_milestone ON tasks(milestoneId);
