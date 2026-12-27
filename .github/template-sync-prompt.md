You are reviewing an upstream template for changes this repo should adopt.

- This repo (cwd) is the author's live speaking site. Read AGENTS.md first.
- The template is a general-purpose version of the same app, checked out
  read-only at ../template (https://github.com/jerdog/personal-slide-site).
- Last reviewed template commit is in the environment variable LAST (empty =
  first run: review the last 30 days of commits). Template HEAD is in HEAD_SHA.
  Read them with `echo "$LAST" "$HEAD_SHA"`.

Steps:
1. `git -C ../template log` the commits since the last reviewed one and read
   their diffs.
2. For each change, compare with the matching file here. Classify it:
   ADOPT (bug fix, security, accessibility, dependency/CI/tooling or feature
   improvement this repo lacks), SKIP (already here, or specific to being a
   template: placeholder content, docs for forkers, generic defaults that would
   override this site's own config or content), or DECIDE (judgment call).
3. Never suggest overwriting site-specific config, content, branding or
   wrangler.jsonc values. Respect AGENTS.md rules (migrations are new files,
   binding names unchanged).
4. Create ONE issue with `gh issue create --label template-sync`, titled
   "Template sync: <short date range>". Body: a short summary, then ADOPT items
   first (each with template commit sha, files, why, and the concrete change to
   make here), then DECIDE, then a one-line list of SKIPs. If nothing is worth
   adopting, still create the issue saying so, so the marker advances.
5. The last line of the body MUST be exactly: `Template HEAD: ` followed by the
   value of HEAD_SHA, with nothing after it.
Do not modify any files.
