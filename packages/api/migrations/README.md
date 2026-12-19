# D1 migrations

Wrangler applies the numbered SQL files in filename order. Keep applied files unchanged.
Write a new SQL migration for each schema change and update the
Drizzle schema in `packages/api/src/db/schema.ts` in the same change.

From the repository root, apply the migrations locally and run the API tests.

```sh
pnpm --filter @owewell/api run db:migrate:local
pnpm --filter @owewell/api run test
```

The API test setup in `packages/api/vitest.config.ts` reads this directory to initialize D1.
[Deployment](../../../DEPLOY.md) applies pending migrations before publishing the Worker.
Use the numbered SQL files as the migration history. Generating a migration from a
partial snapshot could repeat changes already applied to production.
