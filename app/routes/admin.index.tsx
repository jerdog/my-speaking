import { useEffect, useRef, useState } from "react";
import {
  Form,
  Link,
  redirect,
  useNavigation,
  useRevalidator,
} from "react-router";

import { BusyButton } from "~/components/Busy";

import type { Route } from "./+types/admin.index";
import { requireAdmin } from "~/lib/access.server";
import { env } from "cloudflare:workers";
import {
  deleteDrafts,
  getDismissedSessionizeIds,
  getSessionizeSpeakerId,
  insertTalk,
  listAllTalks,
  listDraftIds,
  publishDraftsWithSlides,
  clearDismissedSessionizeIds,
  dismissSessionizeIds,
  setSessionizeSpeakerId,
  slugify,
  uniqueSlug,
} from "~/lib/db";
import { formatEventDate } from "~/lib/format";
import { fetchNotistPresentations } from "~/lib/notist.server";
import { deleteTalkObjects, slideUrl } from "~/lib/r2";
import {
  draftTalkFromEvent,
  fetchSessionizeEvents,
  parseSessionizeSpeakerId,
  splitSessionizeEvents,
  type SessionizeEvent,
} from "~/lib/sessionize.server";
import { importDeckFromUrl } from "~/lib/upload-talk.client";

export function meta() {
  return [{ title: "Talks — Admin" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);

  const url = new URL(request.url);
  const talks = await listAllTalks(env.DB);

  let sessionize: {
    upcoming: SessionizeEvent[];
    needsSlides: SessionizeEvent[];
    dismissedCount: number;
    speakerId: string;
    error: string | null;
  } = {
    upcoming: [],
    needsSlides: [],
    dismissedCount: 0,
    speakerId: "",
    error: null,
  };

  const speakerId = await getSessionizeSpeakerId(
    env.DB,
    env.SESSIONIZE_SPEAKER_ID,
  );
  sessionize.speakerId = speakerId ?? "";
  if (speakerId) {
    try {
      const events = await fetchSessionizeEvents(speakerId);
      const today = new Date().toISOString().slice(0, 10);
      const split = splitSessionizeEvents(events, talks, today);
      const dismissed = new Set(await getDismissedSessionizeIds(env.DB));
      sessionize = {
        ...sessionize,
        upcoming: split.upcoming,
        needsSlides: split.needsSlides.filter((e) => !dismissed.has(e.id)),
        dismissedCount: split.needsSlides.filter((e) => dismissed.has(e.id))
          .length,
      };
    } catch (error) {
      sessionize.error =
        error instanceof Error ? error.message : "Failed to load Sessionize";
    }
  }

  // Drafts imported from Noti.st whose deck hasn't been rendered yet. The
  // rendering has to happen in a browser, so it's driven from the page.
  const pendingDecks = talks
    .filter((talk) => talk.notistDownloadUrl && talk.slideCount === 0)
    .map((talk) => ({
      id: talk.id,
      title: talk.title,
      uploadVersion: talk.slidesVersion + 1,
    }));

  // The Noti.st list is keyed off the URL rather than an action result, so it
  // survives an import instead of vanishing and needing a fresh lookup.
  const notistUrl = url.searchParams.get("notist")?.trim() ?? "";
  let notist: {
    url: string;
    found: NotistPreviewItem[];
    error: string | null;
    /** Detail lookups that failed, so missing decks aren't mistaken for real. */
    detailFailures: { count: number; first: string | null };
  } | null = null;

  if (notistUrl) {
    const importedByNotistId = new Map(
      talks
        .filter((talk) => talk.notistId)
        .map((talk) => [talk.notistId as string, talk]),
    );
    const detailErrors: string[] = [];
    try {
      const presentations = await fetchNotistPresentations(notistUrl, {
        skipDetailFor: new Set(importedByNotistId.keys()),
        onDetailError: (message) => detailErrors.push(message),
      });
      notist = {
        url: notistUrl,
        error: null,
        detailFailures: {
          count: detailErrors.length,
          first: detailErrors[0] ?? null,
        },
        found: presentations.map((p) => ({
          id: p.id,
          title: p.title,
          conferenceName: p.conferenceName,
          eventDate: p.eventDate,
          hasDeck: p.downloadUrl !== null,
          importedSlug: importedByNotistId.get(p.id)?.slug ?? null,
        })),
      };
    } catch (error) {
      notist = {
        url: notistUrl,
        found: [],
        detailFailures: { count: 0, first: null },
        error: error instanceof Error ? error.message : "Noti.st unavailable",
      };
    }
  }

  const publishedParam = url.searchParams.get("published");
  const justPublished =
    publishedParam !== null && Number.isInteger(Number(publishedParam))
      ? Number(publishedParam)
      : null;

  const deletedParam = url.searchParams.get("deleted");
  const justDeleted =
    deletedParam !== null && Number.isInteger(Number(deletedParam))
      ? Number(deletedParam)
      : null;

  // A missing param must stay missing: Number(null) is 0, which would report
  // "Imported 0 talks" on every visit.
  const importedParam = url.searchParams.get("imported");
  const imported = importedParam === null ? NaN : Number(importedParam);
  const skippedNoDate = Number(url.searchParams.get("skipped"));

  return {
    talks: talks.map((talk) => ({
      ...talk,
      coverUrl:
        talk.slideCount > 0
          ? slideUrl(env.SLIDES_CDN_URL, talk.id, talk.slidesVersion, 1)
          : null,
    })),
    sessionize,
    pendingDecks,
    notist,
    justPublished,
    justDeleted,
    lastImport: Number.isInteger(imported)
      ? { imported, skippedNoDate: skippedNoDate || 0 }
      : null,
  };
}

interface ActionResult {
  imported?: number;
  /** A success note for actions that don't import talks. */
  message?: string;
  error?: string | null;
  /** Prefix for `error`; defaults to the import wording. */
  errorLabel?: string;
}

export interface NotistPreviewItem {
  id: string;
  title: string;
  conferenceName: string | null;
  eventDate: string | null;
  hasDeck: boolean;
  /** Slug of the local talk once imported, for jumping straight to it. */
  importedSlug: string | null;
}

export async function action({
  request,
}: Route.ActionArgs): Promise<ActionResult | Response> {
  await requireAdmin(request);

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "sessionize");

  if (intent === "publish-all") {
    const count = await publishDraftsWithSlides(env.DB);
    return redirect(`/admin?published=${count}`);
  }
  if (intent === "publish-selected") {
    const ids = formData.getAll("talkId").map(String);
    const count = await publishDraftsWithSlides(env.DB, ids);
    return redirect(`/admin?published=${count}`);
  }
  if (intent === "delete-drafts") return deleteDraftsAction(formData);
  if (intent === "notist-import") return notistImport(formData);
  if (intent === "sessionize-dismiss") {
    const ids = formData.getAll("eventId").map(String).filter(Boolean);
    await dismissSessionizeIds(env.DB, ids);
    return {
      message: `Removed ${ids.length} suggestion${ids.length === 1 ? "" : "s"}.`,
    };
  }
  if (intent === "sessionize-restore") {
    await clearDismissedSessionizeIds(env.DB);
    return { message: "Restored removed suggestions." };
  }
  if (intent === "sessionize-profile") return sessionizeProfile(formData);
  return sessionizeImport(formData);
}

/**
 * Deletes the selected drafts, or every draft, along with their slides, so a
 * batch can be cleared and re-imported from Noti.st. Published talks are never
 * touched, whatever the form says.
 */
async function deleteDraftsAction(formData: FormData) {
  const requested = formData.getAll("talkId").map(String);
  const ids = await listDraftIds(
    env.DB,
    requested.includes("all") ? "all" : requested,
  );

  // Slides go first, as on the edit page: if that fails part-way the rows are
  // still there and the delete can simply be run again. A few at a time keeps
  // well inside the Worker's limit on concurrent connections.
  for (let i = 0; i < ids.length; i += 5) {
    await Promise.all(
      ids.slice(i, i + 5).map((id) => deleteTalkObjects(env.SLIDES_BUCKET, id)),
    );
  }
  const count = await deleteDrafts(env.DB, ids);

  // Keep the Noti.st list open, since re-importing is usually the next step.
  const back = new URLSearchParams({ deleted: String(count) });
  const notistUrl = String(formData.get("notistUrl") ?? "").trim();
  if (notistUrl) back.set("notist", notistUrl);
  return redirect(`/admin?${back}`);
}

/** Saves a new Sessionize speaker, after checking its feed loads. */
async function sessionizeProfile(formData: FormData): Promise<ActionResult> {
  const errorLabel = "Couldn't save Sessionize profile";
  const raw = String(formData.get("speaker") ?? "");
  const fallback = env.SESSIONIZE_SPEAKER_ID || null;
  const current = await getSessionizeSpeakerId(env.DB, env.SESSIONIZE_SPEAKER_ID);

  // Blank drops the saved override, whatever the default is (it may be empty,
  // which turns Sessionize off), and needs no feed check.
  if (!raw.trim()) {
    await setSessionizeSpeakerId(env.DB, null);
    if (fallback !== current) await clearDismissedSessionizeIds(env.DB);
    return { message: "Sessionize profile reset to the default." };
  }

  const id = parseSessionizeSpeakerId(raw);
  if (!id) {
    return {
      errorLabel,
      error: "Couldn't find a Sessionize speaker id in that link",
    };
  }

  // Saving what's already in use must not wipe the removed list.
  if (id === current) return { message: "Sessionize profile unchanged." };

  try {
    await fetchSessionizeEvents(id);
  } catch (error) {
    return {
      errorLabel,
      error: `Sessionize didn't accept "${id}": ${error instanceof Error ? error.message : "unavailable"}`,
    };
  }
  // The default isn't stored, so later changes to the wrangler var still apply.
  await setSessionizeSpeakerId(env.DB, id === fallback ? null : id);
  // Event ids belong to the old profile's feed.
  await clearDismissedSessionizeIds(env.DB);
  return { message: "Sessionize profile saved." };
}

/**
 * Imports Sessionize events as draft talks. The event list is re-fetched here
 * rather than taken from the form, so the browser only ever names which events
 * to import, never their contents.
 */
async function sessionizeImport(formData: FormData): Promise<ActionResult> {
  const eventId = String(formData.get("eventId") ?? "");
  if (!eventId) return { imported: 0, error: "No event specified" };

  const speakerId = await getSessionizeSpeakerId(
    env.DB,
    env.SESSIONIZE_SPEAKER_ID,
  );
  if (!speakerId) {
    return { imported: 0, error: "No Sessionize profile is set" };
  }

  let events;
  try {
    events = await fetchSessionizeEvents(speakerId);
  } catch (error) {
    return {
      imported: 0,
      error: error instanceof Error ? error.message : "Sessionize unavailable",
    };
  }

  const talks = await listAllTalks(env.DB);
  const today = new Date().toISOString().slice(0, 10);
  const { needsSlides } = splitSessionizeEvents(events, talks, today);

  const dismissed = new Set(await getDismissedSessionizeIds(env.DB));
  const toImport =
    eventId === "all"
      ? needsSlides.filter((event) => !dismissed.has(event.id))
      : needsSlides.filter((event) => event.id === eventId);

  for (const event of toImport) {
    const draft = draftTalkFromEvent(event);
    const id = crypto.randomUUID();
    await insertTalk(env.DB, {
      id,
      slug: await uniqueSlug(env.DB, slugify(draft.title) || id),
      ...draft,
    });
  }

  return { imported: toImport.length, error: null };
}

/**
 * Creates drafts from a Noti.st profile or presentation page. Only the deck URL
 * is recorded here; the PDF itself is pulled per talk afterwards to stay well
 * inside the Worker's subrequest budget on a large backlog.
 */
async function notistImport(formData: FormData) {
  const url = String(formData.get("notistUrl") ?? "").trim();
  if (!url) return { error: "Paste a Noti.st URL first" };

  let presentations;
  try {
    presentations = await fetchNotistPresentations(url);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Noti.st unavailable",
    };
  }

  const existing = await listAllTalks(env.DB);
  const importedIds = new Set(
    existing.map((talk) => talk.notistId).filter(Boolean),
  );

  const only = String(formData.get("notistId") ?? "");
  const requested = presentations.filter(
    (p) => !importedIds.has(p.id) && (only === "all" || p.id === only),
  );
  // A talk needs a date, so anything still missing one is reported rather than
  // dropped silently.
  const toImport = requested.filter((p) => p.eventDate !== null);
  const skippedNoDate = requested.length - toImport.length;

  for (const presentation of toImport) {
    const id = crypto.randomUUID();
    await insertTalk(env.DB, {
      id,
      slug: await uniqueSlug(
        env.DB,
        presentation.slug || slugify(presentation.title) || id,
      ),
      title: presentation.title,
      conferenceName: presentation.conferenceName ?? presentation.title,
      conferenceUrl: presentation.conferenceUrl,
      location: presentation.location,
      eventDate: presentation.eventDate!,
      abstract: presentation.abstract,
      videoUrl: null,
      sessionizeEventId: null,
      notistId: presentation.id,
      notistDownloadUrl: presentation.downloadUrl,
    });
  }

  // Back to the same list, so it's still there for the next import.
  const back = new URLSearchParams({
    notist: url,
    imported: String(toImport.length),
  });
  if (skippedNoDate) back.set("skipped", String(skippedNoDate));
  return redirect(`/admin?${back}`);
}

function NotistPanel({
  notist,
}: {
  notist: {
    url: string;
    found: NotistPreviewItem[];
    error: string | null;
    detailFailures: { count: number; first: string | null };
  } | null;
}) {
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  const found = notist && !notist.error ? notist.found : null;
  const detailFailures = notist?.detailFailures ?? { count: 0, first: null };
  const url = notist?.url ?? "";

  // The lookup is a GET navigation towards a ?notist= URL. An import is a POST
  // that redirects to the same place, so the method is what separates them.
  const method = navigation.formMethod?.toUpperCase();
  const lookingUp =
    navigation.state !== "idle" &&
    (method === undefined || method === "GET") &&
    (navigation.location?.search.includes("notist=") ?? false);
  const importingId = navigation.formData?.get("notistId");

  // Only talks with a date can be imported, so don't offer a count that
  // promises more than the import will actually create.
  const importable = found?.filter((p) => !p.importedSlug && p.eventDate) ?? [];
  const undated = found?.filter((p) => !p.importedSlug && !p.eventDate) ?? [];

  return (
    <section className="rounded-lg border border-neutral-800 p-4">
      <h2 className="mb-1 text-sm font-semibold text-neutral-300">
        Import from Noti.st
      </h2>
      <p className="mb-4 text-sm text-neutral-500">
        Paste your Noti.st profile URL to list everything on it, or a single
        presentation URL. Importing brings across the title, abstract,
        conference, date and location, and remembers where the deck lives. The
        list stays put, so you can work through it one at a time.
      </p>

      {/* A GET so the list lives in the URL and survives each import. */}
      <Form method="get" className="flex flex-col gap-2 sm:flex-row">
        <input
          type="url"
          name="notist"
          defaultValue={url}
          placeholder="https://noti.st/yourname"
          className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-100 focus:border-neutral-500"
        />
        <BusyButton
          type="submit"
          busy={lookingUp}
          busyLabel="Looking up…"
          className="shrink-0 rounded border border-neutral-700 px-3 py-2 text-sm hover:border-neutral-500"
        >
          Look up
        </BusyButton>
      </Form>

      {lookingUp && (
        <p className="mt-3 text-sm text-neutral-400">
          Reading your Noti.st profile. A large one takes a moment — each
          presentation's event and deck are read from its own page.
        </p>
      )}

      {notist?.error && (
        <p className="mt-3 text-sm text-red-400">{notist.error}</p>
      )}

      {found && (
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-neutral-400">
              Found {found.length} presentation{found.length === 1 ? "" : "s"},{" "}
              {importable.length} ready to import
              {undated.length > 0 ? `, ${undated.length} with no date` : ""}.{" "}
              <button
                type="button"
                onClick={() => revalidator.revalidate()}
                disabled={revalidator.state !== "idle"}
                className="underline hover:text-neutral-200 disabled:opacity-50"
              >
                {revalidator.state === "idle" ? "Refresh" : "Refreshing…"}
              </button>
            </p>
            {importable.length > 0 && (
              <Form method="post">
                <input type="hidden" name="intent" value="notist-import" />
                <input type="hidden" name="notistUrl" value={url} />
                <input type="hidden" name="notistId" value="all" />
                <BusyButton
                  type="submit"
                  busy={importingId === "all"}
                  busyLabel={`Importing ${importable.length}…`}
                  className="rounded bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-950 hover:bg-neutral-300"
                >
                  Import all ({importable.length})
                </BusyButton>
              </Form>
            )}
          </div>
          <ul className="max-h-80 divide-y divide-neutral-800 overflow-y-auto border-y border-neutral-800">
            {found.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate">{p.title}</p>
                  {/* Imported rows aren't re-fetched from Noti.st, so showing
                      its fields here would read as missing data. */}
                  <p className="text-xs text-neutral-500">
                    {p.importedSlug ? (
                      "already imported"
                    ) : (
                      <>
                        {p.conferenceName ?? "no event"}
                        {p.eventDate ? ` · ${p.eventDate}` : " · no date"}
                        {p.hasDeck ? "" : " · no deck"}
                      </>
                    )}
                  </p>
                </div>
                {p.importedSlug ? (
                  <Link
                    to={`/talks/${p.importedSlug}`}
                    className="shrink-0 text-xs text-neutral-400 underline hover:text-neutral-200"
                  >
                    Preview
                  </Link>
                ) : !p.eventDate ? (
                  <span className="shrink-0 text-xs text-neutral-500">
                    needs a date
                  </span>
                ) : (
                  <Form method="post" className="shrink-0">
                    <input type="hidden" name="intent" value="notist-import" />
                    <input type="hidden" name="notistUrl" value={url} />
                    <input type="hidden" name="notistId" value={p.id} />
                    <BusyButton
                      type="submit"
                      busy={importingId === p.id}
                      busyLabel="Importing…"
                      className="rounded border border-neutral-700 px-2 py-1 text-xs hover:border-neutral-500"
                    >
                      Import
                    </BusyButton>
                  </Form>
                )}
              </li>
            ))}
          </ul>
          {detailFailures.count > 0 && (
            <p className="mt-2 text-xs text-amber-400">
              {detailFailures.count} lookup
              {detailFailures.count === 1 ? "" : "s"} for event or deck details
              failed, so some talks may show “no deck” incorrectly. First error:{" "}
              {detailFailures.first}
            </p>
          )}
          {found.some((p) => !p.eventDate) && (
            <p className="mt-2 text-xs text-neutral-500">
              Presentations with no event date are skipped — a talk needs a date.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function PendingDecks({
  pending,
}: {
  pending: { id: string; title: string; uploadVersion: number }[];
}) {
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  const revalidator = useRevalidator();

  async function renderAll() {
    setRunning(true);
    setFailures([]);
    const failed: string[] = [];

    for (const [index, talk] of pending.entries()) {
      try {
        await importDeckFromUrl(
          { talkId: talk.id, uploadVersion: talk.uploadVersion },
          (progress) =>
            setStatus(
              `${index + 1}/${pending.length} · ${talk.title} · ${progress.step}` +
                (progress.total ? ` ${progress.done}/${progress.total}` : ""),
            ),
        );
      } catch (error) {
        failed.push(
          `${talk.title}: ${error instanceof Error ? error.message : "failed"}`,
        );
      }
    }

    setStatus(null);
    setFailures(failed);
    setRunning(false);
    revalidator.revalidate();
  }

  return (
    <section className="rounded-lg border border-amber-900/60 bg-amber-950/20 p-4">
      <h2 className="mb-1 text-sm font-semibold text-amber-400">
        {pending.length} deck{pending.length === 1 ? "" : "s"} ready to render
      </h2>
      <p className="mb-3 text-sm text-neutral-400">
        Imported talks whose slides haven't been built yet. Rendering happens in
        this browser, so leave the tab open — each deck is fetched, converted to
        images and published as it finishes.
      </p>
      <button
        type="button"
        onClick={renderAll}
        disabled={running}
        className="rounded bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-950 hover:bg-neutral-300 disabled:opacity-50"
      >
        {running ? "Rendering…" : "Render all decks"}
      </button>
      {status && <p className="mt-2 text-sm text-neutral-400">{status}</p>}
      {failures.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-red-400">
          {failures.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AdminDashboard({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const {
    talks,
    sessionize,
    pendingDecks,
    notist,
    lastImport,
    justPublished,
    justDeleted,
  } = loaderData;
  const navigation = useNavigation();
  const publishing = navigation.formData?.get("intent") === "publish-all";
  const publishable = talks.filter((t) => !t.published && t.slideCount > 0);

  // A ?notist= URL means an import is under way, so the menu opens on its own
  // and the list is there when the page comes back after each import.
  const [importOpen, setImportOpen] = useState(notist !== null);

  const messages = (
    <>
      {actionData?.error && (
        <p className="text-sm text-red-400">
          {actionData.errorLabel ?? "Import failed"}: {actionData.error}
        </p>
      )}
      {actionData?.message && !actionData.error && (
        <p className="text-sm text-green-400">{actionData.message}</p>
      )}
      {actionData?.imported !== undefined && !actionData.error && (
        <p className="text-sm text-green-400">
          Imported {actionData.imported} talk
          {actionData.imported === 1 ? "" : "s"} as drafts.
        </p>
      )}
      {justPublished !== null && (
        <p className="text-sm text-green-400">
          Published {justPublished} talk{justPublished === 1 ? "" : "s"}.
        </p>
      )}
      {justDeleted !== null && (
        <p className="text-sm text-green-400">
          Deleted {justDeleted} draft{justDeleted === 1 ? "" : "s"}.
        </p>
      )}
      {lastImport && (
        <p className="text-sm text-green-400">
          Imported {lastImport.imported} talk
          {lastImport.imported === 1 ? "" : "s"} as drafts.
          {lastImport.skippedNoDate ? (
            <span className="text-amber-400">
              {" "}
              Skipped {lastImport.skippedNoDate} with no event date.
            </span>
          ) : null}
        </p>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      {/* Both copies of the messages are live regions, and only one is ever
          announced: the closed dialog isn't rendered, and an open modal
          dialog makes the page behind it inert. */}
      <div role="status" className="space-y-2 empty:hidden">
        {messages}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Talks</h1>
        <div className="flex items-center gap-2">
          {publishable.length > 0 && (
            <Form
              method="post"
              onSubmit={(event) => {
                if (
                  !confirm(
                    `Publish ${publishable.length} draft${publishable.length === 1 ? "" : "s"} with slides? They go live immediately.`,
                  )
                ) {
                  event.preventDefault();
                }
              }}
            >
              <input type="hidden" name="intent" value="publish-all" />
              <BusyButton
                type="submit"
                busy={publishing}
                busyLabel="Publishing…"
                className="rounded border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
              >
                Publish all drafts ({publishable.length})
              </BusyButton>
            </Form>
          )}
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            aria-haspopup="dialog"
            className="rounded border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
          >
            Import <span aria-hidden="true">▾</span>
          </button>
          <Link
            to="/admin/talks/new"
            className="rounded bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-950 hover:bg-neutral-300"
          >
            Add talk
          </Link>
        </div>
      </div>

      <StatsStrip talks={talks} rendering={pendingDecks.length} />

      {pendingDecks.length > 0 && <PendingDecks pending={pendingDecks} />}

      <TalkList talks={talks} notistUrl={notist?.url ?? ""} />

      <ImportMenu open={importOpen} onClose={() => setImportOpen(false)}>
        <div role="status" className="space-y-2 empty:hidden">
          {messages}
        </div>
        <NotistPanel notist={notist} />
        <SessionizePanel sessionize={sessionize} />
      </ImportMenu>
    </div>
  );
}

function StatsStrip({
  talks,
  rendering,
}: {
  talks: Route.ComponentProps["loaderData"]["talks"];
  rendering: number;
}) {
  const live = talks.filter((t) => t.published).length;
  const stats = [
    { label: "Total", value: talks.length },
    { label: "Live", value: live },
    { label: "Drafts", value: talks.length - live },
    { label: "Rendering", value: rendering },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="rounded-lg border border-neutral-800 px-4 py-3"
        >
          <dd className="text-2xl font-semibold">{stat.value}</dd>
          <dt className="text-xs uppercase tracking-widest text-neutral-500">
            {stat.label}
          </dt>
        </div>
      ))}
    </dl>
  );
}

/** A modal drawer for importing, so the talk list stays the page's subject. */
function ImportMenu({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === ref.current) onClose();
      }}
      aria-label="Import talks"
      className="m-auto w-full max-w-2xl rounded-xl border border-neutral-700 bg-neutral-950 p-0 text-neutral-100 backdrop:bg-black/60"
    >
      <div className="max-h-[85vh] space-y-6 overflow-y-auto p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Import</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-neutral-700 px-2 py-1 text-sm hover:border-neutral-500"
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function SessionizePanel({
  sessionize,
}: {
  sessionize: Route.ComponentProps["loaderData"]["sessionize"];
}) {
  const navigation = useNavigation();
  // Only the import forms (no intent) mark a row busy; remove forms also send
  // an eventId.
  const importingEventId = navigation.formData?.get("intent")
    ? null
    : navigation.formData?.get("eventId");
  const [selected, setSelected] = useState<string[]>([]);
  // Drop ids that are no longer listed (removed, imported, profile changed).
  const visible = selected.filter((id) =>
    sessionize.needsSlides.some((event) => event.id === id),
  );
  const allSelected =
    sessionize.needsSlides.length > 0 &&
    visible.length === sessionize.needsSlides.length;

  return (
    <div className="space-y-6">
      {sessionize.needsSlides.length > 0 && (
        <section>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-amber-400">
              Needs slides (Sessionize)
            </h3>
            <Form method="post">
              <input type="hidden" name="eventId" value="all" />
              <BusyButton
                type="submit"
                busy={importingEventId === "all"}
                busyLabel="Importing…"
                className="rounded border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
              >
                Import all ({sessionize.needsSlides.length})
              </BusyButton>
            </Form>
          </div>
          <p className="mb-4 text-sm text-neutral-500">
            These events have already happened per Sessionize, but have no talk
            here yet. Importing creates a draft with the conference, date and
            location filled in — add the title, abstract and slides afterwards.
          </p>
          <Form
            method="post"
            id="sessionize-bulk"
            onSubmit={() => setSelected([])}
            className="mb-2 flex items-center justify-between text-sm"
          >
            <input type="hidden" name="intent" value="sessionize-dismiss" />
            <label className="flex items-center gap-2 text-neutral-400">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? sessionize.needsSlides.map((event) => event.id)
                      : [],
                  )
                }
              />
              Select all
            </label>
            <button
              type="submit"
              disabled={visible.length === 0}
              className="rounded border border-neutral-700 px-3 py-1.5 hover:border-neutral-500 disabled:opacity-50"
            >
              Remove selected ({visible.length})
            </button>
          </Form>
          <ul className="divide-y divide-neutral-800 border-y border-neutral-800">
            {sessionize.needsSlides.map((event) => (
              <li
                key={event.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    form="sessionize-bulk"
                    name="eventId"
                    value={event.id}
                    checked={visible.includes(event.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...visible, event.id]
                          : visible.filter((id) => id !== event.id),
                      )
                    }
                    aria-label={`Select ${event.name}`}
                    className="mt-1.5"
                  />
                  <div>
                    <p className="font-medium">{event.name}</p>
                    <p className="text-sm text-neutral-500">
                      {formatEventDate(event.startDate)}
                      {event.location ? ` · ${event.location}` : ""}
                    </p>
                  </div>
                </label>
                <div className="flex shrink-0 gap-2">
                  <Form method="post">
                    <input type="hidden" name="eventId" value={event.id} />
                    <BusyButton
                      type="submit"
                      busy={importingEventId === event.id}
                      busyLabel="Importing…"
                      className="rounded border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
                    >
                      Import
                    </BusyButton>
                  </Form>
                  <Link
                    to={`/admin/talks/new?${newTalkParams(event)}`}
                    className="rounded border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
                  >
                    Add slides
                  </Link>
                  <Form method="post">
                    <input type="hidden" name="intent" value="sessionize-dismiss" />
                    <input type="hidden" name="eventId" value={event.id} />
                    <button
                      type="submit"
                      aria-label={`Remove ${event.name} from suggestions`}
                      className="rounded border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
                    >
                      Remove
                    </button>
                  </Form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sessionize.upcoming.length > 0 && (
        <section>
          <h3 className="mb-4 text-sm font-semibold text-neutral-400">
            Upcoming on Sessionize
          </h3>
          <ul className="divide-y divide-neutral-800 border-y border-neutral-800">
            {sessionize.upcoming.map((event) => (
              <li key={event.id} className="flex justify-between py-3 text-sm">
                <span>{event.name}</span>
                <span className="text-neutral-500">
                  {formatEventDate(event.startDate)}
                  {event.location ? ` · ${event.location}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sessionize.dismissedCount > 0 && (
        <Form method="post" className="text-sm text-neutral-500">
          <input type="hidden" name="intent" value="sessionize-restore" />
          {sessionize.dismissedCount} removed from suggestions.{" "}
          <button type="submit" className="underline hover:text-neutral-300">
            Restore
          </button>
        </Form>
      )}

      {sessionize.error && (
        <p className="text-sm text-neutral-500">
          Sessionize unavailable: {sessionize.error}
        </p>
      )}

      <Form method="post" className="space-y-2" key={sessionize.speakerId}>
        <input type="hidden" name="intent" value="sessionize-profile" />
        <label
          htmlFor="sessionize-speaker"
          className="block text-sm font-semibold text-neutral-400"
        >
          Sessionize profile
        </label>
        <div className="flex gap-2">
          <input
            id="sessionize-speaker"
            name="speaker"
            defaultValue={sessionize.speakerId}
            placeholder="Speaker id or sessionize.com link"
            className="min-w-0 flex-1 rounded border border-neutral-700 bg-transparent px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
          >
            Save
          </button>
        </div>
        <p className="text-sm text-neutral-500">
          Changing the profile clears removed suggestions. Leave blank to use
          the default.
        </p>
      </Form>
    </div>
  );
}

type Tab = "all" | "drafts" | "published" | "noslides";

function TalkList({
  talks,
  notistUrl,
}: {
  talks: Route.ComponentProps["loaderData"]["talks"];
  notistUrl: string;
}) {
  const navigation = useNavigation();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");

  const intent = navigation.formData?.get("intent");
  const deleting = intent === "delete-drafts";
  const publishingSelected = intent === "publish-selected";

  const tabs: { id: Tab; label: string; test: (t: (typeof talks)[number]) => boolean }[] = [
    { id: "all", label: "All", test: () => true },
    { id: "drafts", label: "Drafts", test: (t) => !t.published },
    { id: "published", label: "Published", test: (t) => t.published },
    { id: "noslides", label: "No slides", test: (t) => t.slideCount === 0 },
  ];
  const active = tabs.find((t) => t.id === tab) ?? tabs[0];
  const needle = query.trim().toLowerCase();
  const rows = talks.filter(
    (talk) =>
      active.test(talk) &&
      (needle === "" ||
        talk.title.toLowerCase().includes(needle) ||
        talk.conferenceName.toLowerCase().includes(needle)),
  );

  // Only drafts can be bulk-handled, and only the ones in view: a selection
  // that was made under another filter never rides along unseen. Selections
  // for talks that are gone or since published drop out here too.
  const drafts = rows.filter((talk) => !talk.published);
  const chosen = drafts.filter((talk) => selected.has(talk.id));
  const chosenWithSlides = chosen.filter((talk) => talk.slideCount > 0);
  const allChosen = drafts.length > 0 && chosen.length === drafts.length;
  const allDrafts = talks.filter((talk) => !talk.published);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function confirmDelete(count: number) {
    return (event: React.FormEvent) => {
      if (
        !confirm(
          `Delete ${count} draft${count === 1 ? "" : "s"} and their slides? Published talks aren't affected. This can't be undone.`,
        )
      ) {
        event.preventDefault();
      } else {
        setSelected(new Set());
      }
    };
  }

  function confirmPublish(count: number) {
    return (event: React.FormEvent) => {
      if (
        !confirm(
          `Publish ${count} draft${count === 1 ? "" : "s"}? They go live immediately.`,
        )
      ) {
        event.preventDefault();
      } else {
        setSelected(new Set());
      }
    };
  }

  if (talks.length === 0) {
    return <p className="text-neutral-500">No talks yet.</p>;
  }

  const hidden = chosen.map((talk) => (
    <input key={talk.id} type="hidden" name="talkId" value={talk.id} />
  ));

  return (
    <section>
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Toggle buttons rather than ARIA tabs: they filter one list in
            place, with no tab panels and no arrow-key navigation, so tab
            semantics would promise behaviour that isn't there. Same pattern as
            the year filter on the home page. */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-full border px-3 py-1 text-sm ${
                tab === t.id
                  ? "border-neutral-100 bg-neutral-100 text-neutral-950"
                  : "border-neutral-700 text-neutral-400 hover:border-neutral-500"
              }`}
            >
              {t.label} {talks.filter(t.test).length}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search talks…"
          aria-label="Search talks"
          className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-sm focus:border-neutral-500 sm:max-w-xs"
        />
      </div>

      {allDrafts.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2 text-neutral-400">
            <input
              type="checkbox"
              checked={allChosen}
              disabled={drafts.length === 0}
              onChange={() =>
                setSelected(
                  allChosen ? new Set() : new Set(drafts.map((t) => t.id)),
                )
              }
            />
            Select all drafts shown ({drafts.length})
          </label>
          <Form method="post" onSubmit={confirmDelete(allDrafts.length)}>
            <input type="hidden" name="intent" value="delete-drafts" />
            <input type="hidden" name="notistUrl" value={notistUrl} />
            <input type="hidden" name="talkId" value="all" />
            <BusyButton
              type="submit"
              busy={deleting && navigation.formData?.get("talkId") === "all"}
              busyLabel="Deleting…"
              className="text-red-400 underline hover:text-red-300"
            >
              Delete all drafts ({allDrafts.length})
            </BusyButton>
          </Form>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="border-y border-neutral-800 py-10 text-center text-neutral-500">
          No talks match.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-800 border-y border-neutral-800">
          {rows.map((talk) => (
            <li key={talk.id} className="flex items-center gap-3 py-3">
              {/* Published talks are removed one at a time from their edit
                  page, so they get no checkbox, only the space for one. */}
              <input
                type="checkbox"
                aria-label={`Select ${talk.title}`}
                disabled={talk.published}
                checked={!talk.published && selected.has(talk.id)}
                onChange={() => toggle(talk.id)}
                className={talk.published ? "invisible" : ""}
              />
              <div className="aspect-video w-24 shrink-0 overflow-hidden rounded border border-neutral-800 bg-neutral-900">
                {talk.coverUrl && (
                  <img
                    src={talk.coverUrl}
                    alt=""
                    loading="lazy"
                    className="size-full object-contain"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{talk.title}</p>
                <p className="truncate text-sm text-neutral-500">
                  {talk.conferenceName} · {formatEventDate(talk.eventDate)} ·{" "}
                  {talk.slideCount} slides
                </p>
              </div>
              <StatusBadge published={talk.published} slides={talk.slideCount} />
              <div className="flex shrink-0 items-center gap-3 text-sm">
                <Link
                  to={`/talks/${talk.slug}`}
                  className="text-neutral-400 underline hover:text-neutral-200"
                >
                  {talk.published ? "View" : "Preview"}
                  {/* Every row has the same two links; the title tells them
                      apart in a screen reader's links list. */}
                  <span className="sr-only">: {talk.title}</span>
                </Link>
                <Link
                  to={`/admin/talks/${talk.id}/edit`}
                  className="text-neutral-400 underline hover:text-neutral-200"
                >
                  Edit<span className="sr-only">: {talk.title}</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {chosen.length > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="sticky bottom-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-600 bg-neutral-900 px-4 py-2 shadow-lg"
        >
          <span className="text-sm">{chosen.length} selected</span>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-neutral-400 underline hover:text-neutral-200"
            >
              Clear
            </button>
            {chosenWithSlides.length > 0 && (
              <Form method="post" onSubmit={confirmPublish(chosenWithSlides.length)}>
                <input type="hidden" name="intent" value="publish-selected" />
                {chosenWithSlides.map((talk) => (
                  <input key={talk.id} type="hidden" name="talkId" value={talk.id} />
                ))}
                <BusyButton
                  type="submit"
                  busy={publishingSelected}
                  busyLabel="Publishing…"
                  className="rounded bg-neutral-100 px-3 py-1.5 font-medium text-neutral-950 hover:bg-neutral-300"
                >
                  Publish ({chosenWithSlides.length})
                </BusyButton>
              </Form>
            )}
            <Form method="post" onSubmit={confirmDelete(chosen.length)}>
              <input type="hidden" name="intent" value="delete-drafts" />
              <input type="hidden" name="notistUrl" value={notistUrl} />
              {hidden}
              <BusyButton
                type="submit"
                busy={deleting && navigation.formData?.get("talkId") !== "all"}
                busyLabel="Deleting…"
                className="rounded border border-red-900 px-3 py-1.5 text-red-400 hover:border-red-700"
              >
                Delete ({chosen.length})
              </BusyButton>
            </Form>
          </div>
        </div>
      )}
    </section>
  );
}

function StatusBadge({
  published,
  slides,
}: {
  published: boolean;
  slides: number;
}) {
  const [label, tone] = published
    ? ["Live", "border-green-400/40 text-green-400"]
    : slides > 0
      ? ["Draft", "border-amber-400/40 text-amber-400"]
      : ["Needs slides", "border-amber-400/40 text-amber-400"];
  return (
    <span
      // Visually hidden on narrow screens for space, but still read out:
      // status is the one thing the row doesn't otherwise say.
      className={`sr-only shrink-0 rounded-full border px-2 py-0.5 text-xs sm:not-sr-only sm:inline ${tone}`}
    >
      {label}
    </span>
  );
}

function newTalkParams(event: SessionizeEvent): string {
  const params = new URLSearchParams({
    conferenceName: event.name,
    eventDate: event.startDate,
    sessionizeEventId: event.id,
  });
  if (event.location) params.set("location", event.location);
  if (event.website) params.set("conferenceUrl", event.website);
  return params.toString();
}
