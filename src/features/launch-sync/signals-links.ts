const SIGNALS_LAUNCHES_URL = "https://crafter.run/es/signals?section=launches";

/** Products are created and edited in Signals, never here. */
export function signalsLaunchUrl(slug?: string) {
  return slug
    ? `${SIGNALS_LAUNCHES_URL}&launch=${encodeURIComponent(slug)}`
    : SIGNALS_LAUNCHES_URL;
}
