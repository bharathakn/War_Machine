# War Machine • Current handbook

**Local testing · Codex · 25 December 2026**  
Application baseline `9d5f68f`, migrations 01–38. The working tree also has a saved-draft browser test fix. See [change history](changes.md) for the exact scope of verification.

War Machine answers four questions for two partners. Where is the money? How much belongs to each partner? Who owes whom? Which entries explain those numbers? Each person can also keep a private ledger. You enter records of activity that happens elsewhere. Recording a transfer, loan or payout here does not send money.

**If you own the books**, begin with [the guided tour](tour.md), then [try a complete example](practice.md). **If you're changing the website**, read [the engineering map](engineering.md), [known limitations](changes.md) and [the update checklist](maintenance.md) first.

## Find an answer

| I want to… | Guide |
|---|---|
| Understand what was planned, built and left aside | [Product decisions and timeline](changes.md) |
| Get a safe local copy running or understand my existing preview | [Local operation and testing](operations.md) |
| Find a screen, understand a total or change a name | [Dashboard and navigation](tour.md) |
| Set up logins, invite someone or understand what they see | [Access and sharing](access.md) |
| Explain balances, ledger signs, rounding and valuation dates | [How the numbers are calculated](calculations.md) |
| Start a book, enter cash or trace a transfer | [Opening balances and daily entries](money.md) |
| Track brokers, foreign currencies, commodities and holdings | [Investments](investments.md) |
| Give a loan, track a repayment or review a borrower report | [Loans](loans.md) |
| Apply, record an allotment, calculate shares and settle | [IPO partnerships](ipo.md) |
| Understand a partner’s capital, lock a period or take a payout | [Profit splitting](profit.md) |
| Undo mistakes, review a vote or reconcile a statement | [History and controls](controls.md) |
| Understand an error or a blocked deletion | [Troubleshooting by symptom](troubleshooting.md) |
| Import records, get Excel reports or find a notification | [Files, reports and reminders](reports.md) |
| Check that a change still works for both partners | [Practice ledger and acceptance checks](practice.md) |

## Technical references

| Question | Reference |
|---|---|
| What happens between a click and a saved record? | [Architecture, contracts and routes](engineering.md) |
| Which fields does each financial action accept? | [Command and field catalogue](commands.md) |
| Where are records stored? | [Migration and table index](database.md) |
| Which file owns this screen, calculation or test? | [Source directory](source.md) |
| How do we keep this accurate? | [Maintenance agreement](maintenance.md) |

## How to read this documentation

Examples use fictional figures. A book is a set of records with its own currency, time zone, people and start date. A section is an account or container inside one book. A posting is one part of a recorded financial entry. A draft is a proposed change. An approval is a decision about a proposal. A balance is computed from recorded activity.

The [product plan](../../PLANNING.md) explains intent. The [technical plan](../technical/README.md) and [earlier handoff](../handoff/README.md) contain design notes and earlier walkthroughs. For current behaviour, follow this handbook’s links to the implementation and tests. Older mock-ups, provider estimates and roadmap items are historical context. Do not copy real account names, balances, links or credentials into these files.
