# Roadmap: getting off Noti.st

Goal: this site fully replaces Noti.st, so nothing depends on it being up.

Status below is from the code and git history as of 2026-12-14. Items marked
**verify** need a look at production, which hasn't been done yet.

## Already built

- Public home page + talk page with slide viewer, abstract, video, PDF download
- Admin: add/edit/delete talks, replace deck, publish/unpublish, draft preview
- Browser-side PDF → WebP pipeline with atomic versioned replacement
- Import from Noti.st (metadata, then decks), deck-from-URL, Sessionize prompts

## Cutover checklist

1. **verify** Production D1 has both migrations applied
   (`npm run db:migrate:remote`).
2. **verify** Noti.st import has run against the real profile; count talks vs.
   Noti.st; list any skipped for having no event date.
3. **verify** Every imported deck has been rendered ("decks ready to render"
   is 0) and spot-check a few for slide count and image quality.
4. Review drafts and publish them (preview at `/talks/<slug>`).
5. Confirm imported slugs match the old Noti.st URLs, then decide how to treat
   old links (redirect from wherever they're published/linked, update
   Sessionize/bio/social profiles).
6. Confirm the R2 custom domain (`SLIDES_CDN_URL`) serves slides publicly and
   Access protects only the admin/API paths.
7. Keep a backup: export of `talks` and the R2 bucket, so the data doesn't
   depend on any single service again.

## Gaps worth closing (not started)

- **No tests.** The risky logic (slugging, Noti.st parsing, Sessionize event
  matching, upload versioning) is pure enough to unit-test cheaply.
- No `/feed` (RSS) or sitemap/OpenGraph tags for sharing a talk link.
- No bulk operations in admin beyond Noti.st import.
- No automated deploy; `npm run deploy` is manual.
