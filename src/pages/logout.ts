import type { APIRoute } from "astro";
import { auth } from "@/lib/auth";

export const POST: APIRoute = async ({ request }) => {
  const { headers } = await auth.api.signOut({
    headers: request.headers,
    returnHeaders: true,
  });
  headers.set("Location", "/login");
  return new Response(null, { status: 303, headers });
};
