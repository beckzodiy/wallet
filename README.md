# Wallet

Cash book, accounts and staff ledger for small businesses. Next.js on Cloudflare Workers (OpenNext) with Cloudflare D1.

## Develop

```bash
npm install
npm run db:local        # create local D1 with the production schema
npm run dev             # http://localhost:3000
```

## Deploy

```bash
npx wrangler login      # or set CLOUDFLARE_API_TOKEN
npm run deploy          # builds and deploys Worker "wallet-v2" (separate from the old "wallet" Worker)
npm run deploy:inline   # same, with static files inside the script (used from cloud sessions) → wallet-v1.beckzodiy.com
```

The database (`wallet-db`, binding `DB`) already exists. `schema.sql` mirrors its schema; never run it against production.

**Push your code to GitHub after every change.** Cloudflare only keeps the built bundle, not your source.
