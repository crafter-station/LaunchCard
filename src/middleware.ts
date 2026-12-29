import { defineMiddleware } from "astro:middleware";
import { isPublicPath } from "@/lib/auth/routes";

export const onRequest = defineMiddleware(async (context, next) => {
  if (isPublicPath(context.url.pathname)) return next();

  // Loaded on demand so public endpoints skip the auth stack on cold starts.
  const { getMember } = await import("@/lib/auth");
  const member = await getMember(context.request.headers);

  if (!member) {
    return context.request.method === "GET"
      ? context.redirect("/login")
      : new Response(null, { status: 401 });
  }

  context.locals.member = member;
  const response = await next();
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Frame-Options", "DENY");
  return response;
});
