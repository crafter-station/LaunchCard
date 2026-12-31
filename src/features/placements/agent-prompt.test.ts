import { expect, test } from "bun:test";
import { CARD_FORMATS } from "@launch-card/core";
import { agentGuide, agentPrompt } from "./agent-prompt";
import { readmeCode, widgetCode } from "./embed-code";

const origin = "https://launchcard.crafter.run";
const key = "AbCdEfGh12345678";

test.each([...CARD_FORMATS])(
  "the %s prompt carries the exact code",
  (format) => {
    const prompt = agentGuide("web", origin, key, format);
    expect(prompt).toContain(widgetCode(origin, key));
    expect(prompt).not.toContain("undefined");
  },
);

test("only inline cards ask for a container", () => {
  expect(agentGuide("web", origin, key, "vertical")).toContain(":has(");
  expect(agentGuide("web", origin, key, "floating")).not.toContain(":has(");
});

test("the README prompt uses the image and never the script", () => {
  const prompt = agentGuide("readme", origin, key, "vertical");
  expect(prompt).toContain(readmeCode(origin, key, "vertical"));
  expect(prompt).not.toContain("<script");
});

test("the copied prompt is short and links to the guide", () => {
  const prompt = agentPrompt("web", origin, key);
  expect(prompt).toContain(`${origin}/agents/${key}/web.md`);
  expect(prompt.length).toBeLessThan(300);
});
