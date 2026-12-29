export const BACKGROUNDS = [
  { id: "silk", label: "Seda" },
  { id: "dunes", label: "Dunas" },
  { id: "light-trails", label: "Estelas de luz" },
  { id: "motion", label: "Movimiento" },
  { id: "fox", label: "Zorro" },
  { id: "cat-sunset", label: "Gato al atardecer" },
  { id: "cat-streetlight", label: "Gato en el farol" },
  { id: "cat-flowers", label: "Gato entre flores" },
  { id: "camera", label: "Cámara" },
  { id: "forest", label: "Bosque" },
] as const;

export const backgroundUrl = (id: string) => `/backgrounds/${id}.webp`;

const URLS = new Set(BACKGROUNDS.map(({ id }) => backgroundUrl(id)));
export const isBackgroundUrl = (value: string) => URLS.has(value);
