import type { ReactNode } from "react";

import type { ProfileLink } from "~/lib/db";

// Brand paths are from Simple Icons (CC0). LinkedIn is no longer in Simple
// Icons at the brand's request, so its mark here is a simple hand-drawn "in";
// the globe and envelope are generic outline icons.
const brand = (d: string) => <path d={d} fill="currentColor" />;

const ICONS = {
  website: {
    name: "Website",
    svg: (
      <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      </g>
    ),
  },
  linkedin: {
    name: "LinkedIn",
    svg: (
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M3 0h18a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3zM5 9.5h3.4V19H5zM6.7 4.3a1.95 1.95 0 1 1 0 3.9 1.95 1.95 0 0 1 0-3.9zM10.5 9.5h3.25v1.4c.5-.9 1.7-1.65 3.3-1.65 3.3 0 3.95 2.1 3.95 4.9V19h-3.4v-4.2c0-1.1-.05-2.5-1.6-2.5-1.55 0-1.8 1.2-1.8 2.4V19h-3.7z"
      />
    ),
  },
  x: {
    name: "X",
    svg: brand(
      "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z",
    ),
  },
  devto: {
    name: "DEV",
    svg: brand(
      "M7.42 10.05c-.18-.16-.46-.23-.84-.23H6l.02 2.44.04 2.45.56-.02c.41 0 .63-.07.83-.26.24-.24.26-.36.26-2.2 0-1.91-.02-1.96-.29-2.18zM0 4.94v14.12h24V4.94H0zM8.56 15.3c-.44.58-1.06.77-2.53.77H4.71V8.53h1.4c1.67 0 2.16.18 2.6.9.27.43.29.6.32 2.57.05 2.23-.02 2.73-.47 3.3zm5.09-5.47h-2.47v1.77h1.52v1.28l-.72.04-.75.03v1.77l1.22.03 1.2.04v1.28h-1.6c-1.53 0-1.6-.01-1.87-.3l-.3-.28v-3.16c0-3.02.01-3.18.25-3.48.23-.31.25-.31 1.88-.31h1.64v1.3zm4.68 5.45c-.17.43-.64.79-1 .79-.18 0-.45-.15-.67-.39-.32-.32-.45-.63-.82-2.08l-.9-3.39-.45-1.67h.76c.4 0 .75.02.75.05 0 .06 1.16 4.54 1.26 4.83.04.15.32-.7.73-2.3l.66-2.52.74-.04c.4-.02.73 0 .73.04 0 .14-1.67 6.38-1.8 6.68z",
    ),
  },
  github: {
    name: "GitHub",
    svg: brand(
      "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
    ),
  },
  mastodon: {
    name: "Mastodon",
    svg: brand(
      "M23.268 5.313c-.35-2.578-2.617-4.61-5.304-5.004C17.51.242 15.792 0 11.813 0h-.03c-3.98 0-4.835.242-5.288.309C3.882.692 1.496 2.518.917 5.127.64 6.412.61 7.837.661 9.143c.074 1.874.088 3.745.26 5.611.118 1.24.325 2.47.62 3.68.55 2.237 2.777 4.098 4.96 4.857 2.336.792 4.849.923 7.256.38.265-.061.527-.132.786-.213.585-.184 1.27-.39 1.774-.753a.057.057 0 0 0 .023-.043v-1.809a.052.052 0 0 0-.02-.041.053.053 0 0 0-.046-.01 20.282 20.282 0 0 1-4.709.545c-2.73 0-3.463-1.284-3.674-1.818a5.593 5.593 0 0 1-.319-1.433.053.053 0 0 1 .066-.054c1.517.363 3.072.546 4.632.546.376 0 .75 0 1.125-.01 1.57-.044 3.224-.124 4.768-.422.038-.008.077-.015.11-.024 2.435-.464 4.753-1.92 4.989-5.604.008-.145.03-1.52.03-1.67.002-.512.167-3.63-.024-5.545zm-3.748 9.195h-2.561V8.29c0-1.309-.55-1.976-1.67-1.976-1.23 0-1.846.79-1.846 2.35v3.403h-2.546V8.663c0-1.56-.617-2.35-1.848-2.35-1.112 0-1.668.668-1.67 1.977v6.218H4.822V8.102c0-1.31.337-2.35 1.011-3.12.696-.77 1.608-1.164 2.74-1.164 1.311 0 2.302.5 2.962 1.498l.638 1.06.638-1.06c.66-.999 1.65-1.498 2.96-1.498 1.13 0 2.043.395 2.74 1.164.675.77 1.012 1.81 1.012 3.12z",
    ),
  },
  bluesky: {
    name: "Bluesky",
    svg: brand(
      "M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026",
    ),
  },
  youtube: {
    name: "YouTube",
    svg: brand(
      "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
    ),
  },
  sessionize: {
    name: "Sessionize",
    svg: brand(
      "M12 0c6.628 0 12 5.372 12 12v10c0 1.097-.903 2-2 2h-7.5l-.001-.169c-.049-2.894-1.347-4.902-3.709-5.96L24 12l-.32-.109c-2.858-.999-5.251-2.462-7.18-4.391-1.928-1.928-3.392-4.322-4.391-7.181L12 0 4 18c0 .667.167 1.167.5 1.5.334.334.834.5 1.5.5l.187.001c3.771.04 5.313 1.295 5.313 3.999H2c-1.097 0-2-.903-2-2V2C0 .903.903 0 2 0h10Zm7.207 4.793c-.781-.781-1.73-1.097-2.121-.707-.39.39-.074 1.34.707 2.121.781.781 1.731 1.098 2.121.707.391-.39.074-1.34-.707-2.121Z",
    ),
  },
  rss: {
    name: "RSS",
    svg: brand(
      "M19.199 24C19.199 13.467 10.533 4.8 0 4.8V0c13.165 0 24 10.835 24 24h-4.801zM3.291 17.415c1.814 0 3.293 1.479 3.293 3.295 0 1.813-1.485 3.29-3.301 3.29C1.47 24 0 22.526 0 20.71s1.475-3.294 3.291-3.295zM15.909 24h-4.665c0-6.169-5.075-11.245-11.244-11.245V8.09c8.727 0 15.909 7.184 15.909 15.91z",
    ),
  },
  email: {
    name: "Email",
    svg: (
      <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      </g>
    ),
  },
} satisfies Record<string, { name: string; svg: ReactNode }>;

export type LinkIconId = keyof typeof ICONS;

/** In the order the admin picker lists them. */
export const LINK_ICON_IDS = Object.keys(ICONS) as LinkIconId[];

export function linkIconName(id: LinkIconId): string {
  return ICONS[id].name;
}

/** Stored `icon` value meaning "show the label as text". */
export const ICON_NONE = "none";

function isLinkIconId(value: string): value is LinkIconId {
  return Object.hasOwn(ICONS, value);
}

/** Valid form/stored values: "" (auto), "none", or a known icon id. */
export function isLinkIconChoice(value: string): boolean {
  return value === "" || value === ICON_NONE || isLinkIconId(value);
}

// Hosts match exactly or as a subdomain (www., m., …).
const HOST_ICONS: [string, LinkIconId][] = [
  ["linkedin.com", "linkedin"],
  ["x.com", "x"],
  ["twitter.com", "x"],
  ["dev.to", "devto"],
  ["github.com", "github"],
  ["bsky.app", "bluesky"],
  ["youtube.com", "youtube"],
  ["youtu.be", "youtube"],
  ["sessionize.com", "sessionize"],
  ["mastodon.social", "mastodon"],
  ["hachyderm.io", "mastodon"],
  ["fosstodon.org", "mastodon"],
  ["infosec.exchange", "mastodon"],
];

function detectIcon(url: string): LinkIconId {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "website";
  }
  if (parsed.protocol === "mailto:") return "email";
  const host = parsed.hostname.toLowerCase();
  for (const [domain, id] of HOST_ICONS) {
    if (host === domain || host.endsWith(`.${domain}`)) return id;
  }
  // Mastodon is federated, so most instances can't be listed; these catch
  // the common "mastodon.*" hosts and feed URLs.
  if (host.split(".").includes("mastodon")) return "mastodon";
  if (/\/(feed|rss|atom)(\.xml)?\/?$|\.xml$/i.test(parsed.pathname)) return "rss";
  return "website";
}

/**
 * The icon to show for a link, or null to show its label as text. A missing
 * or unrecognized `icon` (rows saved before icons existed, hand edits) is
 * treated as auto.
 */
export function resolveLinkIcon(link: ProfileLink): LinkIconId | null {
  if (link.icon === ICON_NONE) return null;
  if (link.icon && isLinkIconId(link.icon)) return link.icon;
  return detectIcon(link.url);
}

/** Decorative; the surrounding link carries the accessible name. */
export function LinkIcon({ id, className }: { id: LinkIconId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
      {ICONS[id].svg}
    </svg>
  );
}
