-- Events removed from the Sessionize "Needs slides" suggestions, one row each
-- so that two removals in flight can't overwrite one another (the earlier
-- JSON list in `settings` was read-modify-write). Additive, so the old Worker
-- keeps running against it.
CREATE TABLE sessionize_dismissed (
  event_id TEXT PRIMARY KEY
);
