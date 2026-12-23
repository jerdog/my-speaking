# Editable profile (admin)

Status: approved 2026-12-23. Small change, built straight from this design.

## Intent
The public page's name, tagline, bio, location, links and photo were hard-coded
in `home.tsx`. The owner wants to edit them from admin without a deploy.

## Goals / non-goals
- Edit name, tagline, bio (plain text), location, links and photo in admin.
- Non-goals: rich text, multiple profiles, layout/theme changes.
- Anti-goal: a deploy or migration must not blank the public page.

## Approach
One sensible way, so no menu: a one-row D1 `profile` table plus an R2 photo.
Rejected: JSON in R2 (awkward to validate/edit) and KV (new binding for one row).

## Design
- **Data:** migration `0003_profile.sql` creates `profile` (id fixed to 1) and
  seeds today's values, so the form opens filled in and the page is unchanged.
  Links are a JSON array of `{label, url}`. Apply locally only; production
  migration needs the owner's OK and must run **before** deploying this code.
- **Photo:** the browser crops to a 512px square WebP, PUTs it to
  `api/profile/photo/:version` (admin-only), stored at `profile/v<n>/photo.webp`.
  The profile row only points at the new version after the save validates the
  object exists and `n` is newer; older versions are then deleted (same rule as
  decks: never write into the live version). Max 5 MB, images only. Served from
  the CDN like slides, or streamed by `slides.ts` (no draft check, it's public).
  `photo_version = 0` means "use the static `/jeremy.png`".
- **Admin:** `admin/profile` (header link), `requireAdmin` on loader and action.
  Limits: name/tagline/location ≤ 120, bio ≤ 2000, ≤ 10 links, label ≤ 40,
  `http`/`https` URLs only. Links can be added, removed and moved up/down.
- **Public page:** `home.tsx` reads the profile; title and meta use the name.

## Left to the builder
Visual styling of the form (matches existing admin forms).
