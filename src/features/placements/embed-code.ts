import type { CardFormat } from "@launch-card/core";

export function widgetCode(origin: string, key: string) {
  return `<script type="module" async src="${origin}/v1.js"></script>
<crafter-launch placement="${key}"></crafter-launch>`;
}

export function readmeCode(origin: string, key: string, format: CardFormat) {
  const width = format === "horizontal" || format === "bar" ? 640 : 360;
  return `<a href="${origin}/go/${key}"><img src="${origin}/card/${key}.png" width="${width}" alt="Crafter Station launch" /></a>`;
}
