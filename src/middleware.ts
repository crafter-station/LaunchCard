import { defineMiddleware } from "astro:middleware";
import type { Access } from "@/lib/auth/core-access";
import { guardPanel, isClerkEnabled } from "@/lib/auth/guard";
import { isPublicPath } from "@/lib/auth/routes";

// Clerk's production keys reject localhost, so `astro dev` has a fixed member.
// Vite removes this branch from every build.
const withoutClerk: Access = import.meta.env.DEV
  ? {
      state: "allowed",
      member: { email: "@local", name: "Desarrollo local", image: null },
    }
  : { state: "unavailable" };

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  // Clerk may redirect or set cookies, so cards and links never go through it.
  if (isPublicPath(pathname) && (pathname !== "/login" || !isClerkEnabled)) {
    return next();
  }
  if (!isClerkEnabled) return guardPanel(context, next, withoutClerk);

  // Loaded on demand so public endpoints skip it on cold starts.
  const { clerkGuard } = await import("@/lib/auth/clerk");
  return (await clerkGuard(context, next)) ?? next();
});
