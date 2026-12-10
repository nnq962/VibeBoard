-- Comments in which an Agent asks the owner something and waits for the answer.
ALTER TABLE task_events ADD COLUMN question INTEGER NOT NULL DEFAULT 0 CHECK (question IN (0, 1));
