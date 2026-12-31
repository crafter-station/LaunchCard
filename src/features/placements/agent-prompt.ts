import type { CardFormat } from "@launch-card/core";
import { readmeCode, widgetCode } from "./embed-code";

const PLACES: Record<CardFormat, string> = {
  vertical: `- Formato vertical: ancho ideal de 320 a 380 px y hasta 540 px de alto.
- Si el hero tiene una columna o un espacio libre al lado del texto, va ahí, alineada con el bloque de texto.
- Si el hero es centrado, no lo rompas: ponla debajo de los botones, centrada, o al inicio de la sección siguiente.
- En móvil va debajo del texto y de los botones, a todo el ancho y con un máximo de 380 px.`,
  horizontal: `- Formato horizontal: ancho ideal de 560 a 760 px y hasta 345 px de alto. En móvil se apila sola y crece hasta unos 440 px.
- Va dentro del hero, debajo de los botones principales y alineada con el texto (centrada si el hero es centrado).
- Si con ella el botón principal queda fuera de la primera pantalla, muévela al inicio de la sección siguiente.`,
  bar: `- Formato barra: ocupa todo el ancho y mide de 60 a 135 px de alto en escritorio, y hasta 275 px en móvil.
- Va justo encima del hero, debajo del menú, dentro del mismo ancho máximo que usa el contenido.
- Si el menú es fijo, comprueba que no la tape.`,
  floating: `- Formato flotante: se fija sola abajo a la derecha, mide 320 px de ancho y el visitante puede cerrarla. No la metas en el hero.
- Pon la etiqueta al final del body. Ningún elemento padre debe tener transform, filter, perspective ni contain, porque dejaría de fijarse a la pantalla.
- Comprueba que no tape el chat, el aviso de cookies ni un botón fijo. Si choca, mueve ese otro elemento o avísame.`,
  agenda: `- Formato agenda: ancho ideal de 320 a 480 px y unos 355 px de alto con tres lanzamientos.
- Si el hero tiene una columna libre, va ahí. Si no, en una sección propia justo después del hero.
- En móvil va debajo del texto y de los botones, a todo el ancho.`,
};

function webPrompt(origin: string, key: string, format: CardFormat) {
  const isFloating = format === "floating";
  return `# Tarea: integra la Launch Card de Crafter Station en esta web

La Launch Card anuncia los próximos lanzamientos de Crafter Station en Product Hunt. Es un Web Component: los productos, las fechas y el diseño se actualizan solos, así que el código se pega una sola vez.

Código exacto:

\`\`\`html
${widgetCode(origin, key)}
\`\`\`

## 1. Antes de editar
- Lee las instrucciones del proyecto (AGENTS.md, CLAUDE.md, README) y sigue sus convenciones.
- Identifica el framework, el layout principal, el componente del hero, los puntos de quiebre y si hay una Content-Security-Policy.
- Mira el hero en escritorio y en móvil antes de decidir el lugar.
- Si es una app de escritorio (Electron, Tauri) con una ventana con permisos del sistema, no cargues el script: lee ${origin}/api/v1/placements/${key}, dibuja la card con tu propia interfaz y abre \`launch.href\` en el navegador del usuario.

## 2. Dónde va
${PLACES[format]}
- El título y el botón principal de esta web siguen siendo los protagonistas: la card acompaña, no compite.
- Ponla una sola vez por página.

## 3. Cómo integrarla
- Carga el script una sola vez, en el layout o el head, con \`type="module"\` y \`async\`. No lo descargues ni lo copies al proyecto.
- Usa la etiqueta \`<crafter-launch>\` con su cierre y sin cambiar \`placement\`.
- React o Next.js: agrega \`suppressHydrationWarning\` a la etiqueta y, con TypeScript, declara \`crafter-launch\` en \`JSX.IntrinsicElements\`. Vue: márcala en \`isCustomElement\`. Svelte y Astro: no necesitan nada más.
${isFloating ? "" : `- Envuélvela en un contenedor con \`width: 100%\` y el ancho máximo indicado. Usa los espacios y utilidades que ya tiene el proyecto.\n`}- La card trae su propio fondo, borde y sombra: no la metas dentro de otra tarjeta ni intentes cambiar su interior con CSS.
- El idioma sale del \`lang\` del html. Si esta web cambia de idioma de otra forma, pasa \`lang="es"\` o \`lang="en"\` a la etiqueta.

## 4. Cuando no hay lanzamientos
La card se oculta sola fuera de las fechas de anuncio. Es normal y pasará a menudo.
- La página debe verse terminada también sin ella: sin huecos, columnas vacías ni títulos sueltos.
${
  isFloating
    ? ""
    : `- No reserves una altura fija. Los márgenes, el gap o la columna extra solo deben existir cuando la card es visible, por ejemplo con \`.contenedor:has(crafter-launch[data-format])\`.
- Evita que el texto y los botones del hero salten cuando la card aparece.\n`
}
## 5. Seguridad y rendimiento
- Si hay CSP, agrega ${origin} solo a script-src, connect-src, img-src y font-src. En img-src agrega también https://images.lumacdn.com y https://*.public.blob.vercel-storage.com, de donde vienen portadas y logos. No uses unsafe-inline, unsafe-eval ni otros comodines.
- No agregues dependencias, cookies ni otros scripts.
- No la pongas en páginas de pago, de inicio de sesión ni con datos privados.

## 6. Comprueba
- Escritorio (1440 px), tablet (768 px) y móvil (375 px), en modo claro y oscuro si la web los tiene: sin desplazamiento horizontal y sin tapar nada.
- La consola no muestra errores y el enlace de la card funciona con el teclado.
- Si no se ve, abre ${origin}/api/v1/placements/${key}: ahí están las fechas. Para probarla visible, intercepta esa respuesta en tu herramienta de pruebas y pon \`teaserAt\` en el pasado y \`launchAt\` en el futuro. No dejes esa prueba en el código.
- Comprueba también la página con la card oculta.
- Ejecuta el linter, la revisión de tipos y el build del proyecto.

## 7. Al terminar
Cambia solo lo necesario. Dime qué archivos tocaste, dónde quedó la card y por qué, y qué comprobaste. No hagas commit, push ni despliegue sin preguntarme.
`;
}

function readmePrompt(origin: string, key: string, format: CardFormat) {
  return `# Tarea: agrega la Launch Card de Crafter Station al README

Es una imagen que anuncia los próximos lanzamientos de Crafter Station en Product Hunt. Se actualiza sola, así que se pega una sola vez.

Código exacto:

\`\`\`html
${readmeCode(origin, key, format)}
\`\`\`

## Dónde va
- Debajo del título, la descripción corta y las insignias, y antes de la primera sección. No la pongas por encima del nombre del proyecto.
- Si el encabezado del README está centrado, céntrala también con \`<p align="center">\`. Si no, déjala a la izquierda.
- Deja una línea en blanco antes y después.

## Reglas
- Usa la dirección tal cual: no descargues la imagen ni la subas al repositorio, porque dejaría de actualizarse.
- Conserva el enlace y el texto alternativo. El ancho puede bajar si el README usa imágenes más pequeñas.
- Si hay README en varios idiomas, agrega \`?lang=es\` o \`?lang=en\` al final de la dirección de la imagen.
- Para que un producto en anuncio aparezca antes que uno ya lanzado, agrega \`phase=teaser\` a las dos direcciones, la del enlace y la de la imagen. Hazlo solo si te lo pido.
- No cambies nada más del README.

## Al terminar
Revisa la vista previa en modo claro y oscuro, y dime qué archivo tocaste. GitHub puede tardar unos minutos en mostrar cambios de la imagen. No hagas commit ni push sin preguntarme.
`;
}

export const EMBED_TARGETS = ["web", "readme"] as const;
export type EmbedTarget = (typeof EMBED_TARGETS)[number];

/** The full guide that a coding agent reads from its public address. */
export function agentGuide(
  target: EmbedTarget,
  origin: string,
  key: string,
  format: CardFormat,
) {
  return target === "readme"
    ? readmePrompt(origin, key, format)
    : webPrompt(origin, key, format);
}

/** What the panel copies: short, and always leading to the current guide. */
export function agentPrompt(target: EmbedTarget, origin: string, key: string) {
  const place = target === "readme" ? "el README" : "esta web";
  return `Integra la Launch Card de Crafter Station en ${place}. Lee estas instrucciones completas y síguelas:

${origin}/agents/${key}/${target}.md

Si no puedes abrir el enlace, dímelo y no cambies nada.`;
}
