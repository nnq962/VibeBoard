-- The texts a document had before, with who wrote each and when.
CREATE TABLE document_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  documentId INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  actor TEXT NOT NULL,
  createdAt TEXT NOT NULL
) STRICT;
CREATE INDEX document_versions_document ON document_versions(documentId, id);
INSERT INTO document_versions (documentId, body, actor, createdAt)
  SELECT id, previous, actor, createdAt FROM documents WHERE previous IS NOT NULL;
ALTER TABLE documents DROP COLUMN previous;

-- What the owner wants changed in a document, about a passage of it or, with an empty quote, all of it.
CREATE TABLE document_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  documentId INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  quote TEXT NOT NULL,
  -- What comes right before the passage, to tell it from the same words elsewhere.
  before TEXT NOT NULL,
  body TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0 CHECK (resolved IN (0, 1))
) STRICT;
CREATE INDEX document_notes_document ON document_notes(documentId, id);
