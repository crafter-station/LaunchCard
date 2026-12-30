const PUBLIC_PATHS = new Set(["/login", "/api/health", "/api/internal/purge"]);
const PUBLIC_PREFIXES = [
  "/api/auth/",
  "/api/v1/",
  "/go/",
  "/card/",
  "/media/",
  "/probe/",
];

export function isPublicPath(pathname: string) {
  return (
    PUBLIC_PATHS.has(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}
