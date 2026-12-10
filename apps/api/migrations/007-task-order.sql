-- Where a task sits in its Kanban lane: lower ranks first. Ranks are shared by every project, so a project's lane and
-- the all-projects lane keep the same order. Existing tasks keep the order the board showed: newest first.
ALTER TABLE tasks ADD COLUMN rank REAL NOT NULL DEFAULT 0;
UPDATE tasks SET rank = -rowid;
CREATE INDEX tasks_status_rank ON tasks(status, rank);
