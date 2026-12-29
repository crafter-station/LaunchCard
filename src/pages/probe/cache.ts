import type { APIRoute } from "astro";

const tag = "probe";

export const GET: APIRoute = ({ cache }) => {
  cache.set({ maxAge: 300, swr: 60, tags: [tag] });
  return Response.json({ generatedAt: new Date().toISOString() });
};

export const POST: APIRoute = async ({ cache }) => {
  await cache.invalidate({ tags: [tag] });
  return new Response(null, { status: 204 });
};
