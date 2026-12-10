-- The day a task is due, YYYY-MM-DD, or none.
ALTER TABLE tasks ADD COLUMN dueDate TEXT CHECK (dueDate IS NULL OR dueDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
CREATE INDEX tasks_due ON tasks(dueDate);
