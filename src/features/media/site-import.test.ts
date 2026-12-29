import { afterAll, describe, expect, test } from "bun:test";
import { createTestDatabase } from "@/lib/db/testing";
import { readImage, storeImage } from "./media";
import { fetchPublic, importSite, isPublicAddress } from "./site-import";

const { db, close } = await createTestDatabase();
afterAll(close);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#f00"/></svg>`;
const publicHost = async () => [{ address: "93.184.215.14" }];

describe("network limits", () => {
  test.each([
    "127.0.0.1",
    "10.1.2.3",
    "169.254.169.254",
    "172.20.0.1",
    "192.168.1.1",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
  ])("blocks %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  test("allows public addresses", () => {
    expect(isPublicAddress("93.184.215.14")).toBe(true);
    expect(isPublicAddress("2606:4700::1111")).toBe(true);
  });

  test("checks every redirect", async () => {
    const calls: string[] = [];
    const attempt = fetchPublic("https://good.dev", 100, {
      resolve: async (host) => [
        { address: host === "good.dev" ? "93.184.215.14" : "169.254.169.254" },
      ],
      fetcher: async (url) => {
        calls.push(url.href);
        return new Response(null, {
          status: 302,
          headers: { location: "https://metadata.internal/" },
        });
      },
    });
    expect(attempt).rejects.toThrow("not allowed");
    await attempt.catch(() => {});
    expect(calls).toEqual(["https://good.dev/"]);
  });

  test.each([
    "http://a.dev",
    "https://a.dev:8080",
    "https://u:p@a.dev",
    "file:///etc/passwd",
  ])("rejects %s", (url) => {
    expect(
      fetchPublic(url, 100, {
        resolve: publicHost,
        fetcher: async () => new Response("x"),
      }),
    ).rejects.toThrow();
  });

  test("stops at the size limit", () => {
    expect(
      fetchPublic("https://a.dev", 3, {
        resolve: publicHost,
        fetcher: async () => new Response("abcd"),
      }),
    ).rejects.toThrow("too large");
  });
});

test("imports name, tagline and logo from a page", async () => {
  const html = `<html lang="es"><head><title>Maca | Inicio</title><meta name="description" content="Automatiza &amp; crea"><link rel="icon" href="/icon.svg"></head></html>`;
  const result = await importSite(db, "https://maca.dev", {
    resolve: publicHost,
    fetcher: async (url) =>
      url.pathname === "/"
        ? new Response(html)
        : url.pathname === "/icon.svg"
          ? new Response(svg)
          : new Response(null, { status: 404 }),
  });
  expect(result).toMatchObject({
    name: "Maca",
    tagline: "Automatiza & crea",
    isSpanish: true,
    coverUrl: "",
  });
  const id = result.logoUrl.match(/^\/media\/([0-9a-f]{64})\.webp$/)?.[1] ?? "";
  const stored = await readImage(db, id);
  expect(
    Buffer.from(stored ?? [])
      .subarray(8, 12)
      .toString(),
  ).toBe("WEBP");
});

test("rejects files that are not safe images", async () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  for (const bad of [
    "<html></html>",
    svg.replace("<rect", `<image href="file:///etc/passwd"/><rect`),
    svg.replace("<rect", "<script/><rect"),
  ]) {
    expect(storeImage(db, bytes(bad), "logo")).rejects.toThrow("PNG");
  }
});
