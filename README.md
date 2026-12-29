# Slide deck hosting

> **Note:** this is my personal site, but there is [a template that you can use](https://github.com/jerdog/personal-slide-site) to do this for yourself.

Self-hosted replacement for a Noti.st speaking portfolio, running on Cloudflare
Workers. It shows the most recent conference talk, lists past talks, and lets
you upload a slide deck and have it rendered on that talk's page.

- **Framework**: React Router v7/v8 (framework mode) on Workers
- **Metadata**: Cloudflare D1
- **Slides**: Cloudflare R2 (original PDF plus one WebP per slide)
- **Admin auth**: Cloudflare Access, re-verified in the Worker

## How slide conversion works

Workers can't run LibreOffice or a headless browser, so conversion happens in
your browser at upload time. Export the deck to PDF (Keynote, PowerPoint and
Google Slides all do this natively), pick it in the admin form, and the page
rasterizes each page with `pdf.js` and uploads the images plus the original PDF
to R2. No third-party conversion service is involved.

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Most recent talk, then all past talks |
| `/talks/:slug` | Slide viewer, abstract, video link, PDF download |
| `/slides/*` | Streams slide images/PDFs from R2 (fallback when no CDN domain) |
| `/admin` | Talk list, Sessionize prompts |
| `/admin/talks/new` | Add a talk and upload slides |
| `/admin/talks/:id/edit` | Edit metadata, replace slides, delete |
| `/api/talks*` | Upload endpoints used by the admin UI |

## Migrating from Noti.st

`/admin` has an **Import from Noti.st** panel. Paste your profile URL (or a
single presentation URL) and it lists what it finds; import individually or all
at once.

Noti.st never shipped the export API its docs promise, but every public page
serves JSON by appending `.json`, and that carries everything needed: the
title, the `blurb` HTML (converted to plain text for the abstract), and the
related event's name, `starts_on` date and address. The Noti.st slug is reused
so incoming URLs keep their shape.

The list lives in the page URL (`/admin?notist=…`), so it stays put as you
import from it one at a time, with a **Refresh** to pick up anything added on
Noti.st since. Rows already brought across link straight to the local talk.

Importing happens in two passes, because rendering a PDF needs a browser and
because pulling every deck in one request would blow through the Worker's
subrequest budget on a large backlog:

1. **Metadata** — one request creates all the talks as drafts, recording each
   deck's `download` URL. Presentations with no event date are skipped, since
   a talk needs a date.
2. **Decks** — the dashboard then shows "N decks ready to render". That button
   works through them one at a time: the Worker fetches each PDF into R2 and
   the browser rasterizes it. Leave the tab open.

Re-running an import skips anything already brought across, so it's safe to
run again after adding talks on Noti.st.

## Drafts, previewing and publishing

A talk is a draft until you publish it. Uploading or rendering a deck never
publishes by itself, so nothing goes live before you've looked at it.

A draft's page is a private preview: `/talks/its-slug` renders exactly as it
will once live, with a banner offering **Publish**, and is a plain 404 to
everyone else — as are its slide images and PDF. Published talks show a small
admin bar with **Unpublish**, which takes a talk back offline without deleting
it. Replacing the deck on a live talk leaves it live.

## Importing a deck from a URL

A talk's edit page can pull a deck straight from a URL instead of you
downloading and re-uploading it — handy for migrating decks that are already
hosted somewhere, such as Noti.st's `https://on.notist.cloud/pdf/deck-….pdf`.

The Worker fetches the PDF and streams it into R2 (the browser can't, because
the source host won't send CORS headers), then the admin page reads it back and
rasterizes it exactly as it would a local file. It goes through the same
versioned pipeline, so the talk only changes once every slide has landed.

Non-PDF responses and non-https URLs are rejected.

## Sessionize integration

If `SESSIONIZE_SPEAKER_ID` is set, `/admin` reads your Sessionize speaker feed
(`https://sessionize.com/api/speaker/json/<id>`) and shows:

- **Needs slides** — events that have already happened but have no talk here
  yet, each with a link that pre-fills the add-talk form.
- **Upcoming** — events still in the future.

Sessionize's speaker feed lists events and your session catalog as two separate
lists with no link between them, so it can tell you *that* an event happened but
not which talk you gave there. Matching an event to a talk is therefore done on
the Sessionize event id when present, otherwise on conference name plus year.

Leave `SESSIONIZE_SPEAKER_ID` blank to turn the whole section off.

## Local development

```bash
npm install
npm run db:migrate:local   # create the talks table in the local D1
npm run dev                # http://localhost:5173
```

Cloudflare Access sits in front of the deployed site, so there is no JWT to
verify locally. In dev the admin routes therefore authenticate as
`ADMIN_EMAIL` without checking anything. That branch is behind
`import.meta.env.DEV` and is stripped from production builds.

Other scripts:

```bash
npm run typecheck   # regenerates binding + route types, then tsc
npm run build
npm run deploy      # build, apply pending remote D1 migrations, then deploy
npm run deploy:ci   # the same minus the build, for Cloudflare Workers Builds
```

`deploy` runs the migrations in `db/migrations/` against the production D1
database *before* it publishes the new Worker, so a release that needs a new
column or table doesn't need a separate step. Because the previous Worker keeps
serving traffic until the deploy completes, write migrations so the old code
still works against the new schema (add, don't rename or drop).

### Accessibility check

`npm run a11y` runs [axe-core](https://github.com/dequelabs/axe-core) against
the home page, a talk page and every admin screen (including the import dialog
and the bulk-action bar), in both themes, and fails on any WCAG 2.2 A/AA
violation. It needs the dev server, since that's the only mode where admin
skips Access, and a seeded local D1:

```bash
npx playwright install chromium   # once
npm run db:seed:a11y              # fixture talks in every state (local only)
npm run dev                       # in another terminal
npm run a11y                      # A11Y_BASE_URL=... for a different port
```

The same check runs on every pull request and push to `main`
(`.github/workflows/a11y.yml`). When you add a page or a state that only appears
after interaction, add it to `SCENARIOS` in `scripts/a11y.mjs`. axe catches only
part of what matters, so keyboard-test new UI by hand as well.

## Weekly template review

`.github/workflows/template-sync.yml` runs every Monday (and on demand from the
Actions tab). It clones [`jerdog/personal-slide-site`](https://github.com/jerdog/personal-slide-site),
has Claude compare what changed there since the last review with this repo, and
opens one `template-sync` issue listing what to adopt, decide on or skip. It
never edits code. The repos share no git history, so the newest `template-sync`
issue ends with a `Template HEAD: <sha>` line that marks where the next run
starts; keep those issues (close them, don't delete them). It authenticates to
Anthropic with workload identity federation, so no API key secret is needed. It
runs the Claude Code CLI directly because `claude-code-action` is currently
rejected by the API
([anthropics/claude-code-action#2134](https://github.com/anthropics/claude-code-action/issues/2134)).
Run it manually with "force" ticked to re-review the last 30 days.

## Automatic deploys (Cloudflare Workers Builds)

The repo is connected to Cloudflare, which builds and deploys on push. The
settings live in the dashboard (Workers & Pages → your Worker → Settings →
Builds), not in this repo, so they need to match:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command (production branch) | `npm run deploy:ci` |
| Non-production branch deploy command | `npx wrangler versions upload` |

- `deploy:ci` applies pending D1 migrations and then deploys. If a migration
  fails, `&&` stops before `wrangler deploy`, so the previous Worker keeps
  serving.
- **Never** use `deploy` or `deploy:ci` as the non-production command. Preview
  builds share the production D1 database, so a migration run from a branch
  would change production data before the branch is merged.
- A preview of a branch that adds a migration runs the new code against the old
  schema until the branch is merged, so that preview can error. Production is
  unaffected.
- The build's API token needs D1 edit permission, or the migration step fails
  with an authorization error.

## First-time Cloudflare setup

These steps can't be scripted from the repo — do them once, then fill in
`wrangler.jsonc`.

1. **Create the D1 database and R2 bucket**

   ```bash
   npx wrangler d1 create speaking-db
   npx wrangler r2 bucket create my-speaking-slides
   ```

   Put the returned `database_id` into `wrangler.jsonc`, then apply the schema
   to the remote database:

   ```bash
   npm run db:migrate:remote
   ```

2. **Deploy and point the domain at the Worker**

   ```bash
   npm run deploy
   ```

   Add a route/custom domain for `talks.jmeiss.me` to the Worker in the
   Cloudflare dashboard (Workers & Pages → your Worker → Domains & Routes).

3. **Protect `/admin` with Cloudflare Access**

   In Zero Trust → Access → Applications, add a self-hosted application
   covering `talks.jmeiss.me/admin` (and `/api/talks*`), with a policy
   allowing your email. Then copy into `wrangler.jsonc`:

   - `CF_ACCESS_TEAM_DOMAIN` — e.g. `yourteam.cloudflareaccess.com`
   - `CF_ACCESS_AUD` — the application's Application Audience (AUD) tag
   - `ADMIN_EMAIL` — the email allowed to upload

   The Worker verifies the Access JWT itself, so a misconfigured or deleted
   Access application fails closed instead of exposing the admin API.

4. **Optional: serve slides straight from R2**

   By default slide images are streamed by the Worker from `/slides/*`. To
   serve them directly from R2 instead, give the bucket a public custom domain
   (R2 → bucket → Settings → Public access → Custom domain), e.g.
   `cdn.talks.jmeiss.me`, and set `SLIDES_CDN_URL` to it.

5. **Optional: Sessionize**

   Set `SESSIONIZE_SPEAKER_ID` to your Sessionize speaker id.

## Storage layout

```
talks/<talkId>/v<version>/source.pdf        original uploaded deck
talks/<talkId>/v<version>/slide-<n>.webp    one image per slide, 1-indexed
```

Each upload writes a new version, and the talk only points at it once every
file has landed. That makes replacing a deck atomic — visitors never see a mix
of the old and new one — and lets the images be cached immutably, since a given
URL's contents never change. The previous version is deleted once the new one
is live.

A talk also stays a draft (`published = 0`, hidden from the public pages and
from `/slides/*` but visible in `/admin`) until its first upload completes.
