import { describe, expect, test } from "bun:test";
import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import {
  isLocalhostOrigin,
  sanitizeColor,
  sanitizeUrl,
  validatePayload,
  validatePlacementKey,
} from "./security";

describe("URL, color, and placement key sanitization", () => {
  test("allows only https URLs without credentials, plus localhost http only when enabled", () => {
    expect(sanitizeUrl("https://launchcard.crafter.run/go/petdex", false)).toBe(
      "https://launchcard.crafter.run/go/petdex",
    );
    expect(
      sanitizeUrl("https://user:pass@launchcard.crafter.run/go/petdex", false),
    ).toBeNull();
    expect(
      sanitizeUrl("https://user@launchcard.crafter.run/go/petdex", true),
    ).toBeNull();
    expect(
      sanitizeUrl("http://launchcard.crafter.run/go/petdex", false),
    ).toBeNull();
    expect(sanitizeUrl("http://localhost:4331/go/petdex", false)).toBeNull();
    expect(sanitizeUrl("http://localhost:4331/go/petdex", true)).toBe(
      "http://localhost:4331/go/petdex",
    );
    expect(sanitizeUrl("http://evil.example/x", true)).toBeNull();
    expect(sanitizeUrl("javascript:alert(1)", true)).toBeNull();
    expect(sanitizeUrl("data:text/html,<script>", true)).toBeNull();
    expect(sanitizeUrl("/relative/path", true)).toBeNull();
  });

  test("detects localhost origins", () => {
    expect(isLocalhostOrigin("http://localhost:4331")).toBe(true);
    expect(isLocalhostOrigin("http://127.0.0.1:4331")).toBe(true);
    expect(isLocalhostOrigin("https://launchcard.crafter.run")).toBe(false);
    expect(isLocalhostOrigin("not-a-url")).toBe(false);
  });

  test("validates strict 6-digit hex colors only", () => {
    expect(sanitizeColor("#FF6154")).toBe("#ff6154");
    expect(sanitizeColor("#09090b")).toBe("#09090b");
    expect(sanitizeColor("#fff")).toBeNull();
    expect(sanitizeColor("rgb(255,0,0)")).toBeNull();
    expect(
      sanitizeColor("red; background:url(javascript:alert(1))"),
    ).toBeNull();
  });

  test("validates placement key using contract PLACEMENT_KEY_PATTERN (16 alphanumeric chars)", () => {
    expect(validatePlacementKey("PetdexVertical01")).toBe("PetdexVertical01");
    expect(validatePlacementKey("short")).toBeNull();
    expect(validatePlacementKey("petdex_main-1234")).toBeNull();
    expect(validatePlacementKey("../admin12345678")).toBeNull();
    expect(validatePlacementKey("PetdexVertical01?foo=bar")).toBeNull();
    expect(validatePlacementKey("<script>alert(1)")).toBeNull();
    expect(validatePlacementKey("")).toBeNull();
  });
});

describe("validatePayload", () => {
  test("rejects malformed payloads and strips invalid colors safely", () => {
    expect(validatePayload(null)).toBeNull();
    expect(validatePayload("invalid")).toBeNull();
    expect(validatePayload({ version: 2 })).toBeNull();
    expect(validatePayload({ version: 1, key: "../bad" })).toBeNull();

    const valid = validatePayload({
      version: 1,
      key: "PetdexVertical01",
      locale: "auto",
      style: {
        ...DEFAULT_CARD_STYLE,
        accentColor: "red; background:url(javascript:alert(1))",
      },
      rotation: { mode: "carousel", intervalMs: 8000 },
      brand: null,
      launches: [
        {
          id: "l1",
          slug: "distilled",
          name: "Distilled",
          logoUrl: null,
          coverUrl: null,
          accentColor: "#fff",
          priority: 1,
          teaserAt: 1000,
          launchAt: 2000,
          liveUntil: 3000,
          recapUntil: 4000,
          copy: {
            es: { tagline: "Resumen IA", description: null },
            en: { tagline: "AI summaries", description: null },
          },
          href: "https://launchcard.crafter.run/go/petdex/distilled",
        },
        { broken: true },
      ],
    });

    expect(valid).not.toBeNull();
    expect(valid?.style.accentColor).toBeNull();
    expect(valid?.launches).toHaveLength(1);
    expect(valid?.launches[0]?.accentColor).toBeNull();
  });
});
