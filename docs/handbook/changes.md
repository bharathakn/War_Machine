# Product decisions and history

[Handbook](README.md) · [How to update this record](maintenance.md)

## What we set out to build

Two partners wanted one place to manage shared money without mixing it with their personal records. A bank statement can show a payment without explaining who funded it, which deal it belongs to or who earns the gain. The design connects those facts through books, members, sections, dated entries and approvals.

The [original plan](../../PLANNING.md) describes the wider product. The [design decisions](../technical/01-decisions.md) and [worked example](../technical/23-worked-example.md) explain the original reasoning. The following map distinguishes that intent from the current local build.

| Plan topics | Current implementation and boundaries |
|---|---|
| 1–4, purpose and rules | Local private record keeping. Financial calculations run in code. Testing uses fictional records. |
| 5–9, identity, privacy and navigation | Verified accounts, personal and partnership books, scoped invitations, dashboard cards and an illustrated blue theme. Access settings and book invitations are separate. |
| 10–13, sections, money and investments | Editable category names, account ordering, dated manual balances, holdings and currency conversion. No live brokerage orders or automatic price feed. |
| 14–16, lending, IPOs and spending | Schedules, co-funding, shared evidence, IPO partnerships, rounds, expenses, holds and reimbursements. The partners record actual transfers separately. |
| 17–19, capital and control | Five allocation methods, choice of payout, capital history, approvals, amendments, reversals and audit history. |
| 20–22, first use and review | Individual opening entries, spreadsheet review, checks, issues, notifications and job handlers. |
| 24–29, operations and growth | Recovery scripts, deployment configuration and staging checks exist. This handbook does not certify external providers, release readiness or costs. |
| 30–33, evidence | Worked examples, glossary and decision history. Verify current results against the tests and migrations. |

## Codex history

These are landmarks in the current branch. Each row identifies an implementation checkpoint, not a promise that everything first appeared in that commit.

| Commit | What changed for the user |
|---|---|
| `447a3c5`, `8521a46` | Product scope and technical design were recorded. |
| `ea1a52f`, `f151fad` | Local application, database and workflow foundations. |
| `f6ff95f`, `a5177ac`, `30b5ac8` | Loan and payment work, currency, deal revision and payout tests. |
| `292d7aa`, `b81dd64` | Lending and market screens, day-first date entry. |
| `6592224`, `8d319e7` | Pending invitations, lending checks and downloadable reports. |
| `00d36d8`, `63ebbae` | Book overview, saved list order and category naming. |
| `b6b9f3d`, `9d5f68f` | Lending and profit splitting refinements, partner capital history and split screen. |

## Current boundaries and outstanding work

* **Starting Position is excluded.** This branch has individual opening commands. It has no combined starting-position wizard, no migration 39 and no local:fresh script. Keep work on Codex independent.
* **Preview identity matters.** On 25 December the existing port 3000 preview served an older bundle against a database with migration 39. The Codex build was verified separately on a disposable database. A branch change does not roll back a database. See [operations](operations.md).
* **Navigation** currently resets scroll to the top in the workspace tab helper. Restoring the previous location is outstanding.
* **Loan dates** still use a generic date-outside-book message. A future repayment due date is separate from the entry date. See [loans](loans.md).
* The English-language assistant is outside the current entry workflow. There is no active AI build phase here.
* The next owner milestone is local review using fictional data. Public launch, provider selection, production credentials and entering actual balances remain separate decisions.

## Documentation update • 25 December 2026

The [handbook](README.md) now separates current Codex workflows from historical design documents. Added owner walkthroughs, accounting examples, developer references and a maintenance checklist. Checked local link destinations, command and field rows, source coverage and migration filenames. No application logic or database changes were made for this documentation update.

## Verification record • 25 December 2026

The local Codex production build, migration checks, TypeScript, domain tests and browser suite passed during branch verification. Database tests reconciled the worked example to ₹1,67,100, passed 20 paths and compared 480 dates across 2,640 random operations with zero mismatches or integrity problems. The browser test originally expected an ISO date on a draft. The working-tree fix in [personal-home.mjs](../../tests/e2e/personal-home.mjs) expects the displayed day, short month and year. The rerun passed. These checks used disposable data. They do not establish the condition of a personal database or external services.

This handbook revision changes documentation only. Future changes should append a dated entry here and revise the affected guide in place.
