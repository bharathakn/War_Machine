# Engineering map and API guide

[Handbook](README.md) · [Files and exports](source.md) · [Commands](commands.md) · [Database](database.md)

## Runtime

[package.json](../../package.json) targets Node 24, Next.js 16 with App Router, React 19, TypeScript, Zod, Better Auth and node-postgres. Use the lockfile for reproducible installs. The application uses PostgreSQL functions, constraints and row policies alongside TypeScript services. A UI-only check cannot enforce a ledger rule.

| Layer | Entry points | Responsibility |
|---|---|---|
| Pages | [Root](../../src/app/page.tsx), [workspace route](../../src/app/workspace/page.tsx), [layout](../../src/app/layout.tsx), [proxy](../../src/proxy.ts) | Page shell, route context and request handling. Other pages include sign-in, invite, privacy and terms. |
| Client | [Workspace](../../src/ui/workspace.tsx), [types](../../src/ui/types.ts), [HTTP helper](../../src/ui/http.ts) | Resolve signed-in state, active book and tab. Load home and workspace projections, pass data and refresh callbacks to panels. |
| Forms | [Entry](../../src/ui/entry.tsx), [amounts](../../src/ui/entry-amount.tsx), [date input](../../src/ui/date-input.tsx), [review](../../src/ui/review.tsx) | Context-specific fields, currency conversion, human-readable review and confirmation. |
| Request boundary | [v1 router](../../src/app/api/v1/%5B...path%5D/route.ts), [book dispatcher](../../src/server/books.ts), [HTTP errors](../../src/server/http.ts) | Session, origin, body and role checks, routing, response and error mapping. |
| Domain | [Parser](../../src/domain/commands/parse.ts), [recipes](../../src/domain/commands/recipes.ts), [money engine](../../src/domain/money/engine.mjs) | Validate payloads, derive effects, schedule loans, allocate and replay. Keep money calculations deterministic. |
| Persistence | [Database connections](../../src/server/db.ts), [commands](../../src/server/commands.ts), [migrations](../../db/migrations/) | User-scoped transactions, book locks, draft validation, posting, audit and SQL projections. |

### Navigation and appearance

The workspace URL can carry book, tab and context such as category, section or IPO. The same entry component serves general entry and locked forms for a specific workflow. Preserve presets and reset obsolete context on book change. The tab helper currently uses replaceState and scrollTo. Test direct URLs, breadcrumbs, reload, switching accounts and narrow viewports.

[style.css](../../src/app/style.css) supplies foundations, [design.css](../../src/app/design.css) the blue sky theme and controls, and [overview.css](../../src/app/overview.css) the dashboard details. Preserve the rising W mark, local artwork, rounded buttons, card hierarchy, readable monetary alignment, visible focus, keyboard dismissal and wrapping actions. Check long holder names, empty data, errors, loading and read-only states. See [theme assets](../handoff/THEME.md).

## One write from browser to ledger

1. The client sends a new command ID, type and payload. Dates are ISO calendar strings. Money fields are decimal strings of integer minor units. Convert user text once. Keep calculations in BigInt or SQL numeric types. Convert to strings for JSON.
2. The main JSON router requires a verified session. It checks Origin for non-GET requests, accepts JSON for body-bearing requests and limits reads to 65,536 bytes. Multipart uploads, auth and scheduled tasks have separate handlers.
3. `withUser` takes a wm_app connection, starts a transaction and sets transaction-local app.user_id and app.request_id. It commits or rolls back and releases the client. Selected multi-query reads use repeatable read. wm_auth and wm_jobs have separate pools. The migration owner is excluded from the local web process.
4. The book dispatcher verifies access, archived state and write permission. Normal book mutations acquire the book lock. The parser rejects unknown payload keys. Server preview checks dates, references, permissions, balances and specialised rules.
5. The recipe produces dated lines, valuation data or specialised effects. A draft stores the proposal, preview and preview hash. The client shows the economic direction of each effect. For example, an income credit can be a negative posting internally and a positive profit in the review.
6. Confirm with the same command ID and reviewed hash. The author confirms a draft. The server checks the hash and recalculates. A changed draft can return an updated preview. A stale approved preview is rejected. A matching posted command returns its stored result. Reusing the ID matters when a response is lost.
7. Where required, create an approval bound to the preview. Pending votes keep the command unposted. A successful record operation writes entries, lines, valuation or specialised facts, links approval evidence and stores the result. Refresh affected views and compare reports.
8. Moves, linked offers, imports, archives and record-management routes have additional handling. Never infer that a working generic command covers all mutation paths.

### Example request body

For a ₹500 contribution to an INR book, substitute real IDs from that book in a test environment. The date must be within the test book.

```json
{
  "id": "<new command UUID>",
  "type": "member.contribute",
  "payload": {
    "occurredOn": "2026-12-20",
    "member": "<member UUID>",
    "bank": "<section UUID>",
    "amountMinor": "50000",
    "note": "For IPO applications"
  }
}
```

Post to `/api/v1/books/{book}/commands`. Send `{"previewHash":"<reviewed preview_hash>"}` to `commands/{id}/confirm` under the same book only after review. Read the returned status. Do not assume HTTP success means money was posted.

## Route index

Paths below omit `/api/v1/`. Braces denote record IDs. All grouped alternatives are separate paths. For exact request schemas follow the router and book dispatcher above.

| Scope | Reads | Changes |
|---|---|---|
| Identity | GET me, home, me/export | POST onboarding, me/visibility, me/list-order, me/connect-book, people/search. PATCH me. POST or DELETE me/deletion. |
| Preferences | GET me/payment-methods, notifications, push | POST me/payment-methods, me/notification-preferences, notifications/read, push. DELETE me/payment-methods/{id} or push. |
| Relationships | Home projections | POST books, invitations/preview, invitations/accept, invitations/decide, shared-deals/{id}/respond. |
| Shared evidence | GET agreements/{id}/pdf, files/{id} | POST files, agreements/{id}/code, accept or decline under that agreement. POST shared-loans/{id}/report, withdraw-report or respond under that loan. |

Under `books/{book}/` the following suffixes apply.

| Area | Methods and suffixes |
|---|---|
| Structure | PATCH book root or purposes/{id}. POST archive, restore, category-name, headings, headings/{id}, sections, sections/{id}/heading, purposes, parties, real-accounts, link-account, records/{kind}/{id}. |
| People | POST invitations, members/{id}. GET member-balances, capital-history for partnerships. |
| Book reads | GET workspace, dashboard, holdings, timeline, timeline-options, audit, issues, checks, corrections, approvals, my-drafts, entries/{id}/amendment. |
| Workflow | POST commands, commands/{id}/confirm, my-drafts/{id}/edit or discard, approvals/{id}/vote, override or cancel, entries/{id}/ack, dispute or correction, checks, issues/{id}/resolve. |
| Specialised actions | GET and POST move-sections. POST splits/{id}/choice, loans/{id}/payment-details, reports/{id}/reject. |
| IPO | GET ipo-banks?on=YYYY-MM-DD. POST deals, deal-rounds, deal-accounts. Archive or restore using deal-rounds/{id} or deal-accounts/{id} followed by the action. |
| Linked copies | GET linked-drafts. POST linked-drafts/sync and linked-drafts/{id}/preview or decision. |
| Portability | GET and multipart POST imports. GET export with format xlsx or csv. Report scope requires xlsx. Optional deal or sections filters require a report. |

Also inspect `/api/auth/...`, `/api/health` and authorised `/api/jobs/{job}`. The service worker and page routes are separate from the JSON API.

## Failure handling and invariants

* JSON failures use `error.code`. Check 400/415 for malformed input or media, 401 for session, 403 for origin or role, 404 for inaccessible or missing resources, 409 for stale state or duplicates, 413 for size, 422 for business rules, 429 for rate limits and 503 for service availability. Inspect the original command status before retrying.
* The main router has a 90-per-60-second action limiter after its initial account paths. Book exports have a 10-per-hour book limiter. Keep tests isolated and account for the retry delay.
* Preserve balanced entries, currency decimals, line references, dated valuations, reversal chains, historical quantities and restrictions on money held for others. Compare SQL projections with the engine. Ensure displays, exports and corrections all use the same economic meaning.
* For privacy changes test the author, another participating member, viewer, linked party and unrelated user. Check direct endpoints, files and exports as well as visible buttons. Never log raw invitation tokens, mailbox contents or financial payloads.
