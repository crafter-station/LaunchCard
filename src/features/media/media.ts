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
async function toWebp(bytes: Uint8Array, kind: MediaKind) {
  const size = SIZES[kind];
  const image = createElement("img", {
    src: "source",
    alt: "",
    style: { width: "100%", height: "100%", objectFit: "cover" },
  });
  return new Uint8Array(
    await render(image, {
      ...size,
      format: "webp",
      quality: 86,
      emoji: false,
      images: {
        sources: [{ src: "source", data: bytes }],
        allowUrl: () => false,
        throwOnError: true,
      },
    }),
  );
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
