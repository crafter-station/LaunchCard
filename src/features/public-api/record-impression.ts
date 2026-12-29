import { PLACEMENT_KEY_PATTERN } from "@launch-card/core";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { isKnownBot } from "./bot-filter";
import type { BackgroundTaskScheduler } from "./redirect-click";
import { visibleForPlacementSql } from "./visible-launches";

export const MAX_EVENT_BODY_BYTES = 256;
export const IMPRESSION_SAMPLE_WEIGHT = 10;

export const EVENTS_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export const EVENTS_PREFLIGHT_HEADERS: Record<string, string> = {
  ...EVENTS_CORS_HEADERS,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

const impressionEventSchema = z
  .object({
    key: z.string().regex(PLACEMENT_KEY_PATTERN),
    launchId: z.uuid(),
  })
  .strict();

function isJsonContentType(header: string | null): boolean {
  if (header === null) {
    return false;
  }
  const mime = header.split(";")[0]?.trim().toLowerCase();
  return mime === "application/json";
}

async function readBoundedText(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsed = Number(contentLength);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > maxBytes) {
      return null;
    }
  }

  if (request.body === null) {
    return "";
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

export async function recordImpression(
  db: Database,
  key: string,
  launchId: string,
  now: Date = new Date(),
): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  // Single atomic statement: only counts when placement is active, global
  // pause is off, launch is published, not excluded, and allowed by mode.
  await db.execute(sql`
    insert into metrics_daily (day, placement_id, launch_id, impressions, clicks)
    select
      ${day}::date,
      placements.id,
      l.id,
      ${IMPRESSION_SAMPLE_WEIGHT},
      0
    from placements
    inner join launches l on l.id = ${launchId}::uuid
    inner join settings on settings.id = 1
    where placements.public_key = ${key}
      and ${visibleForPlacementSql}
    on conflict (placement_id, launch_id, day)
    do update set impressions = metrics_daily.impressions + excluded.impressions
  `);
}

export async function handleEventRequest(options: {
  db: Database;
  request: Request;
  now?: Date;
  schedule?: BackgroundTaskScheduler;
  countImpression?: (
    db: Database,
    key: string,
    launchId: string,
    now: Date,
  ) => Promise<void>;
  logError?: (message: string, error: unknown) => void;
}): Promise<Response> {
  const {
    db,
    request,
    now = new Date(),
    schedule,
    countImpression = recordImpression,
    logError = console.error,
  } = options;

  if (!isJsonContentType(request.headers.get("content-type"))) {
    return new Response(null, { status: 415, headers: EVENTS_CORS_HEADERS });
  }

  const rawBody = await readBoundedText(request, MAX_EVENT_BODY_BYTES);
  if (rawBody === null) {
    return new Response(null, { status: 413, headers: EVENTS_CORS_HEADERS });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return new Response(null, { status: 400, headers: EVENTS_CORS_HEADERS });
  }

  const validated = impressionEventSchema.safeParse(parsedJson);
  if (!validated.success) {
    return new Response(null, { status: 400, headers: EVENTS_CORS_HEADERS });
  }

  if (!isKnownBot(request.headers.get("user-agent"))) {
    const task = countImpression(
      db,
      validated.data.key,
      validated.data.launchId,
      now,
    ).catch((error) => {
      logError("Failed to record impression metric", error);
    });
    if (schedule !== undefined) {
      schedule(task);
    } else {
      void task;
    }
  }

  return new Response(null, { status: 204, headers: EVENTS_CORS_HEADERS });
}
