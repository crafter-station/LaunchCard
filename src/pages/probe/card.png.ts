import type { APIRoute } from "astro";
import { renderPlacementCardPng } from "@/lib/card-image/render-card";
import { samplePayload } from "@/lib/card-image/sample-payload";

export const GET: APIRoute = async ({ cache }) => {
  cache.set({ maxAge: 86_400 });
  const siteOrigin = "https://launchcard.crafter.run";
  const image = await renderPlacementCardPng({
    payload: samplePayload(siteOrigin, Date.now()),
    siteOrigin,
    locale: "es",
  });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/png" },
  });
};
