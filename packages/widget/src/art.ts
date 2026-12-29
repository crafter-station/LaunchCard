import type { CardTheme, LaunchPhase } from "@launch-card/core";

export type Shape = [
  tag: string,
  attrs: Record<string, string | number>,
  children?: Shape[] | string,
];

export const ART_WIDTH = 360;
export const ART_HEIGHT = 180;

/** Minimal themes let the artwork fill the card behind the text. */
export const POSTER_THEMES: readonly CardTheme[] = [
  "crafter",
  "grain",
  "halftone",
  "mono",
  "bitmap",
];

const DEFAULT_ACCENTS: Partial<Record<CardTheme, string>> = {
  crafter: "#f4d56d",
  aurora: "#8b5cf6",
  glass: "#3b82f6",
  blueprint: "#38bdf8",
  holo: "#c084fc",
  pixel: "#facc15",
  andes: "#e0533d",
};

export function resolveAccent(
  theme: CardTheme,
  accent: string | null,
  light = false,
): string {
  return accent && /^#[0-9a-f]{6}$/i.test(accent)
    ? accent
    : (DEFAULT_ACCENTS[theme] ?? (light ? "#0a0a0a" : "#fafafa"));
}

const channels = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

export function mix(from: string, to: string, amount: number) {
  const target = channels(to);
  return `#${channels(from)
    .map((value, index) =>
      Math.round(value + ((target[index] ?? 0) - value) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export function readableOn(hex: string) {
  const [r = 0, g = 0, b = 0] = channels(hex).map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#0a0a0a" : "#ffffff";
}

function rotateHue(hex: string, degrees: number) {
  const [r = 0, g = 0, b = 0] = channels(hex).map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const light = (max + min) / 2;
  const saturation = Math.max(
    0.55,
    delta ? delta / (1 - Math.abs(2 * light - 1)) : 0,
  );
  const sector = !delta
    ? 4
    : max === r
      ? (g - b) / delta
      : max === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4;
  const hue = (sector * 60 + degrees + 720) % 360;
  const level = Math.min(0.65, Math.max(0.45, light));
  const reach = saturation * Math.min(level, 1 - level);
  return `#${[0, 8, 4]
    .map((offset) => {
      const k = (offset + hue / 30) % 12;
      return Math.round(
        255 * (level - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))),
      )
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

function createRandom(seed: string) {
  let state = 2166136261;
  for (const char of seed) {
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Scene {
  light: boolean;
  accent: string;
  random: () => number;
  phase: LaunchPhase | null;
}

const fill = (color: string, extra: Shape[1] = {}): Shape => [
  "rect",
  { width: ART_WIDTH, height: ART_HEIGHT, fill: color, ...extra },
];

const gradient = (
  id: string,
  stops: string[],
  attrs: Shape[1] = { x2: 1, y2: 1 },
  tag = "linearGradient",
): Shape => [
  tag,
  { id, ...attrs },
  stops.map((color, index) => [
    "stop",
    { offset: index / (stops.length - 1), "stop-color": color },
  ]),
];

function stars(random: () => number, count: number, bottom = 120): Shape[] {
  return Array.from({ length: count }, () => [
    "circle",
    {
      cx: Math.round(random() * ART_WIDTH),
      cy: Math.round(random() * bottom),
      r: (0.5 + random() * 1.1).toFixed(1),
      fill: "#fff",
      opacity: (0.25 + random() * 0.7).toFixed(2),
    },
  ]);
}

function ink(
  d: string,
  color: string,
  width: number,
  extra: Shape[1] = {},
): Shape {
  return [
    "path",
    { d, stroke: color, "stroke-width": width, fill: "none", ...extra },
  ];
}

/** Crafter Station mark on a 40x40 grid: each character packs two dot sizes from 0 to 4. */
const KNOT =
  "0006dihb00007dihb000007jooonb007jooonb0001eooooonb7jooooon5008oooijoomeooniooog01jonb67joooonb67jon52oob0007ooonb0007ooa8om50001doom00001eogeog000002jom000008omeoa0000008ona00002onjn50000001joh00001jnjn500000008ooa0001jnjn500000001jog0001jnjo5000000008om0001jneoa000000001dg0002omeog000000000150008om8om50000000000001jog2on50000000000008ooa1dh001666666666cjom50667ciiiiiiiiijooog0007jooooooooooooom5001eoooooooooooooib0008ooniiiiiiiiicc66b01eonb6666666500008n52oob0000000000000eob8om500000000000008ogeog000150000000008omeoa000dh5000000002onjn5001job000000001jnjn5000eon500000001jojn50002oog00000001jojn50001eon50000001jneoa00007oog0000002omeog00001eon5000008om8om50000dooh00001eog2oob0007joonb0007ooa1jonb67joooonb67jon508oooijoomdooniooog001eooooonb1jooooon50007jooonb007jooonb000007diib00007dohb000";

function crafter({ accent, light }: Scene): Shape[] {
  const sizes = ["", "", "", ""];
  for (let index = 0; index < 1600; index += 1) {
    const pair = Number.parseInt(KNOT[index >> 1] ?? "0", 36);
    const size = index % 2 ? pair % 5 : Math.floor(pair / 5);
    if (size === 0) continue;
    const x = 66 + (index % 40) * 10;
    const y = 8 + Math.floor(index / 40) * 10;
    sizes[size - 1] += `M${x} ${y}h0`;
  }
  const color = light ? mix(accent, "#6b6448", 0.45) : accent;
  return sizes.map((d, index) =>
    ink(d, color, 2.2 + index * 2, {
      "stroke-linecap": "round",
      opacity: light ? 0.7 : 0.85,
    }),
  );
}

/** Stippled ring, drawn as three paths so thousands of grains stay cheap. */
function grain({ accent, random }: Scene): Shape[] {
  const layers = ["", "", ""];
  for (let index = 0; index < 14000; index += 1) {
    const angle = random() * Math.PI * 2;
    const spread = (random() + random() + random() - 1.5) / 1.5;
    const light = 0.5 - 0.5 * Math.cos(angle - 0.9);
    if (random() > 0.16 + light * 0.84) continue;
    const radius = 116 + spread * 58;
    const layer = Math.min(2, Math.floor(random() * 1.6 + light * 1.5));
    layers[layer] +=
      `M${(200 + Math.cos(angle) * radius).toFixed(1)} ${(168 + Math.sin(angle) * radius).toFixed(1)}h1`;
  }
  return [
    gradient(
      "a",
      [`${accent}00`, `${accent}00`, `${accent}3d`, `${accent}00`],
      { cx: 0.5, cy: 0.5, r: 0.5 },
      "radialGradient",
    ),
    ["circle", { cx: 188, cy: 160, r: 172, fill: "url(#a)" }],
    ...layers.map((d, index) =>
      ink(d, accent, 1.2, { opacity: 0.4 + index * 0.3 }),
    ),
  ];
}

function halftone({ light, random }: Scene): Shape[] {
  const color = light ? "#0a0a0a" : "#fafafa";
  const sizes = ["", "", "", "", ""];
  const turn = random() * 0.6 - 0.3;
  for (let row = 0; row < 58; row += 1) {
    for (let column = 0; column < 58; column += 1) {
      const x = column * 7 + (row % 2) * 3.5;
      const y = row * 7;
      const dx = (x - 236) / 150;
      const dy = (y - 150) / 150;
      const reach = dx * dx + dy * dy;
      if (reach > 1) continue;
      const depth = Math.sqrt(1 - reach);
      const lit = dx * (-0.5 + turn) - dy * 0.55 + depth * 0.62;
      const shade = 0.98 - Math.max(0, lit) - Math.max(0, reach - 0.8) * 1.4;
      const size = Math.min(4, Math.floor(shade * 5.4));
      if (size >= 0) sizes[size] += `M${x} ${y}h0`;
    }
  }
  return sizes.map((d, index) =>
    ink(d, color, 1.4 + index * 1.35, { "stroke-linecap": "round" }),
  );
}

function mono({ accent }: Scene): Shape[] {
  return [
    gradient(
      "a",
      [`${accent}00`, `${accent}00`, `${accent}59`, `${accent}00`],
      { cx: 0.5, cy: 0.5, r: 0.5 },
      "radialGradient",
    ),
    gradient("b", [`${accent}00`, accent, `${accent}00`], { x2: 1, y2: 0 }),
    ["circle", { cx: 200, cy: 470, r: 420, fill: "url(#a)" }],
    [
      "circle",
      {
        cx: 200,
        cy: 470,
        r: 300,
        fill: "none",
        stroke: "url(#b)",
        "stroke-width": 1.5,
      },
    ],
    ...[340, 384, 432].map(
      (r, index): Shape => [
        "circle",
        {
          cx: 200,
          cy: 470,
          r,
          fill: "none",
          stroke: accent,
          opacity: 0.16 - index * 0.04,
        },
      ],
    ),
  ];
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function bitmap({ accent, light, random }: Scene): Shape[] {
  const shift = random() * 6;
  let front = "";
  let back = "";
  for (let row = 0; row < 67; row += 1) {
    for (let column = 0; column < 67; column += 1) {
      const x = column / 67;
      const y = row / 67;
      const wave =
        0.3 +
        Math.sin(x * 5 + shift) * 0.1 +
        Math.sin(x * 11 + shift * 2) * 0.035;
      const level = y < wave ? 0 : 1.05 - (y - wave) * 2.3;
      const glow = 0.62 - Math.hypot(x - 0.72, y - 0.1) * 1.5;
      const limit = ((BAYER[(row % 4) * 4 + (column % 4)] ?? 0) + 0.5) / 16;
      if (level > limit) front += `M${column * 6} ${row * 6}h6`;
      else if (glow > limit) back += `M${column * 6} ${row * 6}h6`;
    }
  }
  return [
    ink(back, mix(accent, light ? "#ffffff" : "#000000", 0.45), 6),
    ink(front, accent, 6),
  ];
}

function aurora({ accent, random }: Scene): Shape[] {
  const colors = [
    rotateHue(accent, 70),
    rotateHue(accent, 35),
    accent,
    rotateHue(accent, -45),
  ];
  return [
    gradient("a", ["#050816", mix(accent, "#050816", 0.7)], { x2: 0, y2: 1 }),
    ...colors.map((color, index) =>
      gradient(`r${index}`, [`${color}00`, color, `${color}00`], {
        x2: 0,
        y2: 1,
      }),
    ),
    fill("url(#a)"),
    ...stars(random, 44, 150),
    ...colors.map((_, index): Shape => {
      const top = 6 + index * 22;
      const [a = 0, b = 0, c = 0] = [0, 0, 0].map(() =>
        Math.round(random() * 56 - 28),
      );
      return [
        "path",
        {
          d: `M-10 ${top + 38 + a}C80 ${top - 26 + b} 130 ${top + 78 + c} 205 ${top + 14}S320 ${top - 8 + a} 372 ${top + 36 + b}V${top + 112}C300 ${top + 74} 240 ${top + 128} 160 ${top + 88}S50 ${top + 118} -10 ${top + 96}Z`,
          fill: `url(#r${index})`,
          opacity: 0.8,
        },
      ];
    }),
    [
      "path",
      {
        d: "M0 180V150L38 128 66 146 112 108 150 142 196 120 238 148 290 112 326 138 360 122V180Z",
        fill: "#03050d",
      },
    ],
  ];
}

function glass({ accent, random }: Scene): Shape[] {
  const warm = rotateHue(accent, 55);
  const cool = rotateHue(accent, -50);
  const drift = random() * 24;
  return [
    gradient("a", [
      mix(accent, "#ffffff", 0.25),
      cool,
      mix(cool, "#0b1020", 0.55),
    ]),
    ...[warm, accent, cool].map((color, index) =>
      gradient(
        `s${index}`,
        ["#ffffff", color, mix(color, "#0b1020", 0.45)],
        { cx: 0.32, cy: 0.26, r: 0.85 },
        "radialGradient",
      ),
    ),
    fill("url(#a)"),
    ["circle", { cx: 262 + drift, cy: 42, r: 58, fill: "url(#s0)" }],
    ["circle", { cx: 118 + drift, cy: 30, r: 30, fill: "url(#s2)" }],
    ["circle", { cx: 186, cy: 128, r: 40, fill: "url(#s1)" }],
    ...[
      [150, 22, 148, 92, 10],
      [30, 54, 124, 74, -8],
    ].map(
      ([x = 0, y = 0, width = 0, height = 0, turn = 0]): Shape => [
        "g",
        { transform: `rotate(${turn} ${x + width / 2} ${y + height / 2})` },
        [
          ["rect", { x, y, width, height, rx: 16, fill: "#fff", opacity: 0.2 }],
          [
            "rect",
            {
              x,
              y,
              width,
              height,
              rx: 16,
              fill: "none",
              stroke: "#fff",
              "stroke-width": 1.4,
              opacity: 0.75,
            },
          ],
          [
            "path",
            {
              d: `M${x + 16} ${y + 20}h${width * 0.4}M${x + 16} ${y + 34}h${width * 0.62}`,
              stroke: "#fff",
              "stroke-width": 5,
              "stroke-linecap": "round",
              opacity: 0.6,
            },
          ],
        ],
      ],
    ),
  ];
}

function blueprint({ accent }: Scene): Shape[] {
  const ink = mix(accent, "#ffffff", 0.62);
  const line = (d: string, extra: Shape[1] = {}): Shape => [
    "path",
    { d, fill: "none", stroke: ink, "stroke-width": 1.4, ...extra },
  ];
  const grid = (step: number) =>
    Array.from(
      { length: Math.ceil(ART_WIDTH / step) },
      (_, i) =>
        `M${i * step} 0V180${i * step < 180 ? `M0 ${i * step}H360` : ""}`,
    ).join("");
  return [
    fill(mix(accent, "#04152f", 0.84)),
    line(grid(12), { opacity: 0.1, "stroke-width": 0.6 }),
    line(grid(60), { opacity: 0.24, "stroke-width": 0.8 }),
    [
      "g",
      { transform: "translate(212 92) rotate(64)" },
      [
        line("M0-86C24-62 30-20 24 46H-24C-30-20-24-62 0-86Z", {
          fill: mix(accent, "#04152f", 0.7),
        }),
        line("M-18-50H18M-27 0H27M-25 34H25M-14 46L-19 58H19L14 46"),
        line("M-25 8L-48 44V62L-23 46M25 8L48 44V62L23 46"),
        line("M0-98V82", { "stroke-dasharray": "9 4 2 4", opacity: 0.7 }),
        [
          "circle",
          { cy: -26, r: 11, fill: "none", stroke: ink, "stroke-width": 1.4 },
        ],
        ["circle", { cy: -26, r: 6, fill: accent }],
        line("M-10 62Q0 92 10 62", { stroke: accent, "stroke-width": 2 }),
      ],
    ],
    line("M110 20H318M110 14V26M318 14V26M334 44V146M328 44H340M328 146H340", {
      opacity: 0.75,
    }),
    ...[
      [190, 14, "24.00 h"],
      [18, 62, "FIG. 01"],
      [18, 76, "LAUNCH VEHICLE"],
    ].map(
      ([x = 0, y = 0, label = ""]): Shape => [
        "text",
        {
          x,
          y,
          fill: ink,
          "font-size": 9,
          "font-family": "ui-monospace,Menlo,Consolas,monospace",
          "letter-spacing": 1,
        },
        String(label),
      ],
    ),
  ];
}

function holo({ accent, random }: Scene): Shape[] {
  const facets: Shape[] = [];
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 6; x += 1) {
      const left = x * 60;
      const top = y * 60;
      for (const d of [
        `M${left} ${top}h60l-60 60Z`,
        `M${left + 60} ${top}v60h-60Z`,
      ]) {
        facets.push([
          "path",
          {
            d,
            fill: random() > 0.42 ? "#fff" : "#4c1d95",
            opacity: (0.04 + random() * 0.34).toFixed(2),
          },
        ]);
      }
    }
  }
  return [
    gradient("a", [
      "#8ef6e4",
      "#9db8ff",
      accent,
      "#ff9fd6",
      "#ffe29a",
      "#8ef6e4",
    ]),
    fill("url(#a)"),
    ...facets,
    [
      "path",
      {
        d: "M60 180L190 0H232L102 180ZM250 180L340 0H352L262 180Z",
        fill: "#fff",
        opacity: 0.4,
      },
    ],
    ...[
      [292, 44, 17],
      [150, 38, 9],
      [226, 118, 11],
      [44, 30, 7],
    ].map(
      ([x = 0, y = 0, s = 0]): Shape => [
        "path",
        {
          d: `M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`,
          fill: "#fff",
        },
      ],
    ),
  ];
}

const PIXEL_ROCKET = [
  "....a....",
  "...aaa...",
  "...www...",
  "..wwwww..",
  "..wbbbw..",
  "..wbbbw..",
  "..wwwww..",
  "..wwwww..",
  ".awwwwwa.",
  "aawwwwwaa",
  "a..fff..a",
  "...fyf...",
  "....f....",
];

function pixel({ accent, random, phase }: Scene): Shape[] {
  const block = (
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
  ): Shape => ["rect", { x, y, width, height, fill: color }];
  const night = "#2a1fd0";
  const colors: Record<string, string> = {
    a: accent,
    w: "#f8fafc",
    b: "#38bdf8",
    f: "#fb923c",
    y: "#fef08a",
  };
  const lift = phase === "teaser" ? 34 : 14;
  return [
    ...[0.86, 0.76, 0.64, 0.5, 0.34].map((dark, index) =>
      block(0, index * 36, 360, 36, mix(night, "#0b0720", dark)),
    ),
    ...Array.from({ length: 26 }, () => {
      const size = random() > 0.75 ? 6 : 3;
      return block(
        Math.floor(random() * 60) * 6,
        Math.floor(random() * 18) * 6,
        size,
        size,
        random() > 0.3 ? "#fff" : accent,
      );
    }),
    ...[
      [282, 24, 36, 48],
      [276, 30, 48, 36],
    ].map(([x = 0, y = 0, w = 0, h = 0]) => block(x, y, w, h, "#fde68a")),
    block(288, 36, 12, 12, "#fcd34d"),
    block(306, 54, 6, 6, "#fcd34d"),
    ...[
      [18, 60, 48, 12],
      [30, 48, 24, 12],
      [226, 96, 60, 12],
      [238, 84, 30, 12],
    ].map(([x = 0, y = 0, w = 0, h = 0]) => block(x, y, w, h, "#e2e8f0")),
    ...Array.from({ length: 30 }, (_, index) =>
      block(
        index * 12,
        156 - (random() > 0.6 ? 6 : 0),
        12,
        40,
        index % 2 ? "#15803d" : "#166534",
      ),
    ),
    ...PIXEL_ROCKET.flatMap((row, y) =>
      [...row].flatMap((code, x) => {
        const color = colors[code];
        return color ? [block(150 + x * 7, lift + y * 7, 7.4, 7.4, color)] : [];
      }),
    ),
  ];
}

function andes({ accent, random }: Scene): Shape[] {
  const sun = "#ffd27a";
  const range = (base: number, height: number, color: string): Shape => {
    let d = "M0 180";
    for (let i = 0; i <= 6; i += 1) {
      d += `L${i * 60} ${Math.round(base - (i % 2 ? height : 0) - random() * 16)}`;
    }
    return ["path", { d: `${d}V180Z`, fill: color }];
  };
  const steps = Array.from({ length: 16 }, (_, i): Shape => {
    const x = i * 24;
    return [
      "path",
      {
        d: `M${x} 180v-6h4v-5h4v-5h8v5h4v5h4v6Z`,
        fill: i % 2 ? accent : "#ffd27a",
      },
    ];
  });
  return [
    gradient(
      "a",
      [mix(rotateHue(accent, -50), "#1b0b2e", 0.45), accent, "#ffb45c"],
      { x2: 0, y2: 1 },
    ),
    fill("url(#a)"),
    ...[88, 68, 50].map(
      (r, i): Shape => [
        "circle",
        { cx: 250, cy: 74, r, fill: sun, opacity: 0.14 + i * 0.1 },
      ],
    ),
    ["circle", { cx: 250, cy: 74, r: 34, fill: "#fff1cf" }],
    range(118, 44, mix(accent, "#3a1540", 0.5)),
    [
      "path",
      { d: "M92 180L166 56 240 180Z", fill: mix(accent, "#241033", 0.72) },
    ],
    [
      "path",
      { d: "M166 56L186 90 176 86 168 98 158 87 146 90Z", fill: "#fff7e8" },
    ],
    range(148, 30, mix(accent, "#170a22", 0.84)),
    fill("#1c0d1f", { y: 160, height: 20 }),
    ...steps,
  ];
}

const SCENES: Record<CardTheme, (scene: Scene) => Shape[]> = {
  crafter,
  grain,
  halftone,
  mono,
  bitmap,
  aurora,
  glass,
  blueprint,
  holo,
  pixel,
  andes,
};

export function createArt(params: {
  theme: CardTheme;
  accent: string | null;
  seed: string;
  phase: LaunchPhase | null;
  light?: boolean;
}): Shape {
  const { theme, seed, phase, light = false } = params;
  const poster = POSTER_THEMES.includes(theme);
  return [
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: poster ? "0 0 400 400" : `0 0 ${ART_WIDTH} ${ART_HEIGHT}`,
      preserveAspectRatio: `xMidY${poster ? "Min" : theme === "andes" ? "Max" : "Mid"} slice`,
    },
    SCENES[theme]({
      accent: resolveAccent(theme, params.accent, light),
      random: createRandom(seed),
      phase,
      light,
    }),
  ];
}

const SEAL_PATH = Array.from({ length: 48 }, (_, index) => {
  const angle = (index / 48) * Math.PI * 2;
  const radius = index % 2 ? 44.5 : 49;
  return `${index ? "L" : "M"}${(50 + Math.cos(angle) * radius).toFixed(1)} ${(50 + Math.sin(angle) * radius).toFixed(1)}`;
}).join("");

export function createSeal(accent: string, top: string, bottom: string): Shape {
  const ink = readableOn(accent);
  const text = (y: number, size: number, value: string): Shape => [
    "text",
    {
      x: 50,
      y,
      "font-size": size,
      "font-weight": 800,
      "text-anchor": "middle",
      fill: ink,
    },
    value,
  ];
  return [
    "svg",
    { xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 100 100" },
    [
      gradient("sl", [
        mix(accent, "#ffffff", 0.35),
        accent,
        mix(accent, "#ffffff", 0.2),
      ]),
      [
        "path",
        {
          d: `${SEAL_PATH}Z`,
          fill: "url(#sl)",
          stroke: ink,
          "stroke-opacity": 0.25,
          "stroke-linejoin": "round",
        },
      ],
      [
        "path",
        {
          id: "sp",
          d: "M50 50m-32.500 0a32.500 32.500 0 1 1 65 0a32.500 32.500 0 1 1-65 0",
          fill: "none",
        },
      ],
      [
        "circle",
        {
          cx: 50,
          cy: 50,
          r: 28,
          fill: "none",
          stroke: ink,
          "stroke-opacity": 0.55,
          "stroke-dasharray": "1.500 2.500",
        },
      ],
      [
        "g",
        { class: "lc-ring" },
        [
          [
            "text",
            { "font-size": 8.6, "font-weight": 700, fill: ink },
            [
              [
                "textPath",
                { href: "#sp", textLength: 200 },
                "PRODUCT HUNT • LAUNCH DAY • ",
              ],
            ],
          ],
        ],
      ],
      text(bottom ? 54 : 57, bottom ? 24 : 17, top),
      ...(bottom ? [text(66, 10, bottom)] : []),
    ],
  ];
}

export function toSvgElement([tag, attrs, children]: Shape): SVGElement {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name !== "xmlns") node.setAttribute(name, String(value));
  }
  if (typeof children === "string") node.textContent = children;
  else if (children) node.append(...children.map(toSvgElement));
  return node;
}

export function toSvgText([tag, attrs, children]: Shape): string {
  const list = Object.entries(attrs)
    .map(([name, value]) => ` ${name}="${value}"`)
    .join("");
  const content =
    typeof children === "string"
      ? children
      : (children ?? []).map(toSvgText).join("");
  return `<${tag}${list}>${content}</${tag}>`;
}
