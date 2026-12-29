# Guía de configuración

Pasos para dejar Launch Card funcionando en Neon, Google, GitHub y Vercel. Sigue el orden, porque cada paso usa datos del anterior.

> **Seguridad:** ninguna clave va en el chat, en `comunication.md`, en capturas ni en Git. Solo en tu archivo `.env` y en Vercel. Si una se filtra, genera otra de inmediato y elimina la anterior.

## 0. Antes de empezar

- [ ] Acceso a Neon, Vercel y GitHub de Crafter Station, con verificación en dos pasos activada.
- [ ] Una cuenta de Google que administre el proyecto. Mejor una de la comunidad que una personal.
- [ ] Bun instalado y las dependencias listas: `bun install`.
- [ ] Copia el archivo de ejemplo: `Copy-Item .env.example .env`

Git ya ignora `.env`. Compruébalo con `git check-ignore .env`: debe responder `.env`.

## 1. Neon: base de datos (se crea desde Vercel)

La organización de Neon de Crafter Station está administrada por Vercel. Por eso el botón **New project** de Neon aparece bloqueado, con el aviso "use the Neon Postgres integration in Vercel". Es normal: la base se crea en Vercel y después se usa en Neon.

### Crear la base

1. Entra a <https://vercel.com>, elige el equipo de **Crafter Station** y abre **Storage**.
2. Pulsa **Create Database** y elige **Neon**. La integración ya está instalada, porque otros proyectos del equipo la usan.
3. Completa la configuración:

| Opción | Valor |
| --- | --- |
| Region | **US East (N. Virginia)**, igual que los otros proyectos y las funciones de Vercel |
| Auth | **Desactivado**: usamos nuestro propio Better Auth |
| Realtime | Desactivado |
| Plan | El que ya usa el equipo. No lo cambies: se aplica a **todas** sus bases |
| Resource Name | `launch-card` |

4. Pulsa **Create**. Si te ofrece conectar un proyecto, sáltalo: se hace en el paso 6.

### Crear la rama para trabajar en local

1. Vuelve a <https://console.neon.tech>. Ahora aparecerá el proyecto `launch-card`: ábrelo.
2. La rama que ya existe es **producción**. En **Branches**, pulsa **Create branch** y crea `development` a partir de ella.
3. Con la rama `development` seleccionada, pulsa **Connect** y copia dos cadenas de conexión en tu `.env`:

| Variable | Opción "Connection pooling" | Cómo reconocerla | Uso |
| --- | --- | --- | --- |
| `DATABASE_URL` | Activada | El host contiene `-pooler` | La aplicación |
| `DATABASE_URL_UNPOOLED` | Desactivada | El host no contiene `-pooler` | Las migraciones |

**Seguridad:** no uses la rama de producción en tu PC. Así un error local nunca toca datos reales. Tampoco abras ni modifiques los otros proyectos de la lista (`muelle`, `crafter-rsi`, etc.).

**Cuidado al borrar:** eliminar la base desde Vercel borra también el proyecto de Neon con sus datos, y desinstalar la integración borraría las bases de **todos** los proyectos del equipo.

## 2. Clave de Better Auth

Genera una clave aleatoria:

```powershell
bun -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Pégala en `BETTER_AUTH_SECRET`. Genera **otra distinta** para producción y guárdala para el paso 6.

En local, `BETTER_AUTH_URL` se queda en `http://localhost:4330`.

## 3. GitHub: inicio de sesión (opcional)

Mientras falten estas claves, el login muestra solo Google. Al agregarlas aparece el botón de GitHub.

Una OAuth App de GitHub se usa con una sola dirección, así que crea **dos**: una local y otra de producción.

1. Entra a <https://github.com/organizations/crafter-station/settings/applications> y pulsa **New OAuth App**. Necesitas ser propietario de la organización.
2. Completa los datos:

| Campo | App local | App de producción |
| --- | --- | --- |
| Application name | `Launch Card (local)` | `Launch Card` |
| Homepage URL | `http://localhost:4330` | `https://launchcard.crafter.run` |
| Authorization callback URL | `http://localhost:4330/api/auth/callback/github` | `https://launchcard.crafter.run/api/auth/callback/github` |

3. Deja **Enable Device Flow** desactivado.
4. Pulsa **Generate a new client secret** y cópialo: solo se muestra una vez.
5. Pega los datos de la app local en `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET`. Guarda los de producción para el paso 6.

## 4. Google: inicio de sesión

1. Entra a <https://console.cloud.google.com> y crea el proyecto `launch-card`.
2. Abre **Google Auth Platform** y completa la configuración inicial:
   - **App name:** `Launch Card`
   - **User support email:** un correo del equipo
   - **Audience:** `External`
3. En **Data Access** no agregues permisos. Solo usamos los básicos: `openid`, `email` y `profile`.
4. En **Audience**, agrega como **Test users** los correos del Core team. Para producción pulsa **Publish app**; nuestra propia lista seguirá decidiendo quién entra.
5. En **Clients**, crea un cliente de tipo **Web application** con estas dos direcciones en **Authorized redirect URIs**:
   - `http://localhost:4330/api/auth/callback/google`
   - `https://launchcard.crafter.run/api/auth/callback/google`
6. **Authorized JavaScript origins** debe quedar sin filas: el inicio de sesión ocurre en el servidor. Si aparece una fila `URI 1` vacía, elimínala con el botón de quitar fila; no la guardes vacía.
7. Deja desactivada la opción **Use this client for an AI agent**.
8. Pega sus datos en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. Son los mismos en local y en producción.

### Traducción automática (opcional)

Traduce al inglés la frase corta de cada lanzamiento. Sin esta clave todo funciona igual: escribes el inglés a mano o la card usa la frase en español.

Usa Gemini 3.5 Flash-Lite, que tiene un nivel **gratuito**. No actives la facturación en ese proyecto de Google: así nunca puede cobrar, y si se agota el límite solo deja de traducir.

1. Entra a <https://aistudio.google.com/apikey> y pulsa **Create API key**.
2. Pégala en `.env` como `GEMINI_API_KEY` y reinicia `bun run dev`.
3. En Vercel, agrégala como `GEMINI_API_KEY`, solo para Production y marcada como sensible.

En el nivel gratuito, Google puede usar los textos enviados para mejorar sus productos. Aquí solo se envía la frase corta, que es texto público de marketing.

## 5. Base local y primer acceso

1. En `.env`, escribe en `CORE_TEAM_BOOTSTRAP_EMAILS` los correos permitidos, separados por comas. Deben ser los **correos principales y verificados** de sus cuentas de Google o GitHub.
2. Crea las tablas y carga la lista de correos y los 7 lanzamientos del calendario, como borradores:

```powershell
bun run db:migrate
bun run db:seed
```

3. Inicia la aplicación con `bun run dev` y abre <http://localhost:4330/login>.
4. Comprueba:
   - [ ] <http://localhost:4330/api/auth/ok> responde `{"ok":true}`.
   - [ ] <http://localhost:4330/api/health> responde `"database":"ok"`.
   - [ ] Entras con Google y con GitHub.
   - [ ] Una cuenta que no está en la lista vuelve al login con un aviso.

## 6. Vercel: producción

1. Inicia sesión una vez en tu PC con `bunx vercel login`.
2. Vincula la carpeta al equipo de Crafter Station: `bunx vercel link`. Crea el proyecto `launch-card` sin desplegarlo.
3. Agrega estas variables solo para **Production**, como sensibles:

| Variable | Valor |
| --- | --- |
| `BETTER_AUTH_SECRET` | Una clave nueva, distinta de la local |
| `BETTER_AUTH_URL` | `https://launchcard.crafter.run` |
| `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` | Los mismos de tu `.env` |
| `CORE_TEAM_BOOTSTRAP_EMAILS` | Los correos iniciales, separados por comas |
| `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET` | App de producción, cuando exista |
| `GEMINI_API_KEY` | Opcional, para la traducción automática |

4. En **Storage → launch-card → Connect to Project**, elige el proyecto. Marca **solo Production**, no crees ramas por despliegue, deja vacío "Connection Name" y mantén **Sensitive**. Vercel agrega `DATABASE_URL` y `DATABASE_URL_UNPOOLED`.
5. En **Settings → Git**, conecta `crafter-station/LaunchCard`. Desde entonces, cada push a `main` se publica solo.

**Tablas y datos iniciales:** no hay que ejecutar nada. Cada despliegue de producción aplica las migraciones pendientes. La lista de correos y los 7 lanzamientos solo se cargan si sus tablas están vacías, así que nunca vuelve a entrar alguien que quitaste. Si una migración falla, el despliegue se detiene y sigue activa la versión anterior.

Las vistas previas de otras ramas no tendrán base de datos ni inicio de sesión. Es intencional: así el código sin revisar nunca toca producción.

## 7. Dominio

1. En Vercel, abre **Settings → Domains** y agrega `launchcard.crafter.run`.
2. Vercel mostrará el registro DNS exacto. Cópialo tal cual en el proveedor que administra `crafter.run`.
3. Espera a que Vercel lo marque como válido. El certificado HTTPS se crea solo.

## 8. Protección en Vercel

1. **Settings → Deployment Protection:** activa la protección de las vistas previas. Producción debe quedar pública, porque el widget la usa desde otras webs.
2. **Firewall → Rules:** crea estas reglas por IP. Empieza con la acción **Log** durante unos días y luego cambia a **Rate Limit**.

| Regla | Condición | Límite inicial |
| --- | --- | --- |
| Eventos | Ruta `/api/v1/events` y método `POST` | 60 por minuto |
| Clics | Ruta que empieza con `/go/` | 60 por minuto |
| Login | Ruta que empieza con `/api/auth/`, o `/login` con `POST` | 20 por minuto |

Las reglas disponibles dependen del plan. Si solo puedes crear una, elige la de eventos.

3. **Settings → Billing:** define un límite de gasto si el plan lo permite.

## 9. GitHub: protección del repositorio

El repositorio es público, así que en **Settings** del repositorio:

- [ ] **Advanced Security:** activa Secret scanning, Push protection y Dependabot alerts.
- [ ] **Rules → Rulesets:** protege `main`: exige pull request, que pase la verificación `verify` y bloquea los force push.
- [ ] **Actions → General:** permisos de solo lectura por defecto.

## 10. Comprobación final

- [ ] `https://launchcard.crafter.run/api/health` responde `{"runtime":"bun","database":"ok"}`.
- [ ] `https://launchcard.crafter.run/api/auth/ok` responde `{"ok":true}`.
- [ ] `/dashboard` sin sesión lleva a `/login`.
- [ ] `curl.exe -I https://launchcard.crafter.run/v1.js` muestra `access-control-allow-origin: *`. Sin esa línea, la card no aparece en otras webs.
- [ ] Entra un miembro y se rechaza una cuenta ajena.

## Problemas frecuentes

| Mensaje | Causa probable |
| --- | --- |
| `redirect_uri_mismatch` (Google) | La dirección registrada no es idéntica: revisa `http` o `https`, puerto y barra final |
| `redirect_uri is not associated with this application` (GitHub) | Usas la app local en producción, o al revés |
| "Tu correo no está en la lista" | No es el correo principal de esa cuenta, o falta ejecutar `bun run db:seed` |
| `DATABASE_URL_UNPOOLED is required` | Falta esa variable en `.env` |
| `"database":"unavailable"` | Falta conectar la base o volver a desplegar, la cadena es incorrecta, o Neon suspendió la base por límite del plan |
| No puedo pulsar **New project** en Neon | Es normal: la organización la administra Vercel. Sigue el paso 1 |