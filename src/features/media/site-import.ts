import { lookup } from "node:dns/promises";
import { BlockList, isIPv6 } from "node:net";
import type { Database } from "@/lib/db/client";
import {
  MAX_UPLOAD_BYTES,
  MediaError,
  type MediaKind,
  storeImage,
} from "./media";
import { readBounded } from "./read-bounded";

const MAX_HTML_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 6000;

const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(network, prefix, "ipv4");
}

export function isPublicAddress(address: string) {
  if (!isIPv6(address)) return !blocked.check(address, "ipv4");
  // Global unicast is 2000::/3; 6to4 and Teredo can hide private IPv4 targets.
  return /^[23]/i.test(address) && !/^(2002:|2001:0{0,4}:)/i.test(address);
}

type Resolve = (host: string) => Promise<{ address: string }[]>;
type Fetcher = (url: URL, init: RequestInit) => Promise<Response>;

export interface ImportNetwork {
  resolve: Resolve;
  fetcher: Fetcher;
}

const network: ImportNetwork = {
  resolve: (host) => lookup(host, { all: true }),
  fetcher: (url, init) => fetch(url, init),
};

export async function fetchPublic(
  start: string | URL,
  maxBytes: number,
  { resolve, fetcher }: ImportNetwork = network,
) {
  let url = new URL(start);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (url.protocol !== "https:" || url.port || url.username || url.password) {
      throw new Error("Address not allowed");
    }
    const addresses = await resolve(url.hostname.replace(/^\[|\]$/g, ""));
    if (
      addresses.length === 0 ||
      !addresses.every(({ address }) => isPublicAddress(address))
    ) {
      throw new Error("Address not allowed");
    }
    const response = await fetcher(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LaunchCard/1.0)" },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) throw new Error(`Status ${response.status}`);
    return { url, bytes: await readBounded(response, maxBytes) };
  }
  throw new Error("Too many redirects");
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  "#39": "'",
  "#x27": "'",
  lt: "<",
  gt: ">",
};

const decode = (value: string) =>
  value
    .replace(
      /&(amp|quot|apos|#39|#x27|lt|gt);/gi,
      (_, code: string) => ENTITIES[code.toLowerCase()] ?? "",
    )
    .replace(/\s+/g, " ")
    .trim();

function shorten(text: string, max: number) {
  if (text.length <= max) return text;
  const [sentence = ""] = text.split(/(?<=[.!?])\s/);
  if (sentence.length <= max) return sentence;
  return text.slice(0, max + 1).replace(/[\s,;:]+\S*$/, "");
}

export async function readSite(html: Uint8Array, base: URL) {
  const meta = new Map<string, string>();
  const icons: { url: string; score: number }[] = [];
  let title = "";
  let lang = "";
  const absolute = (value: string | null) =>
    value ? (URL.parse(decode(value), base)?.href ?? null) : null;

  await new HTMLRewriter()
    .on("html", {
      element: (node) => {
        lang = node.getAttribute("lang") ?? "";
      },
    })
    .on("head > title", {
      text: (chunk) => {
        title += chunk.text;
      },
    })
    .on("meta", {
      element(node) {
        const name = (
          node.getAttribute("property") ?? node.getAttribute("name")
        )?.toLowerCase();
        const content = node.getAttribute("content")?.trim();
        if (name && content && !meta.has(name)) meta.set(name, content);
      },
    })
    .on("link[rel]", {
      element(node) {
        const rel = node.getAttribute("rel")?.toLowerCase() ?? "";
        const url = absolute(node.getAttribute("href"));
        if (
          !url ||
          !/(^|\s)(icon|apple-touch-icon)/.test(rel) ||
          /\.ico(\?|$)/i.test(url)
        )
          return;
        const size =
          Number.parseInt(node.getAttribute("sizes") ?? "", 10) ||
          (/\.svg(\?|$)/i.test(url) ? 170 : 32);
        icons.push({
          url,
          score: rel.includes("apple") ? Math.max(size, 180) : size,
        });
      },
    })
    .transform(new Response(new Uint8Array(html)))
    .text();

  const headline = decode(meta.get("og:title") || title);
  const name = decode(
    meta.get("og:site_name") ||
      meta.get("application-name") ||
      (headline.split(/\s+[|·–—:-]\s+|:\s+/)[0] ?? ""),
  );
  return {
    name: name.slice(0, 60),
    tagline: shorten(
      decode(meta.get("og:description") || meta.get("description") || ""),
      120,
    ),
    isSpanish: lang.toLowerCase().startsWith("es"),
    covers: [meta.get("og:image"), meta.get("twitter:image")]
      .map((value) => absolute(value ?? null))
      .filter((value) => value !== null),
    logos: [
      ...icons.sort((a, b) => b.score - a.score).map(({ url }) => url),
      absolute("/apple-touch-icon.png"),
    ]
      .filter((value) => value !== null)
      .slice(0, 4),
  };
}

export async function importSite(
  db: Database,
  address: string,
  net: ImportNetwork = network,
) {
  const page = await fetchPublic(address, MAX_HTML_BYTES, net);
  const { covers, logos, ...details } = await readSite(page.bytes, page.url);
  const firstUsable = async (urls: string[], kind: MediaKind) => {
    for (const url of urls) {
      const image = await fetchPublic(url, MAX_UPLOAD_BYTES, net).catch(
        () => null,
      );
      if (!image) continue;
      try {
        return await storeImage(db, image.bytes, kind);
      } catch (error) {
        if (!(error instanceof MediaError)) throw error;
      }
    }
    return "";
  };
  const [logoUrl, coverUrl] = await Promise.all([
    firstUsable(logos, "logo"),
    firstUsable(covers, "cover"),
  ]);
  return { ...details, logoUrl, coverUrl };
}
