# 22 — Testing

A money product is only as trustworthy as its tests. **A release with a failing test doesn't ship.**

## 1. Layers

| Layer | Tool | Runs against | Proves |
|---|---|---|---|
| Formulas | Vitest, fast-check | Pure functions | Every rupee is exact |
| Commands | Vitest | `derive` with fact fixtures | Each action's questions, effects, preview |
| Database | Vitest | Real Postgres 18 with restricted roles | Rules hold even against buggy code |
| Differential | Vitest | Engine and SQL on random histories | Two calculations agree |
| API | Vitest | App with a test database | Permissions, errors, idempotency |
| Browser | Playwright | Phone and desktop sizes | Journeys work |
| Accessibility | axe and manual | Every screen | WCAG 2.2 AA |
| AI | Evaluation set | Real model | Nothing invented |
| Recovery | Workflows | Dumps and branches | Backups and updates are safe |

## 2. Money properties

Each runs on at least 10,000 random cases.

| # | Property |
|---|---|
| M1 | An allocation adds up exactly and is within one minor unit of ideal |
| M2 | An EMI schedule repays exactly the principal, with no negative part |
| M3 | Co-funder principal reaches exactly zero at full repayment |
| M4 | Deal balances total zero and the suggested payments clear them |
| M5 | Splits never share the same profit twice, in any mix of bases |
| M6 | Units: Σ equity = pool, and Σ gains = undistributed profit |
| M7 | A late joiner gets none of the profit earned before joining |
| M8 | A transfer changes neither profit, capital nor total value |
| M9 | Principal never changes income |
| M10 | Total value = capital + realised − allocated + unrealised + opening difference |
| M11 | Entry and reversal together equal nothing |
| M12 | Engine totals = SQL totals on random histories |
| M13 | Time weighting equals a day-by-day sum |
| M14 | Month arithmetic clamps from the original day |

## 3. The plan's own sentences as tests

| Test | Source |
|---|---|
| ₹500 interest on a ₹5,000 loan records ₹500 income, not ₹5,500 | Plan §27 |
| Each row of the §11.1 table | Plan §11 |
| Moving ₹5,000 from the IPO reserve changes no profit | Plan §11.4 |
| Reserve ₹15,000 → ₹6,000 with "₹9,000 lent to Borrower D" | Plan §11.4 |
| Held ₹60,000 is neither income nor contribution | Plan §15.2 |
| ₹8,000 IPO gain → ₹4,000 each, ₹64,000 owed | Plan §30 |
| Profit split ₹2,012.50 and ₹2,587.50 | [23](23-worked-example.md) |
| A loan closes with missing interest and only received interest counts | Plan §14.4 |
| Hold is neither spending nor loss | Plan §16 |
| A partnership starts with zero sections, purposes and categories | Plan §7 |

## 4. Database tests

The design suite in [reference/design-test-suite.md](reference/design-test-suite.md) becomes the first integration suite.

- every book table hidden from a stranger, borrower, other side and anonymous caller
- every permanent table refuses edit, delete and truncate
- every bypass tried: disguised withdrawal, approval replay, altered effects, forged actor, late lines
- approvals, override and decline rules
- membership and stake
- concurrency, idempotency, deadlock freedom
- deletion purge
- structure: RLS on every table, pinned `search_path`, no public functions, exact grant list

Add for every new table: cross-user read, write by viewer, delete attempt, audit row.

## 5. API contract tests

For every endpoint in [13](13-api.md):

| Case | Expected |
|---|---|
| No session | 401 |
| Session without profile | 403 `PROFILE_REQUIRED` |
| Another user's id | 404 |
| Viewer changing something | 403 |
| Wrong origin | 403 |
| Unknown field | 400 |
| Success | Schema matches, `no-store` |
| Same id twice | Same result |
| Over the limit | 429 |

A test enumerates route files and fails if one has no contract test.

## 6. Browser journeys

| # | Journey |
|---|---|
| J1 | Email sign-up → verify → About you → empty home |
| J2 | Google sign-up and linking to a verified account |
| J3 | Create a partnership → invite → accept → guided setup |
| J4 | Starting balances → contributions approved by both |
| J5 | Add money → other member acknowledges |
| J6 | Change purpose, shortfall suggestion |
| J7 | Investment deposit, value, withdrawal with "What was this?" |
| J8 | Give a loan → borrower accepts agreement → reports → lender confirms → close |
| J9 | Full IPO round with held money and settlement |
| J10 | Out-of-pocket, both treatments |
| J11 | Split with each method → approve → lock → payout |
| J12 | No response → override after waiting |
| J13 | Correction of own and someone else's entry |
| J14 | Import history and drafts |
| J15 | Check with mismatch → issue → resolved |
| J16 | Assistant: question, follow-ups, confirm, limit reached |
| J17 | Open invite link with confirmation |
| J18 | Account deletion and cancel |
| J19 | Viewer sees everything and can change nothing |
| J20 | Offline, install, push opt-in |

The worked example is also run end to end through the UI.

## 7. Phones

Widths 320, 360, 390, 430. Real devices before public launch: a low-cost Android with Chrome and an iPhone with Safari, both installed and in a browser tab. Check 200% text, both themes and the keyboard covering inputs.

## 8. Performance budgets

| Measure | Budget |
|---|---|
| API read, warm | p95 under 500 ms |
| Confirm, warm | p95 under 700 ms |
| First request after database sleep | Under 3 seconds |
| Screen usable on 4G | Under 2.5 seconds |
| JavaScript per screen | Under 180 KB compressed |
| Response size | Under 50 KB, lists paginated |
| Database queries per screen | At most 8 |

Test at 10,000 entries in one book.

## 9. What planning already ran

| Suite | Result |
|---|---|
| Formula properties and vectors | 22 of 22 passed |
| Database attack and rule suite | 359 of 359 passed |
| Money and job paths: co-funding, moves, amendments, payouts, purge, masking | 20 of 20 passed |
| Transaction pooler privacy, CSP in Chrome, migration tool | Passed |
| Six deliberately broken rules | All six caught by the suite |
| Differential | 2,640 random operations, 480 comparisons, twice, 0 mismatches |
| Backup, restore, mask, update | Fingerprints identical |
| Sign-in library under restricted roles | Passed |

These prove the **design**. They don't prove application code, which doesn't exist yet.
