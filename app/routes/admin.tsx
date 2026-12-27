import { Link, Outlet } from "react-router";

import type { Route } from "./+types/admin";
import { HomeLink } from "~/components/HomeLink";
import { ThemeToggle } from "~/components/ThemeToggle";
import { requireAdmin } from "~/lib/access.server";

export async function loader({ request }: Route.LoaderArgs) {
  const { email } = await requireAdmin(request);
  return { email };
}

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <header className="mb-10 flex items-baseline justify-between border-b border-neutral-800 pb-4">
        <nav className="flex items-baseline gap-5">
          <Link to="/admin" className="text-lg font-semibold">
            Admin
          </Link>
          <Link
            to="/admin/profile"
            className="text-sm text-neutral-400 hover:text-neutral-200"
          >
            Profile
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-neutral-500 sm:inline">
            {loaderData.email}
          </span>
          <HomeLink />
          <ThemeToggle />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
    </div>
  );
}
