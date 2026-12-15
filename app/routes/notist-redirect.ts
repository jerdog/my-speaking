import { env } from "cloudflare:workers";
import { redirect } from "react-router";

import type { Route } from "./+types/notist-redirect";
import { getTalkByNotistId } from "~/lib/db";

/**
 * Keeps links that were shared while the portfolio lived on Noti.st working.
 * Matches on the Noti.st id rather than the slug, because a slug can pick up a
 * numeric suffix here when two talks share a title. Drafts and unknown ids are
 * a plain 404, same as everywhere else.
 */
export async function loader({ params }: Route.LoaderArgs) {
  const talk = await getTalkByNotistId(env.DB, params.id);
  if (!talk?.published) {
    throw new Response("Not Found", { status: 404 });
  }
  return redirect(`/talks/${talk.slug}`, 301);
}
