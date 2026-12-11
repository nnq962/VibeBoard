-- Answers an Agent offers with its question, and which question a comment by the owner answers.
ALTER TABLE task_events ADD COLUMN options TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(options));
ALTER TABLE task_events ADD COLUMN answerTo INTEGER;
