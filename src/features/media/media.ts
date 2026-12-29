import { and, eq, lt, notExists, or, sql } from "drizzle-orm";
import { createElement } from "react";
import { render } from "takumi-js";
import { hasAllowedImageMagicBytes } from "@/lib/card-image/safe-image";
import type { Database } from "@/lib/db/client";
import { launches, media } from "@/lib/db/schema";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const SIZES = {
  logo: { width: 256, height: 256 },
  cover: { width: 1080, height: 540 },
} as const;
export type MediaKind = keyof typeof SIZES;

export class MediaError extends Error {}

const FORBIDDEN_SVG =
  /<!doctype|<!entity|<image|<foreignobject|<script|<use|@import|url\(\s*["']?(?!#)/i;

function isSafeSvg(bytes: Uint8Array) {
  if (bytes.byteLength > 200_000) return false;
  const text = new TextDecoder().decode(bytes);
  return (
    /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text) &&
    !FORBIDDEN_SVG.test(text)
  );
}

/** Drawing the image again drops metadata and anything that is not pixels. */
async function draw(
  bytes: Uint8Array,
  size: { width: number; height: number },
  format: "raw" | "webp",
  frame?: LogoFrame,
) {
  const { zoom = 1, x = 0.5, y = 0.5, tile } = frame ?? {};
  const image = createElement(
    "div",
    {
      style: {
        position: "relative",
        display: "flex",
        overflow: "hidden",
        width: "100%",
        height: "100%",
        backgroundColor: tile,
      },
    },
    createElement("img", {
      src: "source",
      alt: "",
      style: {
        position: "absolute",
        left: `${(0.5 - x * zoom) * 100}%`,
        top: `${(0.5 - y * zoom) * 100}%`,
        width: `${zoom * 100}%`,
        height: `${zoom * 100}%`,
        objectFit: "cover",
      },
    }),
  );
  return new Uint8Array(
    await render(image, {
      ...size,
      ...(format === "webp" ? { format, quality: 86 } : { format }),
      emoji: false,
      images: {
        sources: [{ src: "source", data: bytes }],
        allowUrl: () => false,
        throwOnError: true,
      },
    }),
  );
}

interface LogoFrame {
  zoom: number;
  x: number;
  y: number;
  tile?: string;
}

/**
 * Trims the empty margin of a square logo. App icons then fill the frame as they are;
 * loose shapes get a tile they can be read on.
 */
export function frameLogo(pixels: Uint8Array): LogoFrame | undefined {
  const side = Math.sqrt(pixels.length / 4);
  let covered = 0;
  let light = 0;
  let [left, top, right, bottom] = [side, side, 0, 0];
  for (let index = 0; index < side * side; index += 1) {
    const [r = 0, g = 0, b = 0, a = 0] = pixels.subarray(
      index * 4,
      index * 4 + 4,
    );
    if (a < 128) continue;
    const x = index % side;
    const y = Math.floor(index / side);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + 1);
    bottom = Math.max(bottom, y + 1);
    covered += 1;
    light += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }
  if (covered === 0) return undefined;
  const longest = Math.max(right - left, bottom - top);
  const frame = {
    zoom: side / longest,
    x: (left + right) / 2 / side,
    y: (top + bottom) / 2 / side,
  };
  if (covered / longest ** 2 > 0.75) return frame;
  return {
    ...frame,
    zoom: frame.zoom * 0.72,
    tile: light / covered > 0.6 ? "#111113" : "#fafafa",
  };
}

async function toWebp(bytes: Uint8Array, kind: MediaKind) {
  const frame =
    kind === "logo"
      ? frameLogo(await draw(bytes, { width: 64, height: 64 }, "raw"))
      : undefined;
  return draw(bytes, SIZES[kind], "webp", frame);
}

export async function storeImage(
  db: Database,
  bytes: Uint8Array,
  kind: MediaKind,
) {
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new MediaError("La imagen pesa más de 4 MB.");
  }
  if (!hasAllowedImageMagicBytes(bytes) && !isSafeSvg(bytes)) {
    throw new MediaError("Usa una imagen PNG, JPG, WebP o SVG simple.");
  }
  let data: Uint8Array;
  try {
    data = await toWebp(bytes, kind);
  } catch {
    throw new MediaError("No se pudo leer la imagen. Prueba con otra.");
  }
  const id = new Bun.CryptoHasher("sha256").update(data).digest("hex");
  await db
    .insert(media)
    .values({ id, data })
    .onConflictDoUpdate({ target: media.id, set: { createdAt: sql`now()` } });
  await removeUnused(db);
  return `/media/${id}.webp`;
}

/** A day of margin keeps images picked in an editor that is still open. */
async function removeUnused(db: Database) {
  const path = sql`'/media/' || ${media.id} || '.webp'`;
  await db.delete(media).where(
    and(
      lt(media.createdAt, sql`now() - interval '1 day'`),
      notExists(
        db
          .select({ one: sql`1` })
          .from(launches)
          .where(or(eq(launches.logoUrl, path), eq(launches.coverUrl, path))),
      ),
    ),
  );
}

export async function readImage(db: Database, id: string) {
  const [row] = await db
    .select({ data: media.data })
    .from(media)
    .where(eq(media.id, id));
  return row?.data ?? null;
}
