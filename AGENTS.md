# AGENTS.md

Guidance for AI coding agents (and humans) working in this repo. Keep it short;
detail lives in [`docs/`](docs/) and the [README](README.md).

## What this is

A self-hosted replacement for a Noti.st speaking portfolio: React Router
(framework mode) on a Cloudflare Worker, talk metadata and the speaker profile
in D1, slides and the profile photo in R2. Live at `talks.jmeiss.me`. The goal right now is to finish migrating off
Noti.st — see [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Commands

Needs Node 22.22 or newer (React Router's minimum; CI uses 24).

```bash
npm ci
npm run db:migrate:local   # create/upgrade the local D1 (required before dev)
npm run dev                # http://localhost:5173, admin auto-auths as ADMIN_EMAIL
npm run typecheck          # wrangler types + react-router typegen + tsc -b
npm run build
npm run deploy             # build + apply remote migrations + wrangler deploy (production!)
npm run db:migrate:remote  # applies migrations to PRODUCTION D1
```

There is no test suite and no linter. `npm run typecheck` is the verification
gate; run it before saying work is done. For UI changes, run the dev server and
look at the page, then run `npm run a11y` against it (needs
`npx playwright install chromium` and `npm run db:seed:a11y` once; CI runs it
on every PR; see the README). Use `neutral-500` or lighter for text:
`600`/`700` fail contrast in both themes.

## Layout

- `workers/app.ts` – Worker entry, hands every request to React Router.
- `app/routes.ts` – the route table (code-based, not file-based). Add routes here.
- `app/routes/` – `home`, `talk` (public); `admin.*` (UI); `api.*.ts`
  (JSON/streaming endpoints the admin UI calls); `slides.ts` (R2 proxy);
  `notist-redirect.ts` (old Noti.st URLs).
- `app/lib/*.server.ts` – server-only (Access JWT, Noti.st, Sessionize, deck fetch).
- `app/lib/*.client.ts` – browser-only (PDF rasterizing, upload orchestration).
- `app/lib/db.ts` – every D1 query. `app/lib/r2.ts` – builds every R2 key; if
  the layout changes, update the key patterns in `app/routes/slides.ts` too.
- `db/migrations/` – D1 migrations, applied in order by filename.

Full explanation: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Rules that are easy to break

1. **Binding names are API.** `DB` and `SLIDES_BUCKET` in `wrangler.jsonc` are
   what the code reads (`env.DB`). Don't rename them; the resource names are
   separate. Re-run `npm run typecheck` after editing `wrangler.jsonc`.
2. **Schema changes = a new migration file** (`db/migrations/000N_*.sql`).
   Never edit an applied migration. Add a talk column to `TalkRow`, `Talk` and
   `fromRow` in `app/lib/db.ts` (for the profile: `ProfileRow`, `Profile` and
   `getProfile`), plus the insert/update helpers if it is writable.
   Apply locally; ask before applying remote.
3. **Deck replacement is versioned and atomic.** Slides live at
   `talks/<id>/v<version>/…`; the talk row only points at a new version after
   every object lands. Never write into the live version's prefix.
4. **Every admin/API `loader` and `action` starts with
   `await requireAdmin(request)`** (`app/lib/access.server.ts`), as does the
   publish action in `talk.tsx`. Don't rely on the parent `admin.tsx` loader.
   It re-verifies the Cloudflare Access JWT and checks same-origin. The
   `import.meta.env.DEV` bypass must stay dev-only.
5. **Drafts must 404 publicly**, including their slide images and PDF
   (`slides.ts`, `talk.tsx`). Use `optionalAdmin` for owner preview.
6. **PDF → image conversion happens in the browser** (Workers can't run
   LibreOffice/Chromium). Don't move it server-side. Work that needs many
   subrequests (Noti.st deck import) is done one talk per request.
7. **Server-only code stays in `*.server.ts`**, browser-only in `*.client.ts`.

## Secrets and production

- `.dev.vars` holds a Cloudflare account id and API token. It is gitignored;
  never print, commit or paste it. Don't use it to hit production resources
  unless the user asks.
- `npm run deploy` and `db:migrate:remote` change production. Ask first.
  `deploy` applies pending migrations itself, before the new code goes live, so
  migrations must be additive/backward compatible: the old Worker keeps serving
  against the new schema until the deploy lands. Production deploys normally
  happen through Cloudflare Workers Builds on merge (deploy command
  `npm run deploy:ci`); see the README. Never use `deploy`/`deploy:ci` as the
  non-production deploy command, since previews share the production D1.
- `wrangler.jsonc` `vars` are public config (Access AUD, admin email, etc.),
  not secrets.

## Conventions

- TypeScript, 2-space indent, double quotes, `~/` alias for `app/`.
- Tailwind v4 (via `@tailwindcss/vite`), styles in `app/app.css`.
- Comments explain *why* (see existing ones in `db/migrations`, `wrangler.jsonc`).
- Small, single-purpose commits with a descriptive subject line.
