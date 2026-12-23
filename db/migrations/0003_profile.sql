-- The speaker profile shown on the public page, editable from admin. A single
-- row (id is pinned to 1) rather than key/value pairs, so a save is one atomic
-- update. Seeded with what the page used to hard-code, so applying this
-- migration changes nothing visible until the profile is edited.
-- photo_version 0 means no uploaded photo: the page falls back to /jeremy.png.
CREATE TABLE profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  links TEXT NOT NULL DEFAULT '[]',
  photo_version INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO profile (id, name, tagline, bio, location, links) VALUES (
  1,
  'Jeremy Meiss',
  'Developer Experience & Community Leader',
  'Technical Solution Architect, AI Native, at WWT, and previously head of Developer Advocacy at OneStream, CircleCI, Solace and Auth0. Thirty-plus years in tech, co-creator of DevOpsPartyGames and an organizer of DevOpsDays Kansas City and CommunityDays KC.',
  'Kansas City',
  '[{"label":"Blog","url":"https://jmeiss.me"},{"label":"LinkedIn","url":"https://linkedin.com/in/jeremymeiss"},{"label":"X","url":"https://twitter.com/IAmJerdog"},{"label":"Dev.to","url":"https://dev.to/jerdog"},{"label":"Sessionize","url":"https://sessionize.com/jeremy-meiss"}]'
);
