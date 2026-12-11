-- The steps an Agent splits a task into, as [{"title": ..., "done": ...}].
ALTER TABLE tasks ADD COLUMN steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(steps));
