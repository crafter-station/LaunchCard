const LUMA_IMAGE_HOST = "images.lumacdn.com";
const VERCEL_BLOB_SUFFIX = ".public.blob.vercel-storage.com";
const MAX_URL_LENGTH = 2048;
export const MAX_CARD_IMAGE_BYTES = 2 * 1024 * 1024;
export const CARD_IMAGE_TIMEOUT_MS = 2_000;

const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

function isLocalhostOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

export function isAllowedCardImageUrl(
  rawUrl: string | null | undefined,
  siteOrigin: string,
): boolean {
  if (
    typeof rawUrl !== "string" ||
    rawUrl.length === 0 ||
    rawUrl.length > MAX_URL_LENGTH
  ) {
    return false;
  }

  let parsed: URL;
  let trustedSite: URL;
  try {
    parsed = new URL(rawUrl);
    trustedSite = new URL(siteOrigin);
  } catch {
    return false;
  }

  if (parsed.username !== "" || parsed.password !== "") {
    return false;
  }

  if (parsed.origin === trustedSite.origin) {
    return (
      parsed.protocol === "https:" || isLocalhostOrigin(trustedSite.origin)
    );
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  return (
    host === LUMA_IMAGE_HOST ||
    (host.length > VERCEL_BLOB_SUFFIX.length &&
      host.endsWith(VERCEL_BLOB_SUFFIX))
  );
}

export function hasAllowedImageMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) {
    return false;
  }
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  if (isPng) {
    return true;
  }
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (isJpeg) {
    return true;
  }
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  return isWebp;
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export async function fetchSafeImage(
  rawUrl: string | null | undefined,
  siteOrigin: string,
  options?: {
    fetchImpl?: FetchLike | undefined;
    timeoutMs?: number;
    maxBytes?: number;
  },
): Promise<Uint8Array | null> {
  if (!isAllowedCardImageUrl(rawUrl, siteOrigin) || rawUrl == null) {
    return null;
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? CARD_IMAGE_TIMEOUT_MS;
  const maxBytes = options?.maxBytes ?? MAX_CARD_IMAGE_BYTES;

  let response: Response;
  try {
    response = await fetchImpl(rawUrl, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: "image/png, image/jpeg, image/webp" },
    });
  } catch {
    return null;
  }

  if (!response.ok) {
    return null;
  }

  const mime = response.headers
    .get("content-type")
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();
  if (mime === undefined || !ALLOWED_IMAGE_MIMES.has(mime)) {
    return null;
  }

  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (
      !Number.isInteger(parsedLength) ||
      parsedLength <= 0 ||
      parsedLength > maxBytes
    ) {
      return null;
    }
  }

  if (response.body === null) {
    return null;
  }

  const reader = response.body.getReader();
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
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return hasAllowedImageMagicBytes(bytes) ? bytes : null;
}
