# Ledger and sharing decisions

## Splitting a bill

Amounts use integer cents in the browser, API and database. When three people split
$10, one share must be $3.34. For an equal split, the group’s rounding history helps
choose who receives the extra cent. The ledger version prevents two concurrent saves
from allocating that cent against the same history.

The public calculator and the Worker use the same arithmetic in `@owewell/shared`.
A seed for each calculator item preserves the previewed allocation when the user saves it.
The API checks membership and recomputes shares before accepting an expense.
For itemized bills, payer credits and participant debits must each match the total
including tax and tip.

The ledger uses one currency. Expense dates represent calendar days. They are stored
at midnight UTC and formatted in UTC to preserve the selected day across time zones.

## Payments and corrections

Balances must sum to zero before Owewell can suggest transfers. The greedy algorithm
produces a short payment plan without guaranteeing the fewest possible transfers.
People pay outside Owewell and can record a partial payment or an overpayment.

Recording a payment locks earlier expense history. People can continue adding expenses.
Undoing a soft deletion restores the original shares, including the allocation of odd cents.
Recreating the expense could assign those cents differently.

## Offline changes and live updates

D1 holds the confirmed ledger. A group’s Durable Object tells connected clients to
refetch when that ledger changes. A missed notification cannot change the stored balance.

Unsent changes stay on the device that queued them. Replaying a creation or payment
reuses its idempotency key. An edit includes the version the user saw. If the saved
record has changed, the user must resolve the conflict before replacing it.
See [Recovery and assets](docs/architecture.md#recovery-and-assets) for the storage boundaries.

## Sharing and membership

A group can include people who have no account. Opening a share link grants read-only
access to a summary. Claiming a named seat requires sign-in and preserves the seat’s
existing ledger history. An owner can replace or disable the link without revoking
members’ access.

The Worker checks the token format before querying D1 and applies a separate rate
limit to public lookups. Both current and legacy links remain supported. The
`/owewell` API alias lets cached clients use the same handlers as `/api`.
