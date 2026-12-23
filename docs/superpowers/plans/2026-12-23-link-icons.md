# Link Icons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Profile links on the home page render as icons chosen per link in admin.

**Architecture:** Optional `icon` field on each `ProfileLink` in the existing JSON column (no migration). A single `app/lib/icons.tsx` module owns the icon set, the URL→icon auto-detection and the `<LinkIcon>` component; admin and home both import it.

**Tech Stack:** React Router 8, React 19, Tailwind v4, inline SVG (Simple Icons paths, CC0).

**Spec:** `docs/superpowers/specs/2026-12-23-link-icons-design.md`

## Global Constraints

- No D1 migration; existing links without `icon` behave as Auto.
- No new runtime dependency; SVGs inlined with `fill="currentColor"`.
- Icon-only links keep the label as `aria-label` and `title`.
- Verification gate is `npm run typecheck` plus looking at the pages (repo has no test suite).

## Review Focus

- Existing saved links (no `icon` key) render with an auto-detected icon, not as broken/blank.
- A hand-edited or stale `icon` value not in the set falls back to Auto rather than crashing.
- `www.` and subdomains (e.g. `www.linkedin.com`, `m.youtube.com`) still auto-detect.
- Unknown hosts get the globe; `twitter.com` and `x.com` both map to X.
- A link set to "None (text)" renders as the old underlined text link.

---

### Task 1: Icon module + data field

**Files:** Create `app/lib/icons.tsx`; modify `app/lib/db.ts` (`ProfileLink`).

**Produces:**
- `ProfileLink.icon?: string` (`"none"`, an icon id, or absent = auto)
- `LINK_ICON_IDS: readonly LinkIconId[]`, `LINK_ICON_NAMES: Record<LinkIconId, string>`
- `isLinkIconChoice(value: string): boolean` (`""`, `"none"`, or a known id)
- `resolveLinkIcon(link: ProfileLink): LinkIconId | null` (null = text)
- `LinkIcon({ id, className }): JSX.Element` (decorative, `aria-hidden`)

Icon ids: `website, linkedin, x, devto, github, mastodon, bluesky, youtube, sessionize, rss, email`.

- [ ] Implement; `npm run typecheck` passes.

### Task 2: Admin icon picker

**Files:** Modify `app/routes/admin.profile.tsx`.

- [ ] Per-row `<select name="linkIcon">`: "Auto", "None (text)", then each icon by name; resolved icon preview beside it.
- [ ] Action reads `linkIcon` in step with labels/urls, rejects values failing `isLinkIconChoice`, stores `icon` only when non-empty.
- [ ] Typecheck; in dev, save a link with each mode and reload.

### Task 3: Home page rendering

**Files:** Modify `app/routes/home.tsx:81-95`.

- [ ] Icon links: `<a aria-label title>` around `<LinkIcon>`, ~32px target, visible focus ring; `null` → existing text link.
- [ ] Typecheck; view home page in light and dark.
- [ ] Commit and push branch.
