export function widgetCode(origin: string, key: string) {
  return `<script type="module" async src="${origin}/v1.js"></script>
<crafter-launch placement="${key}"></crafter-launch>`;
}

export function readmeCode(origin: string, key: string) {
  return `<a href="${origin}/go/${key}"><img src="${origin}/card/${key}.png" width="480" alt="Crafter Station launch" /></a>`;
}
