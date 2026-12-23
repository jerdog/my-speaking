import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("talks/:slug", "routes/talk.tsx"),
  route("slides/*", "routes/slides.ts"),

  route("admin", "routes/admin.tsx", [
    index("routes/admin.index.tsx"),
    route("profile", "routes/admin.profile.tsx"),
    route("talks/new", "routes/admin.talks.new.tsx"),
    route("talks/:id/edit", "routes/admin.talks.edit.tsx"),
  ]),

  route("api/profile/photo/:version", "routes/api.profile-photo.ts"),
  route("api/talks", "routes/api.talks.ts"),
  route("api/talks/:id", "routes/api.talk.ts"),
  route("api/talks/:id/v/:version/source", "routes/api.talk-source.ts"),
  route(
    "api/talks/:id/v/:version/import-source",
    "routes/api.talk-import-source.ts",
  ),
  route("api/talks/:id/v/:version/slides/:n", "routes/api.talk-slide.ts"),

  // Old Noti.st URLs: /<id>/<slug> on a custom domain, /<user>/<id>/<slug> on
  // noti.st itself. Static routes above outrank these.
  route(":id/:slug", "routes/notist-redirect.ts", { id: "notist-redirect" }),
  route(":user/:id/:slug", "routes/notist-redirect.ts", {
    id: "notist-redirect-user",
  }),
] satisfies RouteConfig;
