import { defineMiddleware } from "astro:middleware";
import { guardPanel, isClerkEnabled } from "@/lib/auth/guard";
import { isPublicPath } from "@/lib/auth/routes";

// The auth stack is loaded on demand so public endpoints skip it on cold starts.
export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  if (isClerkEnabled) {
    // Clerk may redirect or set cookies, so cards and links never go through it.
    if (isPublicPath(pathname) && pathname !== "/login") return next();
    const { clerkGuard } = await import("@/lib/auth/clerk");
    return (await clerkGuard(context, next)) ?? next();
  }

  if (isPublicPath(pathname)) return next();
  const { getMember } = await import("@/lib/auth");
  const member = await getMember(context.request.headers);
  return guardPanel(
    context,
    next,
    member ? { state: "allowed", member } : { state: "signed_out" },
  );
});
