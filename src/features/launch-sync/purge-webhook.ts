import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { readBounded } from "@/features/media/read-bounded";

const MAX_BODY_BYTES = 4096;
const MAX_CLOCK_SKEW_SECONDS = 300;

const launchChanged = z.object({ event: z.literal("launches.changed") });

const reply = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

function isRecent(timestamp: string, now: number) {
  return (
    /^\d{1,12}$/.test(timestamp) &&
    Math.abs(Math.floor(now / 1000) - Number(timestamp)) <=
      MAX_CLOCK_SKEW_SECONDS
  );
}

function isSignedBy(
  secret: string,
  timestamp: string,
  body: Uint8Array,
  signature: string,
) {
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest("hex");
  const expected = Buffer.from(`sha256=${digest}`);
  const received = Buffer.from(signature);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}

function isLaunchChanged(body: Uint8Array) {
  try {
    const payload: unknown = JSON.parse(new TextDecoder().decode(body));
    return launchChanged.safeParse(payload).success;
  } catch {
    return false;
  }
}

/** api.crafter.run retries on 5xx only, so a failed purge must not look delivered. */
export async function handlePurgeRequest(options: {
  request: Request;
  secret: string | undefined;
  purge: () => Promise<void>;
  now?: number;
}): Promise<Response> {
  const { request, purge, now = Date.now() } = options;
  const secret = options.secret?.trim();
  if (!secret) {
    console.error("LAUNCHCARD_PURGE_SECRET is not configured");
    return reply(503);
  }

  const timestamp = request.headers.get("x-crafter-timestamp") ?? "";
  const signature = request.headers.get("x-crafter-signature") ?? "";
  if (!signature || !isRecent(timestamp, now)) return reply(401);

  let body: Uint8Array;
  try {
    body = await readBounded(request, MAX_BODY_BYTES);
  } catch {
    return reply(413);
  }
  if (!isSignedBy(secret, timestamp, body, signature)) return reply(401);
  if (!isLaunchChanged(body)) return reply(400);

  try {
    await purge();
  } catch (error) {
    console.error("Launch cache could not be purged", error);
    return reply(503);
  }
  return reply(204);
}
