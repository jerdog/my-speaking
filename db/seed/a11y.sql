-- Fixture data for the accessibility check (scripts/a11y.mjs) and for local
-- poking around. Not a migration: it lives outside db/migrations so it is never
-- applied to production. Covers every state the pages render differently:
-- published with and without slides, a draft with slides (badge, bulk publish)
-- and a draft without (the "Needs slides" badge). More than one talk past the
-- featured one, across two years, so the home grid shows its search and year
-- filters. The featured talk claims three slides so the slide viewer and its
-- controls render; the images themselves don't exist, which axe doesn't mind.

DELETE FROM talks WHERE id LIKE 'a11y-%';

INSERT INTO talks (id, slug, title, conference_name, location, event_date, abstract, slide_count, slides_version, published) VALUES
  ('a11y-1', 'a11y-featured', 'Building Communities That Last', 'DevOpsDays Kansas City', 'Kansas City, MO', '2026-09-20', 'What a decade of meetups taught me about keeping people coming back.', 3, 1, 1),
  ('a11y-2', 'a11y-second', 'Developer Experience Is a Product', 'CommunityDays KC', 'Kansas City, MO', '2026-05-02', 'Treating DX like a product, with users, research and a roadmap.', 0, 0, 1),
  ('a11y-3', 'a11y-third', 'CI/CD for the Rest of Us', 'All Things Open', 'Raleigh, NC', '2025-10-14', NULL, 0, 0, 1),
  ('a11y-4', 'a11y-draft-slides', 'Draft With Slides', 'Example Conf', NULL, '2025-06-01', NULL, 3, 1, 0),
  ('a11y-5', 'a11y-draft-empty', 'Draft Without Slides', 'Example Conf', NULL, '2025-03-01', NULL, 0, 0, 0);
