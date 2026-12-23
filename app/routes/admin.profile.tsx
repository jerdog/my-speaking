import { useState } from "react";
import { useActionData, useNavigation, useSubmit } from "react-router";
import { env } from "cloudflare:workers";

import type { Route } from "./+types/admin.profile";
import { BusyButton } from "~/components/Busy";
import { requireAdmin } from "~/lib/access.server";
import { getProfile, updateProfile, type ProfileLink } from "~/lib/db";
import {
  ICON_NONE,
  LINK_ICON_IDS,
  LinkIcon,
  isLinkIconChoice,
  linkIconName,
  resolveLinkIcon,
} from "~/lib/icons";
import {
  squareWebp,
  uploadProfilePhoto,
} from "~/lib/profile-photo.client";
import {
  deleteOtherProfilePhotos,
  profilePhotoKey,
  profilePhotoUrl,
} from "~/lib/r2";

const MAX_LINKS = 10;
const MAX_SHORT = 120;
const MAX_LABEL = 40;
const MAX_BIO = 2000;

export function meta() {
  return [{ title: "Profile — Admin" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const profile = await getProfile(env.DB);
  return {
    profile,
    photoUrl:
      profile.photoVersion > 0
        ? profilePhotoUrl(env.SLIDES_CDN_URL, profile.photoVersion)
        : "/jeremy.png",
  };
}

interface ActionResult {
  saved?: boolean;
  error?: string;
}

function isWebUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export async function action({
  request,
}: Route.ActionArgs): Promise<ActionResult> {
  await requireAdmin(request);
  const form = await request.formData();

  const text = (name: string) => String(form.get(name) ?? "").trim();
  const name = text("name");
  const tagline = text("tagline");
  const location = text("location");
  const bio = text("bio");

  if (!name) return { error: "Name is required." };
  if ([name, tagline, location].some((v) => v.length > MAX_SHORT)) {
    return { error: `Name, tagline and location are limited to ${MAX_SHORT} characters.` };
  }
  if (bio.length > MAX_BIO) {
    return { error: `The bio is limited to ${MAX_BIO} characters.` };
  }

  // Rows with both fields blank are just unused form rows; a half-filled row
  // is a mistake worth reporting rather than silently dropping.
  const labels = form.getAll("linkLabel").map((v) => String(v).trim());
  const urls = form.getAll("linkUrl").map((v) => String(v).trim());
  const icons = form.getAll("linkIcon").map((v) => String(v));
  const links: ProfileLink[] = [];
  for (const [i, label] of labels.entries()) {
    const url = urls[i] ?? "";
    if (!label && !url) continue;
    if (!label || !url) return { error: "Each link needs both a label and a URL." };
    if (label.length > MAX_LABEL) {
      return { error: `Link labels are limited to ${MAX_LABEL} characters.` };
    }
    if (!isWebUrl(url)) {
      return { error: `"${url}" isn't an http(s) URL.` };
    }
    const icon = icons[i] ?? "";
    if (!isLinkIconChoice(icon)) return { error: `Unknown icon "${icon}".` };
    // Auto is stored as no key at all, matching links saved before icons.
    links.push(icon ? { label, url, icon } : { label, url });
  }
  if (links.length > MAX_LINKS) {
    return { error: `At most ${MAX_LINKS} links.` };
  }

  const current = await getProfile(env.DB);

  // A new photo is only adopted once its object is known to be in R2 and newer
  // than the live one, so the page can never point at a missing image.
  let photoVersion: number | undefined;
  const requested = form.get("photoVersion");
  if (requested !== null && requested !== "") {
    const version = Number(requested);
    if (
      !Number.isInteger(version) ||
      version <= current.photoVersion ||
      (await env.SLIDES_BUCKET.head(profilePhotoKey(version))) === null
    ) {
      return { error: "The photo upload didn't complete. Try again." };
    }
    photoVersion = version;
  }

  await updateProfile(env.DB, { name, tagline, bio, location, links, photoVersion });
  if (photoVersion !== undefined) {
    await deleteOtherProfilePhotos(env.SLIDES_BUCKET, photoVersion);
  }
  return { saved: true };
}

const inputClass =
  "w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 focus:border-neutral-500";

export default function AdminProfile({ loaderData }: Route.ComponentProps) {
  const { profile, photoUrl } = loaderData;
  const result = useActionData<ActionResult>();
  const navigation = useNavigation();
  const submit = useSubmit();

  const [links, setLinks] = useState<(ProfileLink & { key: number })[]>(
    profile.links.map((link, key) => ({ ...link, key })),
  );
  const [nextKey, setNextKey] = useState(profile.links.length);
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saving = working || navigation.state === "submitting";

  function updateLink(key: number, patch: Partial<ProfileLink>) {
    setLinks((current) =>
      current.map((link) => (link.key === key ? { ...link, ...patch } : link)),
    );
  }

  function move(index: number, by: -1 | 1) {
    setLinks((current) => {
      const next = [...current];
      const target = index + by;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function choosePhoto(file: File | undefined) {
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhoto(file ? { file, preview: URL.createObjectURL(file) } : null);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const data = new FormData(event.currentTarget);

    if (photo) {
      setWorking(true);
      try {
        const version = profile.photoVersion + 1;
        await uploadProfilePhoto(await squareWebp(photo.file), version);
        data.set("photoVersion", String(version));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Photo upload failed");
        setWorking(false);
        return;
      }
      setWorking(false);
      setPhoto(null);
    }

    submit(data, { method: "post" });
  }

  return (
    <form onSubmit={onSubmit} className="max-w-2xl space-y-8">
      <h1 className="text-2xl font-semibold">Profile</h1>

      <section className="flex items-center gap-4">
        <img
          src={photo?.preview ?? photoUrl}
          alt="Profile photo"
          className="size-24 rounded-full border border-neutral-800 object-cover"
        />
        <div className="space-y-1 text-sm">
          <label className="block text-neutral-300">
            Photo
            <input
              type="file"
              accept="image/*"
              onChange={(event) => choosePhoto(event.target.files?.[0])}
              className="mt-1 block text-neutral-400"
            />
          </label>
          <p className="text-neutral-500">
            Cropped to a square and resized on upload. Max 5 MB.
          </p>
        </div>
      </section>

      <label className="block space-y-1">
        <span className="text-sm text-neutral-300">Name</span>
        <input name="name" required maxLength={MAX_SHORT} defaultValue={profile.name} className={inputClass} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm text-neutral-300">Tagline</span>
        <input name="tagline" maxLength={MAX_SHORT} defaultValue={profile.tagline} className={inputClass} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm text-neutral-300">Location</span>
        <input name="location" maxLength={MAX_SHORT} defaultValue={profile.location} className={inputClass} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm text-neutral-300">Bio</span>
        <textarea name="bio" rows={8} maxLength={MAX_BIO} defaultValue={profile.bio} className={inputClass} />
        <span className="text-xs text-neutral-500">Plain text. Blank lines make paragraphs.</span>
      </label>

      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm text-neutral-300">Links</legend>
        {links.map((link, index) => (
          <div key={link.key} className="flex flex-col gap-2 sm:flex-row">
            <input
              name="linkLabel"
              aria-label="Link label"
              placeholder="Label"
              maxLength={MAX_LABEL}
              value={link.label}
              onChange={(event) => updateLink(link.key, { label: event.target.value })}
              className={`${inputClass} sm:w-40`}
            />
            <input
              name="linkUrl"
              aria-label="Link URL"
              placeholder="https://"
              value={link.url}
              onChange={(event) => updateLink(link.key, { url: event.target.value })}
              className={inputClass}
            />
            <div className="flex shrink-0 items-center gap-2">
              <select
                name="linkIcon"
                aria-label="Link icon"
                value={link.icon ?? ""}
                onChange={(event) => updateLink(link.key, { icon: event.target.value })}
                className={`${inputClass} sm:w-36`}
              >
                <option value="">Auto</option>
                <option value={ICON_NONE}>None (text)</option>
                {LINK_ICON_IDS.map((id) => (
                  <option key={id} value={id}>
                    {linkIconName(id)}
                  </option>
                ))}
              </select>
              <LinkIconPreview link={link} />
            </div>
            <div className="flex shrink-0 gap-1 text-sm">
              {/* Each row repeats these, so the names say which link. */}
              <button type="button" aria-label={`Move ${link.label || "link"} up`} disabled={index === 0} onClick={() => move(index, -1)} className="rounded border border-neutral-700 px-2 disabled:opacity-30">↑</button>
              <button type="button" aria-label={`Move ${link.label || "link"} down`} disabled={index === links.length - 1} onClick={() => move(index, 1)} className="rounded border border-neutral-700 px-2 disabled:opacity-30">↓</button>
              <button type="button" aria-label={`Remove ${link.label || "link"}`} onClick={() => setLinks((c) => c.filter((l) => l.key !== link.key))} className="rounded border border-red-900 px-2 text-red-400">✕</button>
            </div>
          </div>
        ))}
        {links.length < MAX_LINKS && (
          <button
            type="button"
            onClick={() => {
              setLinks((c) => [...c, { key: nextKey, label: "", url: "" }]);
              setNextKey(nextKey + 1);
            }}
            className="text-sm text-neutral-400 underline hover:text-neutral-200"
          >
            Add link
          </button>
        )}
      </fieldset>

      {/* Always rendered, so screen readers are already watching the region
          when "Saved." or an error lands in it. */}
      <div role="status" className="empty:hidden">
        {(error ?? result?.error) && (
          <p className="text-sm text-red-400">{error ?? result?.error}</p>
        )}
        {result?.saved && !error && <p className="text-sm text-green-400">Saved.</p>}
      </div>

      <BusyButton
        type="submit"
        busy={saving}
        busyLabel={working ? "Uploading photo…" : "Saving…"}
        className="rounded bg-neutral-100 px-4 py-2 font-medium text-neutral-950 hover:bg-neutral-300"
      >
        Save profile
      </BusyButton>
    </form>
  );
}

/** Shows what the home page will render for this link as it's edited. */
function LinkIconPreview({ link }: { link: ProfileLink }) {
  const id = resolveLinkIcon(link);
  return (
    <span
      className="flex h-6 w-6 shrink-0 items-center justify-center text-neutral-300"
      title={id ? linkIconName(id) : "Text link"}
    >
      {id ? <LinkIcon id={id} className="h-5 w-5" /> : <span className="text-xs">Aa</span>}
    </span>
  );
}
