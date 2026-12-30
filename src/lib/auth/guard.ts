import type { APIContext, MiddlewareNext } from "astro";
import type { Access } from "./core-access";

/** Set in the environment of both the build and the deployment. */
export const isClerkEnabled = Boolean(
  process.env.PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

export async function guardPanel(
  context: APIContext,
  next: MiddlewareNext,
  access: Access,
) {
  if (access.state !== "allowed") {
    if (context.request.method !== "GET") {
      const status = access.state === "unavailable" ? 503 : 401;
      return new Response(null, { status });
    }
    return context.redirect(
      access.state === "signed_out" ? "/login" : `/login?error=${access.state}`,
    );
  }

  context.locals.member = access.member;
  const response = await next();
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Frame-Options", "DENY");
  return response;
}
