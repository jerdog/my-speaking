# Link icons on the home page

## Intent

Profile links on the public home page (Blog, LinkedIn, X, …) render as icons
instead of underlined text. The icon for each link is chosen in the admin
profile page, where links are already managed.

## Goals

- Each link has an icon setting in admin: **Auto** (default), a specific icon,
  or **None (text)**.
- Auto picks an icon from the URL's host (linkedin.com → LinkedIn, etc.);
  unknown hosts get a generic globe.
- On the home page, an icon link shows only the icon. The label stays as the
  accessible name (`aria-label`) and the tooltip (`title`).
- "None (text)" renders the link as today's underlined label.

## Non-goals

- Uploading custom icon images.
- Changing the link list's size limits or validation beyond the new field.

## Approaches

- **A. Auto-detect from URL only:** nothing new in admin, but no way to
  override a wrong guess.
- **B. Per-link choice with Auto fallback (picked):** a small dropdown per link
  row. You get control without extra work for common sites.

## Design

- **Data:** `ProfileLink` gains optional `icon?: string` (an icon id, or
  `"none"`; missing = auto). Links live in the existing `profile.links` JSON
  column, so **no migration**. Old rows read as auto.
- **Icons:** `app/lib/icons.tsx` holds a fixed set of inline SVGs
  (`fill="currentColor"`, so they follow the light/dark theme) plus
  `resolveIcon(link)`. Proposed set: globe/website, LinkedIn, X, Dev.to,
  GitHub, Mastodon, Bluesky, YouTube, Sessionize (generic mic if no brand mark),
  email, RSS. Brand paths come from Simple Icons (CC0), copied in, with no runtime
  dependency.
- **Admin (`admin.profile.tsx`):** a `<select name="linkIcon">` per row,
  submitted in step with `linkLabel` / `linkUrl`. The action accepts only known
  icon ids, `"none"` or empty (auto), and rejects anything else.
- **Home (`home.tsx`):** icon links render as an `<a>` with `aria-label` and
  `title` set to the label, plus a focus ring. The hit target is about 32px.

## Left to the builder

The icon size and spacing should match the existing header styles. Optionally, show a
preview of the resolved icon next to the admin dropdown.
