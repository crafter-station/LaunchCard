import type { APIRoute } from "astro";
import { createElement } from "react";
import { render } from "takumi-js";
import { ProbeCard } from "@/lib/card-image/probe-card";

export const GET: APIRoute = async () => {
  const image = await render(createElement(ProbeCard), {
    width: 840,
    height: 440,
    format: "png",
  });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/png" },
  });
};
