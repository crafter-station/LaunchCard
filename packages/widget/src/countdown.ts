import type { Locale } from "@launch-card/core";

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
}

export function getCountdownParts(
  targetMs: number,
  nowMs: number,
): CountdownParts {
  const diffMs = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, totalSeconds };
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export function formatCountdown(targetMs: number, nowMs: number): string {
  const { days, hours, minutes, seconds } = getCountdownParts(targetMs, nowMs);
  if (days > 0) {
    return `${days}d ${pad2(hours)}h ${pad2(minutes)}m ${pad2(seconds)}s`;
  }
  if (hours > 0) {
    return `${pad2(hours)}h ${pad2(minutes)}m ${pad2(seconds)}s`;
  }
  return `${pad2(minutes)}m ${pad2(seconds)}s`;
}

const UNITS: Record<Locale, readonly string[]> = {
  es: ["días", "horas", "min", "seg"],
  en: ["days", "hours", "min", "sec"],
};

export function createCountdown(
  targetMs: number,
  nowMs: number,
  locale: Locale,
): HTMLElement {
  const node = document.createElement("time");
  node.className = "lc-countdown";
  for (const unit of UNITS[locale]) {
    const cell = document.createElement("span");
    const value = document.createElement("b");
    const label = document.createElement("small");
    label.textContent = unit;
    cell.append(value, label);
    node.append(cell);
  }
  updateCountdown(node, targetMs, nowMs);
  return node;
}

export function updateCountdown(
  node: HTMLElement,
  targetMs: number,
  nowMs: number,
): void {
  const { days, hours, minutes, seconds } = getCountdownParts(targetMs, nowMs);
  [days, hours, minutes, seconds].forEach((value, index) => {
    const cell = node.children[index]?.firstElementChild;
    const text = pad2(value);
    if (cell && cell.textContent !== text) cell.textContent = text;
  });
}
