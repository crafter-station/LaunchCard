import { expect, test } from "bun:test";
import { CARD_FORMATS, CARD_THEMES } from "@launch-card/core";
import { cardMarkup } from "./card-markup";
import { samplePayload } from "./sample-payload";

const NOW = Date.UTC(2027, 0, 10, 12);

function draw(change: (payload: ReturnType<typeof samplePayload>) => void) {
  const payload = samplePayload("https://launchcard.crafter.run", NOW);
  change(payload);
  const [launch] = payload.launches;
  if (!launch) throw new Error("The sample needs a launch");
  return cardMarkup({
    payload,
    resolved: { launch, phase: "teaser" },
    locale: "es",
    now: NOW,
    allowLocalhostHttp: false,
  });
}

test("the image shows what the embedded card shows, without seconds", () => {
  const html = draw(() => {});
  for (const text of [
    "Pronto en Product Hunt",
    "Distilled",
    "Ver en Product Hunt",
    "días",
    "min",
    "openhero",
    "Por Crafter Station",
  ]) {
    expect(html).toContain(text);
  }
  expect(html).not.toContain("<small>seg</small>");
});

test("every format and theme can be drawn", () => {
  for (const format of CARD_FORMATS) {
    for (const theme of CARD_THEMES) {
      const html = draw(({ style }) => Object.assign(style, { format, theme }));
      expect(html).toContain("Distilled");
      expect(html).not.toContain('data-format="floating"');
    }
  }
});

test("names are escaped and the global document is restored", () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  const html = draw(({ launches: [launch] }) =>
    Object.assign(launch ?? {}, { name: "<img src=x>" }),
  );
  expect(html).toContain("&lt;img src=x");
  expect(html).not.toContain("<img src=x>");
  expect(Object.getOwnPropertyDescriptor(globalThis, "document")).toEqual(
    before,
  );
});
