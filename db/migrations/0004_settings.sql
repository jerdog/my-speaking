-- Admin-editable Sessionize settings. `settings` is a small key/value table
-- (currently the speaker id override); dismissed events get a row each so that
-- two removals in flight can't overwrite one another. Additive, so the old
-- Worker keeps running against it.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE sessionize_dismissed (
  event_id TEXT PRIMARY KEY
);
