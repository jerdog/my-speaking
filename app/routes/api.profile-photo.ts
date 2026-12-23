import { env } from "cloudflare:workers";

import type { Route } from "./+types/api.profile-photo";
import { requireAdmin } from "~/lib/access.server";
import { getProfile } from "~/lib/db";
import { profilePhotoKey } from "~/lib/r2";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/**
 * Stores an uploaded photo under a new version. Nothing points at it yet: the
 * profile save is what switches the page over, after checking the object landed.
 */
export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);

  if (request.method !== "PUT") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const profile = await getProfile(env.DB);
  const version = Number(params.version);
  if (!Number.isInteger(version) || version <= profile.photoVersion) {
    return Response.json({ error: "Invalid upload version" }, { status: 400 });
  }

  // Read it whole so the size limit is enforced on the bytes actually sent,
  // not on a Content-Length header the client controls.
  const body = await request.arrayBuffer();
  if (body.byteLength === 0) {
    return Response.json({ error: "Missing image body" }, { status: 400 });
  }
  if (body.byteLength > MAX_PHOTO_BYTES) {
    return Response.json({ error: "Photo is over 5 MB" }, { status: 413 });
  }

  await env.SLIDES_BUCKET.put(profilePhotoKey(version), body, {
    httpMetadata: {
      contentType: "image/webp",
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  return Response.json({ ok: true });
}
