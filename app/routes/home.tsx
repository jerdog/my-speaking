import { useMemo, useState } from "react";
import { Link } from "react-router";

import type { Route } from "./+types/home";
import { env } from "cloudflare:workers";
import { HomeLink } from "~/components/HomeLink";
import { ThemeToggle } from "~/components/ThemeToggle";
import { getProfile, listPublishedTalks } from "~/lib/db";
import { formatEventDate } from "~/lib/format";
import { LinkIcon, resolveLinkIcon } from "~/lib/icons";
import { profilePhotoUrl, slideUrl } from "~/lib/r2";

const BATCH = 12;

export function meta({ loaderData }: Route.MetaArgs) {
  const name = loaderData?.profile.name ?? "Speaking";
  return [
    { title: `Speaking — ${name}` },
    {
      name: "description",
      content: `Conference talks and slide decks by ${name}.`,
    },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  const [published, profile] = await Promise.all([
    listPublishedTalks(env.DB),
    getProfile(env.DB),
  ]);
  const talks = published.map((talk) => ({
    ...talk,
    // A talk with no deck has no slide 1, so it gets a placeholder tile.
    coverUrl:
      talk.slideCount > 0
        ? slideUrl(env.SLIDES_CDN_URL, talk.id, talk.slidesVersion, 1)
        : null,
  }));
  const [featured = null, ...rest] = talks;

  return {
    featured,
    talks: rest,
    profile,
    // Until a photo is uploaded from admin, the bundled one is used.
    photoUrl:
      profile.photoVersion > 0
        ? profilePhotoUrl(env.SLIDES_CDN_URL, profile.photoVersion)
        : "/jeremy.png",
  };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { featured, talks, profile, photoUrl } = loaderData;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
      {/* Outside <main>, so it's the page banner and the skip link jumps
          past the theme toggle and profile links straight to the talks. */}
      <header className="mb-12">
        <div className="mb-6 flex items-center justify-end gap-4">
          <HomeLink />
          <ThemeToggle />
        </div>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <img
            src={photoUrl}
            alt={profile.name}
            width={112}
            height={112}
            className="size-28 shrink-0 rounded-full border border-neutral-800 bg-neutral-900 object-cover"
          />
          <div>
            <h1 className="text-4xl font-bold tracking-tight">{profile.name}</h1>
            {profile.tagline && (
              <p className="mt-1 text-lg text-neutral-300">{profile.tagline}</p>
            )}
            {profile.location && (
              <p className="text-sm text-neutral-500">{profile.location}</p>
            )}
            {profile.bio && (
              <p className="mt-3 max-w-2xl whitespace-pre-line text-neutral-400">
                {profile.bio}
              </p>
            )}
            {profile.links.length > 0 && (
              <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                {profile.links.map((link) => {
                  const icon = resolveLinkIcon(link);
                  return (
                    <li key={link.url}>
                      {icon ? (
                        // Icon only, so the label becomes the accessible
                        // name and the hover tooltip.
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={link.label}
                          title={link.label}
                          className="-mx-1.5 flex h-8 w-8 items-center justify-center rounded text-neutral-300 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                        >
                          <LinkIcon id={icon} className="h-5 w-5" />
                        </a>
                      ) : (
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-neutral-300 underline hover:text-neutral-100"
                        >
                          {link.label}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="outline-none">
        {featured ? (
          <section className="mb-14">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-widest text-neutral-500">
              Most recent talk
            </h2>
            <Link
              to={`/talks/${featured.slug}`}
              className="group grid overflow-hidden rounded-xl border border-neutral-800 transition-colors hover:border-neutral-600 md:grid-cols-2"
            >
              <Cover
                url={featured.coverUrl}
                title={featured.title}
                className="md:h-full"
              />
              <div className="flex flex-col justify-center p-6">
                <h3 className="text-2xl font-semibold group-hover:underline">
                  {featured.title}
                </h3>
                <p className="mt-1 text-neutral-400">
                  {featured.conferenceName} · {formatEventDate(featured.eventDate)}
                  {featured.location ? ` · ${featured.location}` : ""}
                </p>
                {featured.abstract && (
                  <p className="mt-3 line-clamp-4 text-neutral-300">
                    {featured.abstract}
                  </p>
                )}
              </div>
            </Link>
          </section>
        ) : (
          <p className="mb-14 text-neutral-500">No talks published yet.</p>
        )}

        {talks.length > 0 && <TalkGrid talks={talks} />}
      </main>
    </div>
  );
}

type GridTalk = Route.ComponentProps["loaderData"]["talks"][number];

function Cover({
  url,
  title,
  className = "",
  lazy = false,
}: {
  url: string | null;
  title: string;
  className?: string;
  lazy?: boolean;
}) {
  if (!url) {
    return (
      <div
        aria-hidden="true"
        className={`flex aspect-video w-full items-center justify-center bg-neutral-900 text-xs uppercase tracking-widest text-neutral-500 ${className}`}
      >
        No slides yet
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={`Title slide for ${title}`}
      loading={lazy ? "lazy" : undefined}
      className={`aspect-video w-full bg-neutral-900 object-contain ${className}`}
    />
  );
}

/**
 * Everything is filtered in the browser: the loader already sends every
 * published talk, and a portfolio of this size doesn't need a round trip per
 * keystroke.
 */
function TalkGrid({ talks }: { talks: GridTalk[] }) {
  const [query, setQuery] = useState("");
  const [year, setYear] = useState<string | null>(null);
  const [shown, setShown] = useState(BATCH);

  const years = useMemo(
    () => [...new Set(talks.map((talk) => talk.eventDate.slice(0, 4)))],
    [talks],
  );

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return talks.filter(
      (talk) =>
        (year === null || talk.eventDate.startsWith(year)) &&
        (needle === "" ||
          talk.title.toLowerCase().includes(needle) ||
          talk.conferenceName.toLowerCase().includes(needle)),
    );
  }, [talks, query, year]);

  // Changing a filter starts the list over, rather than leaving the reader
  // part-way down a batch size that belonged to the previous result.
  function filter(update: () => void) {
    update();
    setShown(BATCH);
  }

  const visible = matches.slice(0, shown);

  return (
    <section aria-label="All talks">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(event) => filter(() => setQuery(event.target.value))}
          placeholder={`Search ${talks.length} talks…`}
          aria-label="Search talks"
          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 focus:border-neutral-500 sm:max-w-xs"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Year">
          <YearChip active={year === null} onClick={() => filter(() => setYear(null))}>
            All
          </YearChip>
          {years.map((y) => (
            <YearChip
              key={y}
              active={year === y}
              onClick={() => filter(() => setYear(y))}
            >
              {y}
            </YearChip>
          ))}
        </div>
      </div>

      {/* The grid changes under the reader as they type or pick a year; this
          says what happened without moving focus off the control. */}
      <p role="status" className="sr-only">
        {query || year
          ? `${matches.length} talk${matches.length === 1 ? "" : "s"} found`
          : ""}
      </p>

      {matches.length === 0 ? (
        <p className="py-10 text-center text-neutral-500">No talks match.</p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((talk) => (
            <li key={talk.id}>
              <Link to={`/talks/${talk.slug}`} className="group block">
                <div className="overflow-hidden rounded-lg border border-neutral-800 transition-colors group-hover:border-neutral-600">
                  <Cover url={talk.coverUrl} title={talk.title} lazy />
                </div>
                <h3 className="mt-3 font-medium group-hover:underline">
                  {talk.title}
                </h3>
                <p className="text-sm text-neutral-400">
                  {talk.conferenceName} · {formatEventDate(talk.eventDate)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {visible.length < matches.length && (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setShown((count) => count + BATCH)}
            className="rounded border border-neutral-700 px-4 py-2 text-sm hover:border-neutral-500"
          >
            Show more ({matches.length - visible.length} left)
          </button>
        </div>
      )}
    </section>
  );
}

function YearChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-sm ${
        active
          ? "border-neutral-100 bg-neutral-100 text-neutral-950"
          : "border-neutral-700 text-neutral-400 hover:border-neutral-500"
      }`}
    >
      {children}
    </button>
  );
}
