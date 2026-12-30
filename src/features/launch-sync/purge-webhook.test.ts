import { expect, spyOn, test } from "bun:test";
import { createHmac } from "node:crypto";
import { handlePurgeRequest } from "./purge-webhook";

const SECRET = "test-secret";
const NOW = Date.UTC(2027, 0, 3, 8, 1);
const TIMESTAMP = String(NOW / 1000);
const BODY = JSON.stringify({
  event: "launches.changed",
  id: "lch_abc123def456",
  slug: "petdex",
  status: "published",
  updatedAt: "2027-01-03T08:01:00.000Z",
});

function sign(body: string, timestamp = TIMESTAMP, secret = SECRET) {
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return `sha256=${digest}`;
}

async function send(
  options: {
    body?: string;
    timestamp?: string;
    signature?: string | null;
    secret?: string | undefined;
  } = {},
) {
  const { body = BODY, timestamp = TIMESTAMP } = options;
  const { signature = sign(body, timestamp) } = options;
  const secret = "secret" in options ? options.secret : SECRET;
  const logged = spyOn(console, "error").mockImplementation(() => {});
  let refreshes = 0;
  const response = await handlePurgeRequest({
    request: new Request("https://launchcard.crafter.run/api/internal/purge", {
      method: "POST",
      headers: {
        "X-Crafter-Timestamp": timestamp,
        ...(signature !== null && { "X-Crafter-Signature": signature }),
      },
      body,
    }),
    secret,
    now: NOW,
    refresh: () => {
      refreshes += 1;
    },
  });
  logged.mockRestore();
  return { status: response.status, refreshes };
}

const seconds = (offset: number) => String(NOW / 1000 + offset);

test("a signed notice refreshes the launches once", async () => {
  expect(await send()).toEqual({ status: 204, refreshes: 1 });
});

test("notices are accepted up to five minutes apart", async () => {
  for (const offset of [-300, 300]) {
    expect((await send({ timestamp: seconds(offset) })).status).toBe(204);
  }
  for (const offset of [-301, 301]) {
    expect(await send({ timestamp: seconds(offset) })).toEqual({
      status: 401,
      refreshes: 0,
    });
  }
});

test.each([
  ["no signature", { signature: null }],
  ["another secret", { signature: sign(BODY, TIMESTAMP, "other") }],
  ["another body", { signature: sign(`${BODY} `) }],
  ["another timestamp", { signature: sign(BODY, seconds(-1)) }],
  ["no algorithm prefix", { signature: sign(BODY).slice(7) }],
  ["an empty timestamp", { timestamp: "" }],
  ["a timestamp that is not a number", { timestamp: "1e9" }],
])("rejects %s", async (_, options) => {
  expect(await send(options)).toEqual({ status: 401, refreshes: 0 });
});

test("rejects bodies it does not understand, even when signed", async () => {
  expect(await send({ body: "{" })).toEqual({ status: 400, refreshes: 0 });
  expect(await send({ body: '{"event":"other"}' })).toEqual({
    status: 400,
    refreshes: 0,
  });
  expect(await send({ body: " ".repeat(5000) })).toEqual({
    status: 413,
    refreshes: 0,
  });
});

test("answers 503 while the secret is missing", async () => {
  for (const secret of [undefined, " "]) {
    expect(await send({ secret })).toEqual({ status: 503, refreshes: 0 });
  }
});
