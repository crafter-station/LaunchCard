import { afterAll, beforeAll, expect, type Mock, spyOn, test } from "bun:test";
import { fetchSignalsDrafts } from "./signals-drafts";
import { signalsLaunchUrl } from "./signals-links";

const launch = {
  slug: "mdverse",
  name: "Mdverse",
  status: "draft",
  dates: { launchAt: "2027-02-14T08:01:00.000Z" },
  media: { logoUrl: null, accentColor: null },
  copy: { taglineEs: null },
  missingForPublish: ["taglineEs", "websiteUrl"],
  notes: "secret note",
};
const read = (body: unknown, status = 200) =>
  fetchSignalsDrafts("token", async () => Response.json(body, { status }));

let logged: Mock<typeof console.error>;
beforeAll(() => {
  logged = spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => logged.mockRestore());

test("lists only unpublished products, with what they lack", async () => {
  const drafts = await read({
    launches: [
      launch,
      { ...launch, slug: "petdex", status: "published" },
      { ...launch, slug: "old", status: "dropped" },
      { ...launch, slug: "maca", status: "paused", dates: { launchAt: null } },
    ],
  });
  expect(drafts?.map(({ slug, status }) => [slug, status])).toEqual([
    ["mdverse", "Borrador"],
    ["maca", "En pausa"],
  ]);
  expect(drafts?.[0]?.missing).toEqual([
    "frase en español",
    "web del producto",
  ]);
  expect(JSON.stringify(drafts)).not.toContain("secret note");
});

test("a failure is not an empty list, and logs nothing private", async () => {
  logged.mockClear();
  expect(await read({ launches: [] })).toEqual([]);
  expect(await read({}, 503)).toBeNull();
  expect(await read({ launches: [{ ...launch, name: 1 }] })).toBeNull();
  const unsafe = { ...launch.media, logoUrl: "javascript:alert(1)" };
  expect(await read({ launches: [{ ...launch, media: unsafe }] })).toBeNull();
  expect(JSON.stringify(logged.mock.calls)).not.toContain("mdverse");
});

test("links open the product in Signals", () => {
  expect(signalsLaunchUrl("petdex")).toBe(
    "https://crafter.run/es/signals?section=launches&launch=petdex",
  );
});
