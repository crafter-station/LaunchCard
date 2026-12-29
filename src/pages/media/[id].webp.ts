import type { APIRoute } from "astro";
import { readImage } from "@/features/media/media";
import { db } from "@/lib/db/client";

export const GET: APIRoute = async ({ params }) => {
  const { id = "" } = params;
  const data = /^[0-9a-f]{64}$/.test(id) ? await readImage(db, id) : null;
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
};
