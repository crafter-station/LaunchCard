import { and, eq, lt, notExists, or, sql } from "drizzle-orm";
import { createElement } from "react";
import { render } from "takumi-js";
import { hasAllowedImageMagicBytes } from "@/lib/card-image/safe-image";
import type { Database } from "@/lib/db/client";
import { launches, media } from "@/lib/db/schema";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const COVER_WIDTH = 1080;
const MAX_COVER_HEIGHT = 1350;

export class MediaError extends Error {}

/** Drawing the image again drops metadata and anything that is not pixels. */
async function toCover(bytes: Uint8Array) {
  const image = createElement("img", {
    src: "source",
    alt: "",
    style: {
      width: "100%",
      maxHeight: MAX_COVER_HEIGHT,
      objectFit: "cover",
    },
  });
  return new Uint8Array(
    await render(image, {
      width: COVER_WIDTH,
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

export async function storeCover(db: Database, bytes: Uint8Array) {
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new MediaError("La imagen pesa más de 4 MB.");
  }
  if (!hasAllowedImageMagicBytes(bytes)) {
    throw new MediaError("Usa una imagen PNG, JPG o WebP.");
  }
  let data: Uint8Array;
  try {
    data = await toCover(bytes);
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
          .where(
            or(
              eq(launches.logoUrl, path),
              eq(launches.coverUrl, path),
              eq(launches.customCoverUrl, path),
            ),
          ),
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
