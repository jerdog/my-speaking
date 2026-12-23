# UI refresh: public page, admin, light/dark mode

Status: draft, awaiting approval. Written 2026-12-23.

## Intent

The current pages are plain neutral-on-black with no personality. The public
page is a long text list of 80+ talks with no thumbnails, and admin buries the
talk list under permanent import boxes even though the list is what gets used
daily. The owner wants both improved, and light/dark support throughout.

## Goals

- Public page introduces the speaker (bio, photo, links), features the most
  recent talk, and makes the full back catalog scannable and searchable.
- Admin is list-first, built for clearing a backlog of ~79 imported drafts.
- Every page follows the system light/dark setting by default, with a manual
  override.

## Non-goals

- No new brand colors or custom fonts. The owner is fine with current colors.
- No schema change, no new tags/topics column, no server-side search.
- No admin sidebar, and no separate Import/Sessionize pages.
- Importing logic (Noti.st, Sessionize, deck rendering) is unchanged.

## Anti-goals

- Admin must not lose any current capability (publish-all, delete drafts,
  pending-deck rendering, Noti.st/Sessionize import, new talk).
- Light mode must not leave any page half-themed (see Theme).

## Constraints (from AGENTS.md)

- Every admin/API route keeps `await requireAdmin(request)`; drafts stay 404
  publicly. This work is presentation only and must not touch that.
- Tailwind v4, styles in `app/app.css`, TypeScript, 2-space indent, double quotes.
- No test suite or linter: `npm run typecheck` is the gate, and UI changes are
  checked by running the dev server and looking at the pages.

## Approaches considered

Public page: (A) bio header + year-grouped list, (B) thumbnail grid with search
and year chips, (C) dense filterable list with hover preview. **Chosen: A's
header and featured talk, then B's grid.** C rejected because hover does not
exist on mobile and topic filters need a schema change.

Admin: (A) talks-first with status tabs, bulk bar and Import menu, (B) draft
review queue, (C) sidebar dashboard with stats. **Chosen: A's list, tabs, bulk
bar and Import menu, plus C's stats strip, without C's sidebar.** Once import
became a menu, the sidebar would hold a single item, so it is dropped.

Theme: (1) Tailwind `dark:` variant on prefers-color-scheme only, (2) class
based `dark:` variant with a toggle and system default. **Chosen: 2** because
the owner wants a way to override the system setting. (My call: details below.)

## Design

### Public page (`app/routes/home.tsx`)

1. **Header.** Photo, name, tagline, short bio and link row.
   - Name: Jeremy Meiss. Tagline: "Developer Experience & Community Leader".
   - Bio (summarized from his Sessionize profile): Technical Solution
     Architect, AI Native, at WWT; previously led Developer Advocacy at
     OneStream, CircleCI, Solace and Auth0; 30+ years in tech; co-creator of
     DevOpsPartyGames; organizer of DevOpsDays Kansas City and CommunityDays KC.
   - Links: Blog (jmeiss.me), LinkedIn, X (@IAmJerdog), Dev.to, Sessionize.
     Location: Kansas City. (My call: omit the Company and "Slides and Talks"
     links, since the latter is this site.)
   - Photo: `https://cdn.sessionize.com/image/4077-400o400o2-SMXXHoVnzy6h19Y4Cu54Ec.png`
     (400x400). My call: download it into the repo's static assets rather than
     hotlink Sessionize's CDN.
2. **Most recent talk.** As today (large cover, title, conference, date,
   location, abstract excerpt), laid out beside the header on wide screens.
3. **Talk grid.** Remaining talks as a responsive grid of cards (cover from
   slide 1, title, conference, date). Mobile 1-2 columns, desktop 3.
   - Search box filters by title and conference, client-side.
   - Year chips: "All" plus each year that has a talk, derived from `eventDate`.
   - Initial batch of 12, "Show more" reveals further batches. Covers use
     `loading="lazy"`. Talks with no slides get a plain placeholder tile.
   - The loader supplies a cover URL per talk via `slideUrl(...)`; it currently
     only does so for the featured talk. The 2 talks without slides yield null.
   - Empty-search state: "No talks match".

### Admin (`app/routes/admin.index.tsx`, `admin.tsx`)

1. **Layout.** Keep `admin.tsx` as the shell; add the theme toggle to its
   header. No sidebar.
2. **Stats strip** at the top: total, live (published), drafts, rendering
   (pending decks). Computed from data already in the loader.
3. **Talks list** is the main content: search box, status tabs with counts
   (All, Drafts, Published, No slides), rows with checkbox, small cover
   thumbnail, title, conference, date, status badge and Edit link.
4. **Sticky bulk bar** appears when rows are selected: "N selected" with
   Publish and Delete. Delete keeps the existing confirm. "Publish all with
   slides" remains available. Published talks are never deleted by the bulk
   delete (existing server rule, unchanged).
5. **Import menu** ("Import") next to "+ New talk". Opens Noti.st import and
   Sessionize import in a drawer or modal that reuses the existing sections'
   forms and actions. The URL-keyed `?notist=` behavior must survive imports and
   deletes as it does now, so the menu opens on its own when that param is set.
   Pending-deck rendering progress stays visible on the page.
6. Only presentation moves. Existing intents (`publish-all`, `delete-drafts`,
   `notist-import`, sessionize import) and their actions are unchanged. A
   publish-selected intent is the one new action, reusing the draft-publish
   logic restricted to chosen ids with slides.

### Theme (all routes)

- `@custom-variant dark` in `app.css` keyed off a `dark` class on `<html>`.
- A small inline script in `root.tsx` runs before paint: reads
  `localStorage.theme` (`light` | `dark` | absent = system), falls back to
  `prefers-color-scheme`, sets the class. This avoids a flash of wrong theme.
- A toggle (system / light / dark) in the public header and the admin header.
  While on "system", it follows live changes to the OS setting.
- Every page's hard-coded dark classes get light equivalents: `root.tsx`,
  `home`, `talk`, `admin.*`, shared components (e.g. `Busy`). Light mode must
  cover the talk page and admin edit/new forms too, otherwise those would
  stay dark in light mode.

## Left to the builder

- Exact visual styling, spacing, card and badge looks, and light-mode palette
  (neutral greys, same tone as today, no new accent).
- Drawer vs modal for the Import menu.
- Whether the grid's search/year state lives in URL search params (shareable)
  or component state. My lean: URL params.
- Where static assets live for the photo.

## Verification

`npm run typecheck`, then run the dev server and check both pages in light and
dark at mobile and desktop widths, plus the import, publish and delete flows
locally. No production deploy or remote migration is part of this work.
