# Launch Card

Embeddable card that shows upcoming Crafter Station launches on Product Hunt. Products come from Crafter Signals; this panel only manages the cards.

<a href="https://launchcard.crafter.run/go/02qpH1cEWZSkjtVz"><img src="https://launchcard.crafter.run/card/02qpH1cEWZSkjtVz.png" width="360" alt="Crafter Station launch" /></a>

## Development

```sh
bun install
cp .env.example .env
bun run dev
```

Fill in `.env` with the values of each service. Locally, leave the two Clerk keys empty: `bun run dev` opens the panel without signing in. Use a development database, because that panel can edit everything.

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
