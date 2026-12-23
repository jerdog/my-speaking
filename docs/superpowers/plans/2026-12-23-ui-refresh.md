# UI refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the public page and admin, with system-following light/dark mode on every route.

**Architecture:** Theme is a `dark` class on `<html>` set by a pre-paint inline script. Light mode is implemented by re-pointing Tailwind's `neutral`/status color CSS variables in `app.css`, so existing utility classes flip with no per-file edits. Public grid filtering is client-side state. Admin keeps its loader/actions; presentation moves, plus one new `publish-selected` intent.

**Tech Stack:** React Router (framework mode), Tailwind v4, Cloudflare Workers, D1.

**Spec:** `docs/superpowers/specs/2026-12-23-ui-refresh-design.md`

## Global Constraints

- Every admin route keeps `await requireAdmin(request)`; drafts stay 404 publicly.
- TypeScript, 2-space indent, double quotes, `~/` alias for `app/`.
- No schema change. No production deploy or remote migration.
- Verification gate is `npm run typecheck` plus looking at pages in the dev server (no test suite exists).
- Tone: existing neutral greys, no new accent color.

## Review Focus

- Empty search result on the public grid shows "No talks match" and no broken layout.
- Talks with `slideCount === 0` render a placeholder tile, not a broken image.
- Zero published talks still renders the page (header only, "No talks published yet.").
- Admin bulk publish ignores selected talks that have no slides or are already live.
- Admin selection is dropped for talks that vanish after delete/publish.
- Opening `/admin?notist=…` opens the Import menu on its own, so the list survives imports.
- Stored `theme` value other than `light`/`dark` is treated as system.

---

### Task 1: Theme foundation

**Files:**
- Modify: `app/app.css`, `app/root.tsx`, `app/components/SlideViewer.tsx:81`
- Create: `app/components/ThemeToggle.tsx`

**Interfaces:**
- Produces: `ThemeToggle(): JSX.Element` (default-less named export, cycles system → light → dark, persists to `localStorage.theme`, `light`/`dark` or key removed for system).

- [ ] **Step 1:** In `app.css`, add `@custom-variant dark (&:where(.dark, .dark *));` and a `html:not(.dark)` block that re-points `--color-neutral-50…950` to the inverted scale (950↔50, 900↔100, …), darkens `red/green/amber` 300/400 to 700/800 and 900/950 backgrounds/borders to light tints; set `color-scheme` per mode. Comment why (flip existing classes instead of editing every file).
- [ ] **Step 2:** In `root.tsx`, add `suppressHydrationWarning` to `<html>` and an inline `<script>` in `<head>` that applies `dark` from `localStorage.theme` or `prefers-color-scheme`, treating any other stored value as system. Replace `bg-white` in the progress bar with `bg-neutral-100`; body classes stay.
- [ ] **Step 3:** Create `ThemeToggle.tsx`; while on system, listen to the `prefers-color-scheme` media query and update the class live.
- [ ] **Step 4:** Replace paired `bg-white … text-black hover:bg-neutral-200` with `bg-neutral-100 … text-neutral-950 hover:bg-neutral-300` in `talk.tsx`, `admin.talks.edit.tsx`, `admin.talks.new.tsx`; SlideViewer active dot `bg-white` → `bg-neutral-100`.
- [ ] **Step 5:** Run `npm run typecheck`; expect no errors. Commit `Add light/dark theme with system default`.

### Task 2: Public page

**Files:**
- Modify: `app/routes/home.tsx`
- Create: `public/jeremy.png` (downloaded from `https://cdn.sessionize.com/image/4077-400o400o2-SMXXHoVnzy6h19Y4Cu54Ec.png`)

**Interfaces:**
- Consumes: `ThemeToggle` (Task 1).
- Produces: loader returns `{ featured, talks }` where each item is `Talk & { coverUrl: string | null }`; `talks` excludes `featured`.

- [ ] **Step 1:** Loader: attach `coverUrl` (slide 1 via `slideUrl`, or null when `slideCount === 0`) to every talk.
- [ ] **Step 2:** Header: photo, name, tagline "Developer Experience & Community Leader", bio summary, Kansas City, links (Blog `https://jmeiss.me`, LinkedIn `https://linkedin.com/in/jeremymeiss`, X `https://twitter.com/IAmJerdog`, Dev.to `https://dev.to/jerdog`, Sessionize `https://sessionize.com/jeremy-meiss`), `ThemeToggle` top right.
- [ ] **Step 3:** Featured talk card as today, below the header.
- [ ] **Step 4:** `TalkGrid` component: search input (title + conference), year chips derived from `eventDate`, 3-column responsive grid, batches of 12 with "Show more", `loading="lazy"` covers, placeholder tile when `coverUrl` is null, "No talks match" empty state.
- [ ] **Step 5:** `npm run typecheck`; run dev server, view `/` in light and dark at mobile and desktop widths. Commit `Redesign public page with bio header and talk grid`.

### Task 3: Admin

**Files:**
- Modify: `app/routes/admin.tsx`, `app/routes/admin.index.tsx`, `app/lib/db.ts`

**Interfaces:**
- Produces: `publishDraftsWithSlides(db: D1Database, ids?: string[]): Promise<number>` — with `ids`, only those drafts that have slides are published.
- Produces: loader `talks` items gain `coverUrl: string | null`.
- Produces: form intent `publish-selected` (repeated `talkId` fields) → redirect `/admin?published=N`.

- [ ] **Step 1:** `db.ts`: add the optional `ids` filter to `publishDraftsWithSlides`, still scoped to `published = 0 AND slide_count > 0`.
- [ ] **Step 2:** `admin.tsx`: add `ThemeToggle` to the header.
- [ ] **Step 3:** Loader: add `coverUrl` per talk. Action: handle `publish-selected`.
- [ ] **Step 4:** `StatsStrip`: total, live, drafts, rendering (= `pendingDecks.length`).
- [ ] **Step 5:** Talks list: search, status tabs with counts (All, Drafts, Published, No slides), rows with checkbox (drafts only), thumbnail, title, conference/date/slide count, status badge, Preview/Edit links.
- [ ] **Step 6:** Sticky bulk bar when rows are selected: Publish selected, Delete selected (existing confirm and `delete-drafts` intent). Keep "Publish all drafts" and "Delete all drafts" reachable from the list header.
- [ ] **Step 7:** `ImportMenu`: "Import" button next to "Add talk" opening a `<dialog>` drawer containing `NotistPanel` and the Sessionize needs-slides and upcoming sections unchanged; open initially when `notist` is set. `PendingDecks` stays on the page.
- [ ] **Step 8:** `npm run typecheck`; run dev server and exercise tabs, search, selection, import menu, light/dark. Commit `Redesign admin: talk list, bulk bar, import menu`.

### Task 4: Final check

- [ ] Run `npm run typecheck` and `npm run build`; both must pass. Confirm edit/new/talk pages look right in light mode.
