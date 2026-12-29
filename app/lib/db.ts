export interface Talk {
  id: string;
  slug: string;
  title: string;
  conferenceName: string;
  conferenceUrl: string | null;
  location: string | null;
  eventDate: string;
  abstract: string | null;
  videoUrl: string | null;
  slideCount: number;
  slidesVersion: number;
  sessionizeEventId: string | null;
  notistId: string | null;
  notistDownloadUrl: string | null;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

interface TalkRow {
  id: string;
  slug: string;
  title: string;
  conference_name: string;
  conference_url: string | null;
  location: string | null;
  event_date: string;
  abstract: string | null;
  video_url: string | null;
  slide_count: number;
  slides_version: number;
  sessionize_event_id: string | null;
  notist_id: string | null;
  notist_download_url: string | null;
  published: number;
  created_at: string;
  updated_at: string;
}

function fromRow(row: TalkRow): Talk {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    conferenceName: row.conference_name,
    conferenceUrl: row.conference_url,
    location: row.location,
    eventDate: row.event_date,
    abstract: row.abstract,
    videoUrl: row.video_url,
    slideCount: row.slide_count,
    slidesVersion: row.slides_version,
    sessionizeEventId: row.sessionize_event_id,
    notistId: row.notist_id,
    notistDownloadUrl: row.notist_download_url,
    published: row.published === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listPublishedTalks(db: D1Database): Promise<Talk[]> {
  const { results } = await db
    .prepare(
      "SELECT * FROM talks WHERE published = 1 ORDER BY event_date DESC",
    )
    .all<TalkRow>();
  return results.map(fromRow);
}

export async function listAllTalks(db: D1Database): Promise<Talk[]> {
  const { results } = await db
    .prepare("SELECT * FROM talks ORDER BY event_date DESC")
    .all<TalkRow>();
  return results.map(fromRow);
}

export async function getTalkBySlug(
  db: D1Database,
  slug: string,
): Promise<Talk | null> {
  const row = await db
    .prepare("SELECT * FROM talks WHERE slug = ?1")
    .bind(slug)
    .first<TalkRow>();
  return row ? fromRow(row) : null;
}

export async function getTalkById(
  db: D1Database,
  id: string,
): Promise<Talk | null> {
  const row = await db
    .prepare("SELECT * FROM talks WHERE id = ?1")
    .bind(id)
    .first<TalkRow>();
  return row ? fromRow(row) : null;
}

export interface NewTalkInput {
  id: string;
  slug: string;
  title: string;
  conferenceName: string;
  conferenceUrl: string | null;
  location: string | null;
  eventDate: string;
  abstract: string | null;
  videoUrl: string | null;
  sessionizeEventId: string | null;
  notistId?: string | null;
  notistDownloadUrl?: string | null;
}

export async function insertTalk(
  db: D1Database,
  input: NewTalkInput,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO talks
        (id, slug, title, conference_name, conference_url, location, event_date, abstract, video_url, sessionize_event_id, notist_id, notist_download_url)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`,
    )
    .bind(
      input.id,
      input.slug,
      input.title,
      input.conferenceName,
      input.conferenceUrl,
      input.location,
      input.eventDate,
      input.abstract,
      input.videoUrl,
      input.sessionizeEventId,
      input.notistId ?? null,
      input.notistDownloadUrl ?? null,
    )
    .run();
}

export type UpdateTalkInput = Partial<NewTalkInput>;

export async function updateTalk(
  db: D1Database,
  id: string,
  input: UpdateTalkInput,
): Promise<void> {
  const columns: Record<keyof NewTalkInput, string> = {
    id: "id",
    slug: "slug",
    title: "title",
    conferenceName: "conference_name",
    conferenceUrl: "conference_url",
    location: "location",
    eventDate: "event_date",
    abstract: "abstract",
    videoUrl: "video_url",
    sessionizeEventId: "sessionize_event_id",
    notistId: "notist_id",
    notistDownloadUrl: "notist_download_url",
  };

  const entries = Object.entries(input).filter(
    ([, value]) => value !== undefined,
  ) as [keyof NewTalkInput, string | null][];
  if (entries.length === 0) return;

  const setClauses = entries.map(
    ([key], i) => `${columns[key]} = ?${i + 2}`,
  );
  const values = entries.map(([, value]) => value);

  await db
    .prepare(
      `UPDATE talks SET ${setClauses.join(", ")}, updated_at = datetime('now') WHERE id = ?1`,
    )
    .bind(id, ...values)
    .run();
}

/**
 * Points a talk at a newly uploaded deck. Deliberately leaves `published`
 * alone: a new talk stays a draft so it can be previewed first, and replacing
 * the deck on a live talk doesn't take it offline.
 */
export async function commitTalkSlides(
  db: D1Database,
  id: string,
  slideCount: number,
  slidesVersion: number,
): Promise<void> {
  await db
    .prepare(
      `UPDATE talks
       SET slide_count = ?2, slides_version = ?3, updated_at = datetime('now')
       WHERE id = ?1`,
    )
    .bind(id, slideCount, slidesVersion)
    .run();
}

export async function setTalkPublished(
  db: D1Database,
  id: string,
  published: boolean,
): Promise<void> {
  await db
    .prepare(
      "UPDATE talks SET published = ?2, updated_at = datetime('now') WHERE id = ?1",
    )
    .bind(id, published ? 1 : 0)
    .run();
}

/**
 * Publishes drafts that have a deck, in one statement: every such draft, or
 * only those among `ids`. Talks without slides are left alone, matching the
 * single-talk rule that a talk with no deck can't go live, and live talks are
 * untouched, so a stale selection can't do harm. Returns how many were
 * published.
 */
export async function publishDraftsWithSlides(
  db: D1Database,
  ids?: string[],
): Promise<number> {
  if (ids && ids.length === 0) return 0;

  const statement = db.prepare(
    `UPDATE talks
     SET published = 1, updated_at = datetime('now')
     WHERE published = 0 AND slide_count > 0`,
  );
  if (!ids) return (await statement.run()).meta.changes;

  const one = db.prepare(
    `UPDATE talks
     SET published = 1, updated_at = datetime('now')
     WHERE id = ?1 AND published = 0 AND slide_count > 0`,
  );
  const results = await db.batch(ids.map((id) => one.bind(id)));
  return results.reduce((sum, result) => sum + result.meta.changes, 0);
}

export async function getTalkByNotistId(
  db: D1Database,
  notistId: string,
): Promise<Talk | null> {
  const row = await db
    .prepare("SELECT * FROM talks WHERE notist_id = ?1")
    .bind(notistId)
    .first<TalkRow>();
  return row ? fromRow(row) : null;
}

export async function deleteTalk(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM talks WHERE id = ?1").bind(id).run();
}

/**
 * Ids of the drafts among `ids` (or of every draft when `ids` is "all").
 * Bulk deletion goes through this so a stale form can never remove a talk
 * that has since been published.
 */
export async function listDraftIds(
  db: D1Database,
  ids: string[] | "all",
): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT id FROM talks WHERE published = 0")
    .all<{ id: string }>();
  const drafts = results.map((row) => row.id);
  if (ids === "all") return drafts;
  const wanted = new Set(ids);
  return drafts.filter((id) => wanted.has(id));
}

/**
 * Deletes several drafts in one batch. Re-checks `published = 0` per row for
 * the same reason as `listDraftIds`. Returns how many rows were removed.
 */
export async function deleteDrafts(
  db: D1Database,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const statement = db.prepare(
    "DELETE FROM talks WHERE id = ?1 AND published = 0",
  );
  const results = await db.batch(ids.map((id) => statement.bind(id)));
  return results.reduce((sum, result) => sum + result.meta.changes, 0);
}

/** Finds a free slug, appending -2, -3, … when the base is already taken. */
export async function uniqueSlug(
  db: D1Database,
  base: string,
  ignoreTalkId?: string,
): Promise<string> {
  let candidate = base;
  for (let n = 2; ; n++) {
    const existing = await getTalkBySlug(db, candidate);
    if (!existing || existing.id === ignoreTalkId) return candidate;
    candidate = `${base}-${n}`;
  }
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export interface ProfileLink {
  label: string;
  url: string;
  /**
   * An icon id from `~/lib/icons`, or "none" for a text link. Absent means
   * auto-detect from the URL, which is also how links saved before icons
   * existed behave, so the JSON column needed no migration.
   */
  icon?: string;
}

export interface Profile {
  name: string;
  tagline: string;
  bio: string;
  location: string;
  links: ProfileLink[];
  /** 0 until a photo is uploaded; the page then uses its bundled fallback. */
  photoVersion: number;
}

interface ProfileRow {
  name: string;
  tagline: string;
  bio: string;
  location: string;
  links: string;
  photo_version: number;
}

export async function getProfile(db: D1Database): Promise<Profile> {
  const row = await db
    .prepare("SELECT * FROM profile WHERE id = 1")
    .first<ProfileRow>();
  if (!row) throw new Error("Profile row missing; has migration 0003 run?");

  let links: ProfileLink[] = [];
  try {
    const parsed: unknown = JSON.parse(row.links);
    if (Array.isArray(parsed)) links = parsed as ProfileLink[];
  } catch {
    // Written only by updateProfile, so this is a hand-edited row; show none.
  }

  return {
    name: row.name,
    tagline: row.tagline,
    bio: row.bio,
    location: row.location,
    links,
    photoVersion: row.photo_version,
  };
}

/** Saves the profile. Pass `photoVersion` only when a new photo was uploaded. */
export async function updateProfile(
  db: D1Database,
  input: Omit<Profile, "photoVersion"> & { photoVersion?: number },
): Promise<void> {
  await db
    .prepare(
      `UPDATE profile
       SET name = ?1, tagline = ?2, bio = ?3, location = ?4, links = ?5,
           photo_version = COALESCE(?6, photo_version),
           updated_at = datetime('now')
       WHERE id = 1`,
    )
    .bind(
      input.name,
      input.tagline,
      input.bio,
      input.location,
      JSON.stringify(input.links),
      input.photoVersion ?? null,
    )
    .run();
}

export async function getSetting(
  db: D1Database,
  key: string,
): Promise<string | null> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .bind(key)
    .first<{ value: string }>();
  return row?.value ?? null;
}

export async function setSetting(
  db: D1Database,
  key: string,
  value: string | null,
): Promise<void> {
  if (value === null) {
    await db.prepare("DELETE FROM settings WHERE key = ?").bind(key).run();
    return;
  }
  await db
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .bind(key, value)
    .run();
}

const SESSIONIZE_SPEAKER_KEY = "sessionize_speaker_id";

/** The saved Sessionize speaker id, else the one from wrangler vars. */
export async function getSessionizeSpeakerId(
  db: D1Database,
  fallback: string | undefined,
): Promise<string | null> {
  return (await getSetting(db, SESSIONIZE_SPEAKER_KEY)) || fallback || null;
}

export function setSessionizeSpeakerId(db: D1Database, id: string | null) {
  return setSetting(db, SESSIONIZE_SPEAKER_KEY, id);
}

export async function getDismissedSessionizeIds(
  db: D1Database,
): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT event_id FROM sessionize_dismissed")
    .all<{ event_id: string }>();
  return results.map((row) => row.event_id);
}

/** One row per event with INSERT OR IGNORE, so overlapping removals can't lose each other. */
export async function dismissSessionizeIds(db: D1Database, ids: string[]) {
  if (!ids.length) return;
  await db.batch(
    ids.map((id) =>
      db
        .prepare("INSERT OR IGNORE INTO sessionize_dismissed (event_id) VALUES (?)")
        .bind(id),
    ),
  );
}

export async function clearDismissedSessionizeIds(db: D1Database) {
  await db.prepare("DELETE FROM sessionize_dismissed").run();
}
