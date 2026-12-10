-- Admin page (2026-12-06): daily activity counts, an event log, and which app each device runs.
ALTER TABLE sessions ADD COLUMN client TEXT;
CREATE TABLE IF NOT EXISTS activity (day TEXT NOT NULL, uid INTEGER NOT NULL, opens INTEGER NOT NULL DEFAULT 0, edits INTEGER NOT NULL DEFAULT 0, claude INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, uid));
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, uid INTEGER, kind TEXT NOT NULL, detail TEXT);
CREATE INDEX IF NOT EXISTS events_at ON events(at);
