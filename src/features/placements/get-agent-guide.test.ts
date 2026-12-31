import { afterAll, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { placements } from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { handleAgentGuideRequest } from "./get-agent-guide";

const { db, close } = await createTestDatabase();
afterAll(close);

const KEY = "AgentGuide000001";
const siteOrigin = "https://launchcard.crafter.run";
const read = (key: string, target: string) =>
  handleAgentGuideRequest({ db, key, target, siteOrigin, setCache: () => {} });

test("serves the guide for the saved format and 404 for anything else", async () => {
  await db.insert(placements).values({
    publicKey: KEY,
    name: "Private name",
    kind: "web",
    style: { ...DEFAULT_CARD_STYLE, format: "floating" },
  });

  const web = await read(KEY, "web");
  expect(web.headers.get("Content-Type")).toContain("text/markdown");
  const guide = await web.text();
  expect(guide).toContain("Formato flotante");
  expect(guide).toContain(KEY);
  expect(guide).not.toContain("Private name");
  expect(await (await read(KEY, "readme")).text()).toContain(
    `/card/${KEY}.png`,
  );

  expect((await read(KEY, "other")).status).toBe(404);
  expect((await read("AgentGuide000002", "web")).status).toBe(404);
  expect((await read("bad", "web")).status).toBe(404);
});
