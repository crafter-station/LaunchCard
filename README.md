# Launch Card

Embeddable card that shows upcoming Crafter Station launches on Product Hunt. The full plan lives in [plan.md](plan.md).

<a href="https://launchcard.crafter.run/go/02qpH1cEWZSkjtVz"><img src="https://launchcard.crafter.run/card/02qpH1cEWZSkjtVz.png" width="360" alt="Crafter Station launch" /></a>

## Development

```sh
bun install
cp .env.example .env
bun run dev
```

Follow [setup.md](setup.md) to configure Neon, Google, GitHub and Vercel.

## Verification

```sh
bun run check
bun run typecheck
bun run build
bun run smoke
```

`smoke` boots the compiled Vercel function outside the repository under Bun, which catches modules missing from the bundle.

## Deployment

1. Import the repository in Vercel.
2. Add `DATABASE_URL` to the project environment variables.
3. Deploy and open `/api/health`. It must return `{"runtime":"bun","database":"ok"}`.
