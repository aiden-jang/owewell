# owewell

[Split a bill](https://owewell.aidenjang.com) without an account. Add the people at the table,
choose who paid, add a tip and preview the message before copying it to your group chat.
Start another bill to keep the current one in the draft picker on this device.

Sign in to keep a running tab for a trip, a household or a group of friends.

- Add people by name. Share a read-only link so they can see balances and claim their spot.
- Track expenses by day, category or payer. **My activity** separates what you paid from your share.
- See who owes whom and record full or partial payments. Owewell tracks payments but never moves money.
- Preview a settled group's recap before sharing it, or print the full record and save it as a PDF.

Pending offline changes appear separately until the server confirms them.
Owewell calculates shares in integer cents and checks that group balances add up to zero.

## Run locally

Use Node.js 26 and pnpm 10.34.10 to match CI.
[package.json](package.json) lists other supported Node versions.

```sh
npm install --global pnpm@10.34.10
pnpm install --frozen-lockfile
pnpm --filter @owewell/api run db:migrate:local
```

Run these commands in separate terminals from the repository root.

```sh
pnpm run dev:api
pnpm run dev:web
```

Open [the local calculator](http://localhost:30001). Vite proxies API calls to the
[local Worker](http://localhost:34200/health). For manual sign-in, run the
[Accounts service](https://github.com/aiden-jang/auth) on port 34100 in legacy mode.
See the [session rollout guide](DEPLOY.md#app-session-rollout) for isolated sign-in,
account switching, local logout and rollback.

## Verify

```sh
pnpm --filter @owewell/web exec playwright install chromium webkit
pnpm run verify
```

The [checks](docs/quality.md) cover dependencies, source code, documentation, the production
build, tests and browser journeys. Browser tests use fake authentication and an isolated D1
database. On `main`, CI deploys the verified client and Worker after applying pending migrations.

## Development

The React client and Hono API share [wire types](packages/core) and
[split calculations](packages/shared). The Worker stores the ledger in D1.
Durable Objects notify connected clients when a group changes.

[Architecture](docs/architecture.md) · [Ledger decisions](DECISIONS.md) ·
[Database migrations](packages/api/migrations/README.md) · [Design](DESIGN.md) ·
[Analytics](docs/ANALYTICS.md) · [Contributing](CONTRIBUTING.md) · [Deployment](DEPLOY.md) ·
[Security](.github/SECURITY.md) · [MIT](LICENSE) · [Font licenses](packages/web/public/fonts)
