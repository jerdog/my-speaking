# Roadmap: getting off Noti.st

Goal: this site fully replaces Noti.st, so nothing depends on it being up.

Status below is from the code, git history and a read-only production D1 query
on 2026-12-14. Items marked **verify** are still unchecked.

**Production snapshot (2026-12-14):** 81 talks, all imported from Noti.st;
79 have slides rendered; 0 decks pending; **only 2 published** (79 drafts).

## Already built

- Public home page + talk page with slide viewer, abstract, video, PDF download
- Admin: add/edit/delete talks, replace deck, publish/unpublish, draft preview
- Browser-side PDF → WebP pipeline with atomic versioned replacement
- Import from Noti.st (metadata, then decks), deck-from-URL, Sessionize prompts

## Cutover checklist

1. ~~Production D1 migrations applied~~ — done (the `notist_*` columns exist).
2. Noti.st import has run (81 talks). Talks with no slides in prod:
   `developer-experience-developer-productivity-2` (2025-06-27) and
   `developer-experience-is-central-to-devops-success-4` (2024-04-16); neither
   has a Noti.st deck URL, so they need a manual upload. **verify** the count against Noti.st and
   list any skipped for having no event date.
3. Decks rendered: 0 pending. Find the 2 talks with no slides (`slide_count = 0`)
   and spot-check a few others for slide count and image quality.
4. **This is the main blocker:** review the 79 drafts, then publish them with
   **Publish all drafts** in `/admin` (built, not yet deployed or run in prod) (preview at `/talks/<slug>`).
5. Old-URL redirects are built (`/<id>/<slug>` and `/<user>/<id>/<slug>` →
   301 `/talks/<slug>`, matched on Noti.st id, published talks only). Still
   needed: point the old domain at this Worker if links lived on a Noti.st
   custom domain, and update Sessionize/bio/social profiles.
6. Confirm the R2 custom domain (`SLIDES_CDN_URL`) serves slides publicly and
   Access protects only the admin/API paths.
7. Keep a backup: export of `talks` and the R2 bucket, so the data doesn't
   depend on any single service again.

## Gaps worth closing (not started)

- **No tests.** The risky logic (slugging, Noti.st parsing, Sessionize event
  matching, upload versioning) is pure enough to unit-test cheaply.
- No `/feed` (RSS) or sitemap/OpenGraph tags for sharing a talk link.
- No bulk operations in admin beyond Noti.st import.
- Deploys run through Cloudflare Workers Builds on push/merge; the production deploy command is `npm run deploy:ci`, which applies pending remote migrations first (see README).
