<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/icon-dark.svg" />
  <img src="public/brand/icon-light.svg" width="56" alt="Crafter Station" />
</picture>

# Launch Card

**One snippet that announces every upcoming [Crafter Station](https://crafter.run) launch on Product Hunt.**

[![CI](https://github.com/crafter-station/LaunchCard/actions/workflows/ci.yml/badge.svg)](https://github.com/crafter-station/LaunchCard/actions/workflows/ci.yml)

[Embedding guide](docs/embedding.md) · [Widget performance](docs/performance/widget.md) · [Server performance](docs/performance/server.md)

## Launching soon

<a href="https://launchcard.crafter.run/go/02qpH1cEWZSkjtVz?phase=teaser"><img src="https://launchcard.crafter.run/card/02qpH1cEWZSkjtVz.png?phase=teaser&lang=en" width="360" alt="Next Crafter Station launch on Product Hunt" /></a>

<sub>This card updates itself and only shows products that are being announced. Once a product launches, the next one takes its place.</sub>

</div>

## Why

Crafter Station ships many products, and each one already has an audience. Launch Card lets those products promote each other: maintainers paste the code once, and the card follows the launch calendar by itself. Nobody edits their site again for the next launch.

## Features

- **Follows the calendar.** Announcement, launch day and recap, with a live countdown. It hides itself when there is nothing to show.
- **Works anywhere.** Web component for sites, PNG for READMEs and email, JSON for desktop apps.
- **Five formats.** Vertical, horizontal, bar, floating and agenda.
- **Eleven themes.** From a quiet mono to holo, pixel and halftone, with light and dark modes.
- **English and Spanish.** It follows the language of the page that hosts it.
- **Safe to embed.** Shadow DOM isolation, no cookies and no visitor identifiers. If the service fails, the card stays hidden.
- **Accessible.** Keyboard navigation, AA contrast and support for reduced motion.

## Quick start

Ask the Core team for a placement key, then pick one option.

### Website

```html
<script type="module" async src="https://launchcard.crafter.run/v1.js"></script>
<crafter-launch placement="YOUR_PLACEMENT_KEY"></crafter-launch>
```

### GitHub README

```html
<a href="https://launchcard.crafter.run/go/YOUR_PLACEMENT_KEY">
  <img src="https://launchcard.crafter.run/card/YOUR_PLACEMENT_KEY.png" width="360" alt="Crafter Station launch" />
</a>
```

Add `?phase=teaser` to both addresses to show only products that have not launched yet, as this README does. Add `lang=es` or `lang=en` to the image to force its language.

### Desktop and native apps

```http
GET https://launchcard.crafter.run/api/v1/placements/YOUR_PLACEMENT_KEY
```

The [embedding guide](docs/embedding.md) covers React, Next.js, Astro, Vue, sizes, layout shift and Content Security Policy.

## How it works

```mermaid
flowchart LR
  signals["Crafter Signals<br/>products and dates"] -->|public feed and signed webhook| app["Launch Card<br/>cards, design, metrics"]
  app --> web["Web component"]
  app --> png["README image"]
  app --> json["JSON API"]
```

- **Products live in Crafter Signals.** They are created, edited and published there. A signed webhook brings each change right away, and the public feed is checked again when cards are viewed, at most every five minutes.
- **Cards live here.** The Core team chooses which products each card shows, its format and its theme.
- **Access is shared with crafter.run.** The panel signs in with Clerk, and Signals decides who is an active Core member.

## Tech stack

| Area                | Technology                                     |
| ------------------- | ---------------------------------------------- |
| Runtime and tooling | Bun, TypeScript, Biome                         |
| Web                 | Astro, React, Tailwind CSS, shadcn/ui, Iconify |
| Widget              | Web component without dependencies             |
| Images              | Takumi                                         |
| Data                | Neon Postgres, Drizzle ORM                     |
| Access              | Clerk, Crafter Signals                         |
| Hosting             | Vercel Functions on Bun                        |

## Project structure

```text
packages/
  core/           Contract and rules that decide which launch is shown
  widget/         The <crafter-launch> web component
src/
  components/     Panel interface
  features/       Launch sync, placements, public API, metrics, settings
  lib/            Access, database and card images
  pages/          Panel, API, card images and redirects
drizzle/          Database migrations
docs/             Embedding guide and performance notes
```

## Development

You need [Bun](https://bun.sh) and a Postgres database, such as a Neon development branch.

```sh
bun install
cp .env.example .env
bun run db:migrate
bun run dev
```

Open <http://localhost:4330>. Leave the two Clerk keys empty: the development server opens the panel without signing in. **Never point it at the production database**, because that panel can edit everything.

| Variable                                           | Needed for                         |
| -------------------------------------------------- | ---------------------------------- |
| `DATABASE_URL`                                     | The app                            |
| `DATABASE_URL_UNPOOLED`                            | Migrations                         |
| `PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Panel sign-in in production        |
| `LAUNCHCARD_PURGE_SECRET`                          | Verifying the webhook from Signals |

| Command                    | What it does                                                           |
| -------------------------- | ---------------------------------------------------------------------- |
| `bun run check`            | Formatting and lint                                                    |
| `bun run typecheck`        | Types                                                                  |
| `bun run test`             | Tests, with an in-memory Postgres                                      |
| `bun run build`            | Widget and production build                                            |
| `bun run smoke`            | Boots the compiled function outside the repository                     |
| `bun run launches:compare` | Compares the Signals feed with the database, without changing anything |

## Deployment

Every push to `main` deploys to Vercel. The build applies pending migrations first, and stops if one fails or if the Clerk keys are missing, so the previous version stays online. Check <https://launchcard.crafter.run/api/health> afterwards.

---

<div align="center">
<sub>Built by <a href="https://crafter.run">Crafter Station</a></sub>
</div>
