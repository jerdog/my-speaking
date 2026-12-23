// Accessibility check: runs axe-core against the public pages and the admin UI,
// in both themes, and exits non-zero on any WCAG 2.2 A/AA violation.
//
// It needs a running *dev* server, because admin only auto-authenticates under
// `import.meta.env.DEV`; a production build would demand a Cloudflare Access
// JWT. Seed the local D1 first so every page state has something to render:
//
//   npm run db:migrate:local && npm run db:seed:a11y
//   npm run dev            # in another terminal
//   npm run a11y           # A11Y_BASE_URL defaults to http://localhost:5173
//
// axe only finds a subset of barriers (no keyboard flow, no screen-reader
// wording), so a clean run is a floor, not a WCAG conformance claim.

import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const BASE_URL = process.env.A11Y_BASE_URL ?? "http://localhost:5173";

// Both themes, because light mode re-points the whole neutral palette in
// app.css: a pair that passes in dark can fail in light, and vice versa.
const THEMES = ["dark", "light"];

/**
 * Each entry is a page in a particular state. `setup` drives it into states
 * that only exist after interaction (the import dialog, the bulk-action bar),
 * since axe only sees what is in the DOM.
 */
const SCENARIOS = [
  { name: "home", path: "/" },
  { name: "talk", path: "/talks/a11y-featured" },
  { name: "admin", path: "/admin" },
  {
    name: "admin: import dialog",
    path: "/admin",
    setup: async (page) => {
      await page.getByRole("button", { name: /^Import/ }).click();
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "admin: drafts selected",
    path: "/admin",
    setup: async (page) => {
      await page.getByLabel(/^Select all drafts shown/).check();
      await page.getByRole("region", { name: "Bulk actions" }).waitFor();
    },
  },
  { name: "admin: profile", path: "/admin/profile" },
  { name: "admin: new talk", path: "/admin/talks/new" },
  { name: "admin: edit talk", path: "/admin/talks/a11y-4/edit" },
];

/** Returns what's wrong with the skip link, or null if it works. */
async function checkSkipLink(page) {
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => document.activeElement?.textContent?.trim());
  if (first !== "Skip to content") return `first Tab stop is "${first}"`;
  await page.keyboard.press("Enter");
  const landed = await page.evaluate(() => document.activeElement?.id);
  if (landed !== "main") return `focus went to "${landed || "nothing"}", not #main`;
  // Leave focus where a fresh page has it, so axe sees the default state.
  await page.evaluate(() => document.activeElement?.blur());
  return null;
}

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const browser = await chromium.launch({
  // Lets a local run reuse an already-downloaded Chromium build.
  executablePath: process.env.A11Y_CHROMIUM || undefined,
});

let failures = 0;

try {
  for (const theme of THEMES) {
    const context = await browser.newContext({ colorScheme: theme });
    for (const scenario of SCENARIOS) {
      const page = await context.newPage();
      const label = `${scenario.name} [${theme}]`;
      const response = await page.goto(BASE_URL + scenario.path, {
        waitUntil: "networkidle",
      });
      if (!response?.ok()) {
        console.error(`✗ ${label}: HTTP ${response?.status()} for ${scenario.path}`);
        failures++;
        await page.close();
        continue;
      }
      // `networkidle` matters for setup: under Vite dev it means every module
      // has loaded and React has hydrated, so clicks reach real handlers.
      await scenario.setup?.(page);

      // axe can't press keys. On a freshly loaded page, check the skip link is
      // the first Tab stop and actually moves focus into <main>.
      if (!scenario.setup) {
        const problem = await checkSkipLink(page);
        if (problem) {
          console.error(`✗ ${label}: skip link: ${problem}`);
          failures++;
          // Back to a clean page for axe: Enter navigated to #main.
          await page.goto(BASE_URL + scenario.path, { waitUntil: "networkidle" });
        }
      }

      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      if (violations.length === 0) {
        console.log(`✓ ${label}`);
      } else {
        failures += violations.length;
        console.error(`✗ ${label}: ${violations.length} violation(s)`);
        for (const v of violations) {
          console.error(`  - [${v.impact}] ${v.id}: ${v.help}`);
          console.error(`    ${v.helpUrl}`);
          for (const node of v.nodes.slice(0, 5)) {
            console.error(`      at ${node.target.join(" ")}`);
            const why = node.failureSummary?.split("\n").slice(1).join(" ").trim();
            if (why) console.error(`         ${why}`);
          }
          if (v.nodes.length > 5) console.error(`      …and ${v.nodes.length - 5} more`);
        }
      }
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
}

if (failures > 0) {
  console.error(`\n${failures} accessibility violation(s).`);
  process.exit(1);
}
console.log("\nNo accessibility violations found.");
