# Launch Card: plan del proyecto

Widget embebible que muestra los próximos lanzamientos de Crafter Station en Product Hunt dentro de webs, READMEs y apps de escritorio que ya tienen usuarios.

- **Dominio:** `launchcard.crafter.run`
- **Despliegue:** Vercel y Neon, en las cuentas de Crafter Station
- **Primer sitio con la card:** Petdex
- **Fecha límite:** en producción antes del 3 de febrero de 2027, cuando empieza el teaser del primer lanzamiento
- **Estado:** fase 0 lista en local; falta comprobarla en Vercel
- **Versiones consultadas en npm:** 28 de diciembre de 2026

## 1. Cómo funciona

1. El Core team registra un lanzamiento y lo programa desde el panel.
2. El Core team registra cada lugar donde irá la card (un _placement_) y entrega su código al maintainer.
3. El maintainer pega el código **una sola vez**.
4. La card muestra sola el lanzamiento que corresponde. Para el siguiente, nadie vuelve a tocar esa web.

Esa es la mejora principal frente a la DevCard de daily.dev, que es una imagen fija de un perfil. Aquí la card es interactiva, cambia de estado con la fecha y se administra de forma central.

### Un código para todos los lanzamientos

Recomiendo reutilizar siempre el mismo código. Cada placement tiene un modo que se cambia **desde el panel**, sin que el maintainer edite su web:

| Modo                 | Qué muestra                                   | Cuándo usarlo                                   |
| -------------------- | --------------------------------------------- | ----------------------------------------------- |
| `auto` (por defecto) | El lanzamiento vigente y luego los siguientes | Casi siempre                                    |
| `selected`           | Solo los lanzamientos elegidos                | Un maintainer quiere apoyar a ciertos productos |

Con el calendario actual son 7 lanzamientos: con `auto`, Petdex pega el código una vez en lugar de siete.

### Alcance

- Incluye: panel administrativo, widget, imagen PNG, API JSON y métricas.
- No incluye: landing, registro público ni roles distintos. `/` redirige al panel o al login.
- Idiomas: panel solo en español; cards en español e inglés.

## 2. Formas de integración

### Web: Web Component (opción principal)

```html
<script type="module" async src="https://launchcard.crafter.run/v1.js"></script>
<crafter-launch placement="PUBLIC_KEY"></crafter-launch>
```

- Funciona en HTML, React, Vue, Astro, WordPress, etc.
- El Shadow DOM evita que el CSS del sitio y el de la card se mezclen.
- Es mejor que un iframe: se adapta al tamaño, pesa menos y permite el formato flotante.
- El atributo opcional `lang="es"` o `lang="en"` fuerza el idioma.

### README, email o webs sin JavaScript: PNG con enlace

```html
<a href="https://launchcard.crafter.run/go/PUBLIC_KEY">
  <img src="https://launchcard.crafter.run/card/PUBLIC_KEY.png?lang=en" width="420" alt="Next launch by Crafter Station">
</a>
```

PNG y no SVG, porque muchos clientes de correo bloquean SVG. GitHub guarda las imágenes en su propia caché, así que un cambio puede tardar en verse ahí.

### Apps de escritorio: API JSON

`GET /api/v1/placements/PUBLIC_KEY`

La app dibuja la card con su propia UI y abre el enlace en el navegador del sistema. No se recomienda cargar el script remoto en una ventana Tauri o Electron con permisos nativos: un script externo tendría acceso a más de lo necesario. [Muelle](https://github.com/crafter-station/Muelle), que es una app de Windows en Rust, es una buena candidata después de Petdex.

## 3. Tecnologías

| Área                                      | Elección                  | Versión        | Motivo                                             |
| ----------------------------------------- | ------------------------- | -------------- | -------------------------------------------------- |
| Runtime, paquetes, scripts, tests, bundle | Bun                       | 1.5            | Una sola herramienta en todo el proyecto           |
| Web, API y panel                          | Astro + `@astrojs/vercel` | 7.5 / 12.0     | Panel, API e imágenes en un despliegue             |
| Partes interactivas                       | React + `@astrojs/react`  | 19.3 / 7.1     | Lo requiere shadcn                                 |
| Estilos                                   | Tailwind CSS              | 4.3            | Tokens propios en modo oscuro                      |
| Componentes                               | shadcn/ui                 | CLI 4.24       | Código propio y editable                           |
| Iconos                                    | `@iconify/tailwind4`      | 1.2            | Iconos en el build, sin pedirlos a una API externa |
| Autenticación                             | Better Auth               | 1.7            | Ver decisión abajo                                 |
| Base de datos                             | Neon Postgres             | serverless 1.2 | Requisito del proyecto                             |
| ORM y migraciones                         | Drizzle ORM + Kit         | 0.45 / 0.31    | SQL tipado y migraciones versionadas               |
| Imágenes subidas                          | Vercel Blob               | 3.0            | Integrado con el despliegue                        |
| PNG de las cards                          | Takumi                    | 2.24           | Motor en Rust, sin navegador headless              |
| Validación                                | Zod                       | 4.6            | Entradas del panel y de la API                     |
| Calidad                                   | Biome                     | 2.6            | Formato y lint; también lo usa Petdex              |
| Tests E2E                                 | Playwright                | 1.66           | Probar el widget en páginas reales                 |
| Tipos                                     | TypeScript                | 6.x            | Ver nota abajo                                     |

### Decisiones

- **Better Auth propio, no Neon Auth.** Neon Auth ya es Better Auth administrado, pero [no admite hooks ni plugins propios](https://neon.com/faqs/managed-better-auth-vs-self-hosting-better-auth). Necesitamos un hook para bloquear correos fuera de la lista. Los usuarios se guardan igualmente en nuestra base de Neon.
- **Bun en todo, también en producción.** El adaptador de Astro genera funciones `bun1.x` cuando el build corre con Bun. El [runtime de Bun en Vercel](https://vercel.com/docs/functions/runtimes/bun) está en beta y `1.x` equivale hoy a 1.3.14, así que el código no usará nada exclusivo de versiones posteriores. Node.js queda solo como respaldo.
- **Dependencias dentro del bundle.** El adaptador copia la variante `node` de cada paquete, pero Bun busca la variante `bun` y la función fallaba al arrancar. Por eso se empaqueta todo salvo los módulos nativos, y `bun run smoke` lo verifica en CI.
- **TypeScript 6 y no 7.** `@astrojs/check` 0.9 solo acepta TypeScript 5 o 6. Se sube a 7 cuando lo permita.
- **Rust solo mediante Takumi.** Un servicio propio en Rust agregaría otro despliegue sin un beneficio claro.
- **Widget en TypeScript puro.** Sin React ni Lit. Límite: 15 KB gzip, con temas y adornos incluidos.

## 4. Acceso

- Login solo con Google y GitHub, sin contraseñas.
- Un único rol, **Core team**, con los mismos privilegios para todos. No hace falta un sistema de roles: estar en la lista es el permiso.
- La lista vive en la tabla `core_team_members` y se edita desde el panel.
- Los primeros correos se cargan con la variable `CORE_TEAM_BOOTSTRAP_EMAILS`. Tu correo irá ahí y no en el repositorio, por si el código es público.
- El correo se compara en minúsculas y debe estar verificado por el proveedor.
- La lista se revisa al crear el usuario, al iniciar sesión **y en cada petición**. Quitar a alguien le corta el acceso de inmediato.
- Nadie puede eliminarse a sí mismo, para no dejar el panel sin acceso.

## 5. Reglas de los lanzamientos

### Estados

| Estado | Cuándo                | Texto en la card                            |
| ------ | --------------------- | ------------------------------------------- |
| Teaser | Antes del lanzamiento | "Mañana en Product Hunt" + cuenta regresiva |
| Live   | Día del lanzamiento   | "En vivo en Product Hunt"                   |
| Recap  | Después               | "Ya lanzado en Product Hunt"                |
| Oculta | Sin lanzamientos      | No se muestra nada                          |

El estado se calcula con las fechas, sin tareas programadas. El JSON incluye las fechas y el widget cambia solo de estado, aunque la respuesta venga de caché.

### Valores por defecto (configurables)

| Ajuste                       | Defecto    | Dónde se cambia                            |
| ---------------------------- | ---------- | ------------------------------------------ |
| Anticipación                 | 3 días     | Global y por lanzamiento                   |
| Duración en vivo             | 24 horas   | Global                                     |
| Recap                        | 24 horas   | Global y por lanzamiento; `0` lo desactiva |
| Modo con varios lanzamientos | Carrusel   | Global                                     |
| Tiempo por card              | 8 segundos | Global                                     |

Tres días dan visibilidad sin que los usuarios se acostumbren a la card y la ignoren. Las fechas se guardan en UTC. El panel muestra hora de Perú y del Pacífico, porque el día de Product Hunt comienza a las 12:01 a. m. del Pacífico.

### Lanzamientos en días seguidos

El calendario tiene fines de semana con un producto el sábado y otro el domingo. El sábado, el primero está en vivo y el segundo ya es teaser. La card principal muestra el que está en vivo y una línea discreta anuncia el siguiente: "Mañana: openhero". Se puede desactivar por placement.

### Dos o más lanzamientos el mismo día

**Recomendado: carrusel equitativo.** Cada visita empieza por un producto al azar, así ninguno queda siempre segundo. Tiene puntos de navegación, se pausa con el cursor o el foco y no avanza solo si el usuario pidió menos movimiento.

Modos configurables:

- `carousel`: rotan dentro de la card (por defecto).
- `time_slots`: un producto por hora, por turnos.
- `priority`: solo el de mayor prioridad.

El PNG no puede rotar, así que con `carousel` usa turnos por hora. Un lanzamiento en vivo siempre gana a un teaser, y un teaser a un recap.

## 6. Diseño y personalización

**Idea visual:** minimalista por estructura y llamativa por un solo detalle. Poco texto, mucho espacio, una portada fuerte y un único adorno animado a la vez.

### Formatos

| Formato    | Uso                                           |
| ---------- | --------------------------------------------- |
| Vertical   | Barra lateral o sección destacada             |
| Horizontal | Dentro del contenido o README                 |
| Barra      | Franja superior, con botón de cerrar          |
| Flotante   | Esquina de la pantalla, con botón de cerrar   |
| Agenda     | Línea de tiempo con los próximos lanzamientos |

La **agenda** es la versión mejorada del calendario: fecha grande, logo, nombre y estado de cada producto, con el próximo resaltado. El mes completo se entiende de un vistazo.

### Temas

| Tema      | Estilo                                                               |
| --------- | -------------------------------------------------------------------- |
| Mono      | Negro, blanco y bordes finos, estilo Vercel (por defecto)            |
| Aurora    | Degradado suave con el color del producto                            |
| Glass     | Vidrio translúcido sobre la portada                                  |
| Blueprint | Cuadrícula técnica y cruces en las esquinas                          |
| Holo      | Reflejo holográfico que sigue al cursor                              |
| Pixel     | Bordes y tipografía pixelados, pensado para Petdex                   |
| Andes     | Patrones geométricos andinos, la identidad propia de Crafter Station |

Todos tienen versión clara y oscura, o siguen la del sistema.

### Adornos

- **Fondo:** cuadrícula, puntos, ruido o ninguno.
- **Borde:** fino, luz que lo recorre o degradado.
- **Cursor:** foco de luz, inclinación 3D leve o ninguno.
- **Momento especial:** los dígitos de la cuenta regresiva giran, y al llegar a cero hay un destello breve, una sola vez.

Con `prefers-reduced-motion` todo queda quieto. En el PNG se usa la versión estática del tema.

### Otros ajustes

- Color de acento, radio de bordes, portada y cuenta regresiva.
- Modo `auto` o `selected`, y línea del siguiente lanzamiento.
- Idioma automático, español o inglés. En automático se usa el atributo `lang`, luego el idioma de la página, el del navegador y por último inglés.

Todo se ve en vivo en el editor, con el widget real. Cada lanzamiento necesita tagline en ambos idiomas para publicarse.

### Marca y logos

- La card muestra por defecto el logo oficial de Crafter Station, en `public/brand/`, en versión clara y oscura. Según su [guía de marca](https://crafter.run/en/brand): el símbolo solo va cuando el nombre aparece cerca (cards pequeñas y barra), el logo horizontal en franjas de una línea y el logo apilado, que es el principal, en la agenda y el panel.
- En `/settings` se cambia el logo, el texto y el enlace; en cada placement se puede ocultar.
- **Autocompletado de productos:** al pegar la URL, el panel propone nombre, descripción, logo y portada a partir de los metadatos de esa web. El Core team siempre revisa antes de guardar.

## 7. Panel administrativo

UI en español, solo modo oscuro, estilo Vercel: fondo negro, bordes de 1 px, fuente Geist, mucho espacio y poco color.

| Ruta          | Contenido                                                   |
| ------------- | ----------------------------------------------------------- |
| `/login`      | Google y GitHub                                             |
| `/dashboard`  | Lanzamiento actual, próximos y resultados                   |
| `/launches`   | Calendario mensual y lista; crear, editar, duplicar, pausar |
| `/placements` | Lista, personalizar, copiar código                          |
| `/analytics`  | Impresiones, clics y CTR                                    |
| `/team`       | Lista del Core team                                         |
| `/settings`   | Valores globales y pausa general                            |

Las rutas van en inglés, como el código; los textos visibles, en español.

## 8. Datos

- **Tablas de Better Auth:** `user`, `session`, `account`, `verification`.
- **`core_team_members`:** `email`, `added_by`, `created_at`.
- **`launches`:** `slug`, `name`, `logo_url`, `cover_url`, `accent_color`, `website_url`, `teaser_url`, `product_hunt_url`, `launch_at`, `event_at`, `event_url`, `teaser_days`, `recap_hours`, `priority`, `status` (`draft`, `published`, `paused`), `created_by`.
- **`launch_translations`:** `launch_id`, `locale`, `tagline`, `description`.
- **`placements`:** `public_key`, `name`, `url`, `kind` (`web`, `readme`, `desktop`), `mode` (`auto`, `selected`), `locale`, `style` (JSON validado), `show_brand`, `is_active`.
- **`placement_launches`:** los lanzamientos elegidos cuando el modo es `selected`.
- **`launch_placement_exclusions`:** evita, por ejemplo, que un producto se anuncie en su propia web.
- **`metrics_daily`:** `day`, `launch_id`, `placement_id`, `impressions`, `clicks`.
- **`settings`:** una sola fila con los valores globales y la marca.

`teaser_url` existe porque la página final de Product Hunt puede no estar disponible antes del lanzamiento. `event_at` y `event_url` guardan la reunión de lanzamiento, que no siempre coincide con la hora de publicación.

## 9. Endpoints públicos

| Endpoint                      | Uso                               | Caché        |
| ----------------------------- | --------------------------------- | ------------ |
| `GET /v1.js`                  | Widget, versión mayor estable     | 1 hora       |
| `GET /v1.x.y.js`              | Versión exacta, para usar con SRI | Permanente   |
| `GET /api/v1/placements/:key` | Datos de la card                  | 60 s en CDN  |
| `GET /card/:key.png`          | Imagen                            | 5 min en CDN |
| `GET /go/:key/:launch?`       | Cuenta el clic y redirige con UTM | Sin caché    |
| `POST /api/v1/events`         | Impresiones                       | Sin caché    |

Al publicar o pausar se invalida la caché por etiqueta. Se usa `cacheVercel()`, el proveedor del adaptador de Astro. Es experimental, así que la invalidación se comprueba en Vercel antes de cerrar la fase 0.

## 10. Seguridad, privacidad y rendimiento

- Si nuestro servicio falla, la card se oculta y la web anfitriona sigue funcionando.
- Los textos se insertan como texto, nunca como HTML.
- `/go` solo redirige a URLs guardadas en la base; nunca acepta un destino por parámetro.
- Las URLs de lanzamiento deben ser `https`; la de Product Hunt debe ser de `producthunt.com`.
- Imágenes: PNG, JPG o WebP de hasta 4 MB, recodificadas al subir. No se aceptan SVG.
- El autocompletado solo lee páginas `https` públicas: bloquea IP privadas y redirecciones hacia ellas, con límite de tiempo y tamaño.
- Toda acción del panel verifica sesión y lista en el servidor, no solo en la página.
- Sin cookies, sin guardar IP y sin identificar visitantes.
- Impresiones: se cuentan cuando la card se ve de verdad, con muestreo del 10 % para no escribir en Neon en cada visita. El panel las muestra como estimadas.
- Límite de peticiones en `/api/v1/events` y `/go` con el firewall de Vercel. Las métricas son orientativas, no auditables.
- Se documentan los permisos CSP que necesita la web anfitriona: `script-src`, `connect-src` e `img-src`.
- Accesibilidad: teclado, foco visible, contraste automático según el acento y `prefers-reduced-motion`.
- El botón dice "Ver en Product Hunt" y no pide votos, para no arriesgar el lanzamiento.

## 11. Estructura de carpetas

Sigue la forma de [Petdex](https://github.com/crafter-station/petdex): app principal en la raíz, paquetes aparte en `packages/`, migraciones en `drizzle/`, decisiones en `docs/adr/` y configuración con Bun y Biome. A diferencia de Petdex, que agrupa casi todo en `src/lib`, aquí la lógica se separa por funcionalidad.

```text
launch-card/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── adr/
│   └── embedding.md
├── drizzle/
├── packages/
│   └── widget/
│       ├── src/
│       │   ├── element.ts
│       │   ├── render.ts
│       │   ├── carousel.ts
│       │   ├── countdown.ts
│       │   ├── themes/
│       │   ├── tracking.ts
│       │   ├── messages.ts
│       │   └── styles.css
│       ├── build.ts
│       └── package.json
├── public/
├── scripts/
│   └── seed-core-team.ts
├── src/
│   ├── actions/
│   │   └── index.ts
│   ├── components/
│   │   ├── layout/
│   │   └── ui/
│   ├── features/
│   │   ├── analytics/
│   │   ├── auth/
│   │   ├── launches/
│   │   ├── placements/
│   │   ├── settings/
│   │   └── team/
│   ├── layouts/
│   ├── lib/
│   │   ├── db/
│   │   │   ├── client.ts
│   │   │   └── schema/
│   │   ├── card-image/
│   │   └── storage.ts
│   ├── pages/
│   │   ├── api/
│   │   │   ├── auth/[...all].ts
│   │   │   └── v1/
│   │   ├── card/[key].png.ts
│   │   ├── go/[...path].ts
│   │   ├── launches/
│   │   ├── placements/
│   │   ├── analytics.astro
│   │   ├── dashboard.astro
│   │   ├── index.astro
│   │   ├── login.astro
│   │   ├── settings.astro
│   │   └── team.astro
│   ├── styles/
│   │   └── global.css
│   ├── env.d.ts
│   └── middleware.ts
├── tests/
│   ├── e2e/
│   └── fixtures/
├── .env.example
├── AGENTS.md
├── README.md
├── astro.config.ts
├── biome.json
├── bun.lock
├── components.json
├── drizzle.config.ts
├── package.json
├── plan.md
├── tsconfig.json
└── vercel.json
```

Cada carpeta de `features/` contiene sus componentes, consultas, acciones, validaciones y tests.

### Convenciones

- Código, archivos, carpetas, tablas, rutas y commits en inglés.
- Sin comentarios, salvo que expliquen un motivo que el código no puede mostrar.
- Archivos en `kebab-case`, componentes en `PascalCase`, tablas y columnas en `snake_case`.
- Tests unitarios junto al archivo: `launch-state.test.ts`.
- Commits con Conventional Commits.
- TypeScript estricto, sin `any`.

## 12. Calendario de lanzamientos

Se cargará como borradores para completar logos, textos y enlaces.

| Fecha           | Producto  | Reunión (Lima) |
| --------------- | --------- | -------------- |
| Sáb 6 feb 2027  | Distilled | 10:00          |
| Dom 7 feb 2027  | openhero  | 10:00          |
| Sáb 13 feb 2027 | Maca      | 10:00          |
| Dom 14 feb 2027 | Mdverse   | 10:00          |
| Dom 21 feb 2027 | Makeables | 10:00          |
| Sáb 27 feb 2027 | Hoja      | 10:00          |
| Dom 28 feb 2027 | GPT Chain | 10:00          |

**Confirmado:** las 10:00 son la reunión en Google Meet. Cada producto se publica en Product Hunt a las 3:01 a. m. de Lima, que en febrero son las 12:01 a. m. del Pacífico.

**Orden de trabajo:** las fases 0 a 4 y el despliegue en Petdex deben terminar antes del 3 de febrero. Si falta tiempo, se posponen los temas Holo, Pixel y Andes, la agenda y las métricas de impresiones, no el widget básico.

## 13. Fases

Cada fase empieza cuando la anterior cumple su criterio de cierre.

### Fase 0: Base y prueba técnica

- [x] Preparar Bun, Astro, Tailwind, configuración de shadcn, Biome y CI. Tú subirás el código al repositorio ya creado.
- [x] Probar en local la función compilada con Bun: página, PNG con Takumi y cabeceras de caché.
- [ ] Crear proyecto en Vercel y base en Neon, en las cuentas de Crafter Station.
- [ ] Desplegar una prueba mínima con el runtime de Bun: página de Astro, consulta a Neon, PNG con Takumi e invalidación de caché.

**Cierre:** las cuatro pruebas funcionan con Bun en Vercel, no solo en local. Si Takumi falla, se usa Satori.

### Fase 1: Acceso y diseño base

- [ ] Eliminar las rutas de prueba `/probe`.
- [ ] Esquema de autenticación y migraciones.
- [ ] Login con Google y GitHub.
- [ ] Lista del Core team y página `/team`.
- [ ] Layout oscuro, navegación y componentes base.

**Cierre:** un correo permitido entra con ambos proveedores, uno no permitido es rechazado y uno eliminado pierde el acceso al instante.

### Fase 2: Lanzamientos

- [ ] Crear, editar, duplicar, publicar y pausar.
- [ ] Textos en español e inglés.
- [ ] Subida de logo y portada, y autocompletado desde la URL.
- [ ] Vista de calendario y carga de los 7 lanzamientos como borradores.
- [ ] Ajustes globales y lógica de estados.

**Cierre:** tests de la lógica de estados en cambios de día, cambio de horario del Pacífico y lanzamientos simultáneos.

### Fase 3: Widget y API

- [ ] API JSON con caché.
- [ ] Crear el workspace `packages/widget`.
- [ ] Web Component con sus estados, formatos vertical, horizontal, barra y flotante, y tema Mono.
- [ ] Línea del siguiente lanzamiento.
- [ ] Carrusel, turnos por hora y prioridad.
- [ ] Español e inglés.
- [ ] Enlace `/go` con conteo de clics.

**Cierre:** funciona en HTML simple, en React y en una página con CSS agresivo; pesa menos de 15 KB gzip y no rompe la página si la API falla.

### Fase 4: Placements y personalización

- [ ] Crear placements, modos `auto` y `selected`, y exclusiones.
- [ ] Resto de temas, adornos y formato agenda.
- [ ] Marca de Crafter Station configurable.
- [ ] Editor con vista previa real.
- [ ] Simulador de fecha: ver la card antes, durante y después.
- [ ] Imagen PNG.
- [ ] Botones para copiar el código de web, React, README y JSON.

**Cierre:** el PNG se ve bien en un README real de GitHub y la vista previa coincide con la card publicada.

### Fase 5: Métricas

- [ ] Impresiones con muestreo.
- [ ] Página `/analytics` por lanzamiento y placement.
- [ ] Aviso de placements sin actividad reciente.

**Cierre:** los clics de prueba coinciden con el panel y los bots conocidos no se cuentan.

### Fase 6: Petdex y producción

Puede adelantarse a la fase 5 para llegar al primer lanzamiento.

- [ ] Conectar `launchcard.crafter.run` y los OAuth de producción.
- [ ] Revisión de seguridad, accesibilidad y límites de peticiones.
- [ ] Guía `docs/embedding.md`.
- [ ] Integrar la card en la web de Petdex y revisar su CSP.
- [ ] Después, sumar una app de escritorio con la API JSON.

**Cierre:** el fin de semana del 6 y 7 de febrero, la card pasa de Distilled a openhero en Petdex sin tocar su código.

## 14. Funciones propuestas

### Incluidas en las fases

- Simulador de fecha para revisar la card antes de publicar.
- Lista de verificación previa: logo, enlaces, fecha y ambos idiomas.
- Pausa general: oculta todas las cards en caso de emergencia.
- Aviso al programar dos lanzamientos el mismo día.
- Aviso si un placement dejó de recibir visitas.

### Para después de la versión 1

1. **Kit para redes:** imágenes listas para X, LinkedIn y WhatsApp con el mismo diseño. Es la que más recomiendo, porque reutiliza Takumi.
2. **Recordatorio:** botón para agregar el lanzamiento al calendario desde el teaser.
3. **Avisos en Discord:** 24 horas antes, al salir en vivo y resumen final.
4. **Insignia de resultado:** "#1 Product of the Day" en el recap.
5. **Sincronizar el calendario** de eventos para crear borradores automáticamente.
6. **Historial de cambios** del Core team.
7. **Prueba A/B** de textos o temas.
8. **Votos en vivo:** requiere permiso, porque la [API de Product Hunt](https://www.producthunt.com/v2/docs) no permite uso comercial por defecto.

## 15. Variables de entorno

```text
DATABASE_URL
BETTER_AUTH_SECRET
BETTER_AUTH_URL
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GITHUB_CLIENT_ID
GITHUB_CLIENT_SECRET
BLOB_READ_WRITE_TOKEN
CORE_TEAM_BOOTSTRAP_EMAILS
```

Los secretos se guardan en Vercel. Las migraciones de producción se ejecutan antes de cada despliegue, y las vistas previas usan una rama separada de Neon.

## 16. Lo que necesito de ti

1. **Para la fase 0:** acceso a Vercel y Neon de Crafter Station.
2. **Para la fase 1:** credenciales OAuth de Google y GitHub, y la lista completa de correos.
3. **Para la fase 2:** el enlace de cada producto.
4. **Para la fase 6:** quién administra el DNS de `muelle.run` y quién aprobará el cambio en Petdex.
