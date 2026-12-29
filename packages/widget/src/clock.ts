export interface ClockSubscriber {
  needsTick: boolean;
  visible: boolean;
  onTick: (now: number) => void;
  onWake: (now: number) => void;
  onHide?: () => void;
}

const subscribers = new Set<ClockSubscriber>();
let intervalId: ReturnType<typeof setInterval> | null = null;
let visibilityBound = false;

function isDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.hidden === true;
}

function hasActiveTicker(): boolean {
  if (isDocumentHidden()) return false;
  for (const sub of subscribers) {
    if (sub.visible && sub.needsTick) return true;
  }
  return false;
}

function stopInterval(): void {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

function handleTick(): void {
  if (isDocumentHidden()) {
    stopInterval();
    return;
  }
  const now = Date.now();
  let anyActive = false;
  for (const sub of subscribers) {
    if (sub.visible && sub.needsTick) {
      anyActive = true;
      sub.onTick(now);
    }
  }
  if (!anyActive) {
    stopInterval();
  }
}

function syncInterval(): void {
  if (hasActiveTicker()) {
    if (intervalId === null) {
      intervalId = setInterval(handleTick, 1000);
    }
  } else {
    stopInterval();
  }
}

function handleVisibilityChange(): void {
  if (isDocumentHidden()) {
    stopInterval();
    for (const sub of subscribers) {
      sub.onHide?.();
    }
    return;
  }
  const now = Date.now();
  for (const sub of subscribers) {
    sub.onWake(now);
  }
  syncInterval();
}

function bindVisibility(): void {
  if (visibilityBound || typeof document === "undefined") return;
  document.addEventListener("visibilitychange", handleVisibilityChange, {
    passive: true,
  });
  visibilityBound = true;
}

function unbindVisibility(): void {
  if (!visibilityBound || typeof document === "undefined") return;
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  visibilityBound = false;
}

export function subscribeClock(subscriber: ClockSubscriber): () => void {
  subscribers.add(subscriber);
  bindVisibility();
  syncInterval();

  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0) {
      stopInterval();
      unbindVisibility();
    } else {
      syncInterval();
    }
  };
}

export function updateClockState(): void {
  syncInterval();
}

export function getClockDebugState(): {
  subscriberCount: number;
  running: boolean;
  visibilityBound: boolean;
} {
  return {
    subscriberCount: subscribers.size,
    running: intervalId !== null,
    visibilityBound,
  };
}
