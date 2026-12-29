const memoryDismissed = new Set<string>();

function storageKey(placementKey: string, launchId: string): string {
  return `lc:d:${placementKey}:${launchId}`;
}

export function isDismissed(placementKey: string, launchId: string): boolean {
  const key = storageKey(placementKey, launchId);
  if (memoryDismissed.has(key)) return true;
  try {
    return (
      typeof sessionStorage !== "undefined" &&
      sessionStorage.getItem(key) === "1"
    );
  } catch {
    return false;
  }
}

export function markDismissed(placementKey: string, launchId: string): void {
  const key = storageKey(placementKey, launchId);
  memoryDismissed.add(key);
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(key, "1");
    }
  } catch {}
}

export function clearDismissedMemory(): void {
  memoryDismissed.clear();
}
