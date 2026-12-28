# Architecture

## Request flow

```
Browser ──► Cloudflare Access (/admin, /api/talks*)  ──► Worker (workers/app.ts)
                                                          │ React Router handler
                                                          ├─ D1  (env.DB)             talk metadata
                                                          └─ R2  (env.SLIDES_BUCKET)  PDFs + WebP slides
Public pages (/, /talks/:slug) skip Access; slide images come from the R2 custom
domain (SLIDES_CDN_URL) or, if unset, from the Worker at /slides/*.
```

## Data model

Two tables (`db/migrations/`): `talks`, and `profile`, a single row (`id` = 1)
holding the speaker details edited at `/admin/profile`. Notable `talks` columns:

| Column | Meaning |
| --- | --- |
| `slug` | URL segment; reuses the Noti.st slug on import |
| `published` | 0 = draft (preview-only for admin), 1 = live |
| `slides_version`, `slide_count` | Current committed deck; 0 = none yet |
| `sessionize_event_id` | Links a talk to a Sessionize event |
| `notist_id`, `notist_download_url` | Import bookkeeping; the URL is where the deck PDF is fetched from in pass 2 |

`app/lib/db.ts` maps snake_case rows to the camelCase `Talk` type; every query
lives there.

## Slide storage and the upload pipeline

```
talks/<talkId>/v<version>/source.pdf
talks/<talkId>/v<version>/slide-<n>.webp      (1-indexed)
```

Upload (client, `upload-talk.client.ts`):

1. `POST /api/talks` creates a new talk (or reuse an existing id); the server returns `uploadVersion`.
2. Browser rasterizes the PDF with pdf.js (`pdf-to-images.client.ts`).
3. `PUT api/talks/:id/v/:version/source` and `…/slides/:n` for each file.
4. `PATCH /api/talks/:id` commits the version (`commitTalkSlides`) and the
   old version is deleted (`deleteOtherVersions`).

Because the row only flips after step 4, a half-finished upload is invisible.
Versioned keys also let slide images be cached as immutable.

Deck from URL (`deck-import.server.ts`, `api.talk-import-source.ts`): the Worker
fetches an https PDF into R2 (the source host has no CORS), then the browser
reads it back from R2 and runs steps 2–4. Only `application/pdf` over https.

## Admin auth

`access.server.ts`: `requireAdmin` = same-origin check + verify the
`Cf-Access-Jwt-Assertion` JWT against the team's JWKS (`jose`), audience
`CF_ACCESS_AUD`, email must equal `ADMIN_EMAIL`. `optionalAdmin` returns null
instead of throwing, used so the owner can preview drafts on public URLs.
In `vite dev` it returns `ADMIN_EMAIL` unconditionally.

## Old Noti.st URLs

`routes/notist-redirect.ts` serves `/:id/:slug` and `/:user/:id/:slug`, looks the
talk up by `notist_id` and 301s to `/talks/<slug>` (published talks only). It
matches on id, not slug, because local slugs can gain a `-2` suffix.

## Integrations

- **Noti.st** (`notist.server.ts`): public pages return JSON when `.json` is
  appended. Pass 1 creates draft talks (metadata only, in one request); pass 2
  (dashboard "decks ready to render") fetches each PDF into R2 and the browser
  renders it. Idempotent via `notist_id`.
- **Sessionize** (`sessionize.server.ts`): reads the speaker feed to show
  "Needs slides" and "Upcoming" in `/admin`. Disabled when
  `SESSIONIZE_SPEAKER_ID` is empty.

## Cloudflare resources

| Thing | Name |
| --- | --- |
| Worker | `my-speaking` |
| D1 | `speaking-db` (binding `DB`) |
| R2 | `my-speaking-slides` (binding `SLIDES_BUCKET`) |
| Domain | `talks.jmeiss.me`, CDN `cdn.talks.jmeiss.me` |
| Access | self-hosted app covering `/admin` and `/api/talks*` |

First-time setup steps are in the README.
