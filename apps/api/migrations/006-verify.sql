-- Steps the owner follows to check a task's result themselves; result says what was done, verify how to see it.
ALTER TABLE tasks ADD COLUMN verify TEXT NOT NULL DEFAULT '';
