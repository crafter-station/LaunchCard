import { clerkMiddleware } from "@clerk/astro/server";
import { type Access, checkCoreAccess } from "./core-access";
import { guardPanel } from "./guard";

export const clerkGuard = clerkMiddleware(
  async (auth, context, next) => {
    const { userId, getToken } = auth();
    if (context.url.pathname === "/login") {
      context.locals.isSignedIn = Boolean(userId);
      // With an error the page explains it, instead of bouncing back and forth.
      return userId && !context.url.searchParams.has("error")
        ? context.redirect("/dashboard")
        : next();
    }
    const token = userId ? await getToken() : null;
    const access: Access = token
      ? await checkCoreAccess(token)
      : { state: "signed_out" };
    return guardPanel(context, next, access);
  },
  { authorizedParties: [new URL(import.meta.env.SITE).origin] },
);
