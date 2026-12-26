# Architecture

`analytics/` holds the fixed browser/Worker event contract, bounded
anonymous ingestion and credential-free transport. See [Analytics](ANALYTICS.md) for
coverage, privacy and dashboard queries. Private app paths are not traffic dimensions.

## Runtime and package boundaries

One Cloudflare Worker serves the API and the built SPA. The API lives under
`/api`; `/owewell` remains an alias for cached clients. Vite proxies both prefixes
in development. The Worker serves client routes through its assets binding.

`formatMoney` is a pure shared formatter imported directly by the interface; it has no React state.

`packages/core` owns JSON wire contracts and shared vocabulary. Its timestamps are
strings; database/service types may use dates. `packages/shared` owns integer-cent
allocation and greedy settlement arithmetic, without I/O. The API is the authority
for group balances; only the anonymous calculator computes a preview in the browser.

## Server

`packages/api/src/index.ts` orders security headers, cache policy, rate limiting,
public endpoints, authentication, route registration and SPA fallback.
`groupRoutes.ts` registers group and invite management on the authenticated router.
`apiErrors.ts` maps service errors into the wire response contracts.

Ledger services validate membership, compute shares and use Drizzle over D1.
ID collection filters use a bound JSON rowset through `db/ids.ts`, keeping large
histories within D1's statement parameter budget. `db/rows.ts` splits bulk inserts
into bounded statements within one database batch transaction. Empty ID lists,
quoted IDs and database subqueries retain their filtering semantics. This follows
[D1's documented JSON-array predicates](https://developers.cloudflare.com/d1/sql-api/query-json/).

`expenseContracts.ts` owns service inputs, views, and typed errors without database or route dependencies.
Guards, readers, and both write paths depend on that contract; guards never import their caller.

Simple and itemized expense writes share guards; revisions, expected versions and
client IDs preserve corrections and retry behavior. The production schema is in
`packages/api/src/db/schema.ts`; test setup applies the same migrations as Wrangler.

The assembled ledger must net to zero. Recorded payments lock existing expense
history, while later spending remains allowed. Payments may be partial or exceed
a suggested amount. Itemized payer credits and participant debits must agree.
These rules are recorded in [Repository conventions](../CONVENTIONS.md).

The Accounts service owns users and sessions. The [deployment configuration](../DEPLOY.md#app-session-rollout)
selects the legacy identity lookup or a private Worker binding. Isolated mode accepts
only the host-only `__Host-owewell-session` cookie. The Worker asks Accounts on every
protected request and socket upgrade. An unavailable result blocks private access and
keeps queued work on the device. A missing binding never triggers legacy validation.

The browser chooses sign-in explicitly. A same-origin POST to `/auth/start` keeps
the validated destination with Owewell, including invitation tokens and fragments.
Accounts receives an opaque transaction reference. The `/auth/callback` handler checks
the browser state and exchanges a one-use code privately before returning to the local
page. In legacy mode the same tab holds the destination and restores it with a one-use
marker. The service worker bypasses authentication routes.

Owewell maps the verified account to a local person. The client supplies this person's
ID as `X-Owewell-Actor` for isolated writes. The Worker rejects a missing or mismatched
owner before touching the ledger. An invitation never claims a seat automatically.
The person reviews the target account before choosing a seat or saving a pending split.
Public summaries remain read-only. Local logout revokes the app session via
`/auth/logout`. Accounts separately confirms browser-wide sign-out.

`GroupRoom` is a Durable Object notification bus. Authorized sockets receive a
change notice; clients refetch the ledger. D1 remains the durable source of truth.
Native per-IP rate-limit bindings run before expensive work and degrade open when
absent from a runtime or request. Browser tests keep native bindings active and
use independent caller IPs.

## Interface

Pages compose focused features. Dashboard rows, group creation and pending split
saving have their own components. Group detail uses a keyed content instance so
switching groups discards the old group's sheets, filters and payment receipt.
Shared tabs also key their content by share token. Reads use request-order guards;
seat claims keep their original surface lifetime so a late result cannot open a
previous group after navigation.
`useGroupActions` owns confirmations and writes; `ExpenseEditorSheets` owns the
details-to-edit/duplicate handoff. Activity filters stay in the feed while
`ActivityRows` renders confirmed expenses and payments.
The feed renders 50 entries at a time after filtering the complete ledger. Loading more adds
another 50 rather than mounting the entire history. `PrintRecap` mounts all saved records only
for native printing or print preview and removes that separate table afterward.

`SpendingInsights` groups saved expenses by day, category or payer. My activity
separates the viewer’s payments and contributions from their share of expenses.
Pending changes stay separate from these totals. The settled recap lets members
preview a summary before sharing it.

`useQuickSplitDraft` owns editable bill state, draft recovery, participant changes
and generated tips. `computeQuickSplit` uses the shared arithmetic for preview;
`QuickSplitResult` renders the shares and transfers. Saving sends inputs to the
server, which computes the saved allocations independently using the same seeds.

`useGroupLedger` fetches the group, balances, expenses, payments and suggestions.
It clears previous group data on a route change. `useAsyncScope` prevents delayed
responses, errors or copy confirmations from applying to another surface or
superseding newer requests. Successful same-group responses still provide payment receipt snapshots when a
newer realtime read overtakes them, while only the latest request updates the
screen. Saved group changes invalidate older reads; an initial refresh failure
offers recovery rather than leaving a loading screen. Invite links, sharing and
session checks use the same lifecycle rule. Failed
session checks expose a retry state rather than claiming the visitor is signed out.
The `/api/me` endpoint and its alias return a retryable 503 when Accounts is
unavailable; only an absent or rejected session returns a null user.
`ProtectedRoute` waits for identity before rendering or redirecting private routes.
Public routes load independently; `SessionNotice` explains pending or failed checks
while save and claim controls wait. Calculation and copying remain available.

`useDialogFocus` owns custom-dialog keyboard behavior, focus restoration and
background scroll locking. `Sheet` owns change protection and page-navigation
handoff. Native disclosures keep optional fields reachable without overwhelming
expense entry. Shared theme data and CSS are checked for contrast consistency.

## Recovery and assets

Working calculator drafts and queued writes live on the current device. Outbox
replay uses idempotency keys for creates and payments, versions for edits and
idempotent deletes. Pending rows and notices explain why confirmed balances have
not yet incorporated the local change. Realtime and reconnect events refetch data.
Draft recovery rejects malformed participants, items and duplicate IDs as a whole
instead of silently restoring a smaller bill.

The service worker handles the app shell and fingerprinted static assets, excluding
API and cross-origin requests. Unversioned resources revalidate online; update
checks avoid replacing entered work with an automatic reload.
`public/theme-init.js` applies the saved palette synchronously before the bundle
loads, under the same-origin script policy. The service worker precaches it with
the shell. Its storage rules match `src/lib/theme.ts`.

## Verification and delivery

[Quality checks](quality.md) describes the production-schema API tests, DOM tests,
local browser journey and visual fixtures. CI and `pnpm run verify` share gate
order. Repository checks cover module size, comments, documented paths and names,
unused code, CSS variables and emitted utility classes.

The deployment job runs after CI succeeds on `main`, including direct owner commits.
It reuses the verified client artifact. [Deployment](../DEPLOY.md) covers
operational commands and the migration-before-code ordering.
