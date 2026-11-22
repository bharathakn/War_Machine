# 24 — Plan Coverage

Proof that nothing in the [Product Plan](../../PLANNING.md) was skipped. Use it while building: a feature is done when every row pointing to it works.

Status:
- **Designed**: specified here
- **Tested design**: specified, and its rules were exercised on real Postgres or in the reference engine
- **Later**: the plan itself postpones it

---

## 1. Golden Rules

| # | Rule | How it is guaranteed | Where | Status |
|---|---|---|---|---|
| 1 | Never invent or guess | Questions instead of defaults, evidence rule, explicit principal and interest, explicit "What was this?" | [14](14-commands.md), [17](17-ai-assistant.md) | Designed |
| 2 | Nothing saved without confirmation | An entry needs a confirmed, posted command | [10](10-workflows-and-states.md) | Tested design |
| 3 | Moving money is not earning | Transfers touch only asset accounts | [06](06-money-ledger.md) | Tested design |
| 4 | Principal back is not income | Separate accounts and an integrity check | [07](07-loans.md) | Tested design |
| 5 | Two sides | Balanced lines checked at commit | [06](06-money-ledger.md) | Tested design |
| 6 | Personal and shared separate | Separate books, explicit move with approval | [02](02-architecture.md) | Tested design |
| 7 | Permanent records | Immutable tables, reversal, audit chain | [database rules](database/10-rules-and-triggers.md) | Tested design |
| 8 | Uncertainty visible | Labels, value dates, opening difference, issues | [15](15-screens-and-data-map.md) | Designed |
| 9 | See only what's allowed | RLS and projections | [12](12-security.md) | Tested design |
| 10 | Nothing hard-coded | All structure user-created, lookup tables for types | [database](database/00-overview.md) | Tested design |
| 11 | Data survives updates | Expand only, rehearsal, fingerprints | [20](20-data-safety.md) | Tested design |
| 12 | Zero cost | Free services with stated limits | [03](03-free-services-and-limits.md) | Designed |

## 2. Every section of the plan

| Plan | Topic | Technical home | Status |
|---|---|---|---|
| 1–3 | Summary, problem, goals, non-goals | [README](README.md), [02](02-architecture.md) | Designed |
| 5.1 | Sign-up and sign-in | [11 §1](11-accounts-privacy-invitations.md) | Tested design |
| 5.2 | First-time details | [11 §1](11-accounts-privacy-invitations.md), `complete_profile` | Tested design |
| 5.3 | Profile, privacy, payments, security, preferences, trust | [11 §2](11-accounts-privacy-invitations.md), [07 §14](07-loans.md) | Tested design |
| 5.4 | Finding people | [11 §3](11-accounts-privacy-invitations.md) | Tested design |
| 5.5 | Deleting an account | [10 §8](10-workflows-and-states.md), [database](database/15-deletion.md) | Tested design |
| 6.1 | Roles | [11 §4](11-accounts-privacy-invitations.md) | Tested design |
| 6.2 | Permissions | [11 §4](11-accounts-privacy-invitations.md), [policies](database/16-privacy-policies.md) | Tested design |
| 7.1 | Any number of members, empty | `create_partnership` | Tested design |
| 7.2 | Five kinds of relationship | Books, loans, funders, deals | Tested design |
| 7.3 | Creating and guided setup | [15](15-screens-and-data-map.md), [19 §2](19-files-import-export-checking.md) | Designed |
| 7.4 | Invitations | [11 §5](11-accounts-privacy-invitations.md) | Tested design |
| 7.5 | Privacy, Linked or Not linked | [11 §4](11-accounts-privacy-invitations.md) | Tested design |
| 7.6 | Leaving | Stake rule until then | Later |
| 8.1–8.3 | Map, levels, navigation | [15](15-screens-and-data-map.md) | Designed |
| 8.4 | What each screen shows | [15 §5](15-screens-and-data-map.md) | Designed |
| 9 | Look and feel | [16](16-design-system.md) | Designed, contrast calculated |
| 10.1 | Creating a section, including target | `sections`, shown on the holdings row | Tested design |
| 10.2 | Section types | `section_types` | Tested design |
| 10.3 | Example setup | [23](23-worked-example.md) | Tested design |
| 11.1 | Two sides | [06 §5](06-money-ledger.md) | Tested design |
| 11.2 | One row per entry, balances calculated | `entries`, `entry_lines`, no balance columns | Tested design |
| 11.3 | What users see | [15 §5](15-screens-and-data-map.md) | Designed |
| 11.4 | Purposes and targets | [06 §4](06-money-ledger.md) | Tested design |
| 11.5 | Categories kept apart | [06 §6](06-money-ledger.md) | Tested design |
| 11.6 | Interest when received | `interest_income` only on payment | Tested design |
| 12 | Where money is kept | [11 §6](11-accounts-privacy-invitations.md) | Tested design |
| 13 | Investment apps | [06 §5.4](06-money-ledger.md) | Tested design |
| 14.1 | Creating a loan | [07 §2](07-loans.md) | Tested design |
| 14.2 | Repayment styles | [07 §6](07-loans.md) | Tested design |
| 14.3 | Payments and reports | [07 §7](07-loans.md) | Tested design |
| 14.4 | Closing | [07 §8](07-loans.md) | Tested design |
| 14.5 | Overdue and default | [07 §8–9](07-loans.md) | Tested design |
| 14.6 | Co-funded | [07 §7](07-loans.md) | Tested design |
| 14.7 | Loan profit | [07 §11](07-loans.md) | Designed |
| 14.8 | Agreement | [07 §12](07-loans.md), [19 §6](19-files-import-export-checking.md) | Tested design |
| 14.9 | Payment details | `payment_methods`, `loans.pay_to` | Tested design |
| 15.1 | Deal rules | [08 §2–3](08-joint-deals.md) | Tested design |
| 15.2 | Held money | [08 §6](08-joint-deals.md) | Tested design |
| 15.3 | One IPO round | [08 §4](08-joint-deals.md) | Tested design |
| 15.4 | What a deal records | [database](database/07-joint-deals.md) | Tested design |
| 16 | Spending, hold, out-of-pocket | [06 §5.2–5.3](06-money-ledger.md) | Tested design |
| 17.1 | Contributions, capital, setting | [06](06-money-ledger.md), `books` setting | Tested design |
| 17.2 | Kinds of profit | [09 §9](09-profit-and-units.md) | Tested design |
| 17.3 | Wizard and five methods | [09](09-profit-and-units.md) | Tested design |
| 18.1 | Who confirms | [10 §2](10-workflows-and-states.md) | Tested design |
| 18.2 | No response | [10 §3](10-workflows-and-states.md) | Tested design |
| 18.3 | Corrections | [10 §5](10-workflows-and-states.md) | Tested design |
| 19 | Records and audit | [10 §10](10-workflows-and-states.md) | Tested design |
| 20.1 | First sign-in | [15](15-screens-and-data-map.md) | Designed |
| 20.2 | Starting balances | [19 §2](19-files-import-export-checking.md) | Tested design |
| 20.3 | Import | [19 §3](19-files-import-export-checking.md) | Tested design |
| 21.1 | Checking | [19 §4](19-files-import-export-checking.md) | Designed |
| 21.2 | Issues | [10 §9](10-workflows-and-states.md) | Tested design |
| 22 | Notifications and reminders | [18](18-notifications-and-jobs.md) | Designed |
| 23.1 | Assistant flow | [17 §1](17-ai-assistant.md) | Designed |
| 23.2 | Assistant rules | [17 §3–10](17-ai-assistant.md) | Designed |
| 23.3 | Forms always work | [14](14-commands.md) | Designed |
| 24 | Eight safeguards | [20 §1](20-data-safety.md) | Tested design |
| 25 | Privacy and operator | [11 §7](11-accounts-privacy-invitations.md), [12 §11](12-security.md) | Designed |
| 26 | Zero cost | [03](03-free-services-and-limits.md) | Designed |
| 27 | Long-term change | [02 §11](02-architecture.md) | Designed |
| 28 | Build phases | Next planning step | Later |
| 29 | After launch | [19](19-files-import-export-checking.md) | Designed |
| 30 | Worked example | [23](23-worked-example.md) | Tested design |
| 32 | Glossary | [README](README.md), [16 §11](16-design-system.md) | Designed |

## 3. Decision register

| # | Decision | Technical home |
|---|---|---|
| 1 | Anyone can use it | No seed data, no special users |
| 2 | Any number of members, start empty | `books`, `book_members` |
| 3 | Roles | `book_members.role`, party links |
| 4 | User-created sections | `sections`, `headings` |
| 5 | Deposits, withdrawals, value only | `asset_cost`, `valuations` |
| 6 | Interest when received | `interest_income` |
| 7 | Interest formats | `loan_terms.interest_basis` |
| 8 | Repayment styles | `loan_terms.style`, `emi_method` |
| 9 | Payments and reports | `loan.record_payment`, `loan_reports` |
| 10 | Closing | `loan.close`, `principal_only` |
| 11 | Lending partner declares default | `loan_event_rules` |
| 12 | Agreement, email code | `agreements`, `agreement_codes` |
| 13 | UPI and QR, never moves money | `payment_methods`, no payment integration |
| 14 | Reminders per loan | `loans.reminders_on` |
| 15 | Flexible joint deals | `deal_*` tables |
| 16 | Money on hold | `on_hold` |
| 17 | Out-of-pocket choice | `member.out_of_pocket.treatment` |
| 18 | Deal contributions setting | `books.deal_money_counts_as_contribution` |
| 19 | Splits | `profit_splits`, five methods |
| 20 | Units value freshness | `stale_value_days`, saved value dates |
| 21 | Non-response | `override_vote` |
| 22 | Corrections | `corrections` |
| 23 | Personal and partnership merge | `section.move` |
| 24 | Start date, labels, import | `books.start_date`, `verifications`, `imports` |
| 25 | Check any day | `checks` |
| 26 | Email or Google, no SMS | Better Auth configuration |
| 27 | First-time details | `complete_profile` |
| 28 | Profile | `profiles` and visibility columns |
| 29 | Finding people | `find_people` |
| 30 | Three channels | `notification_preferences`, `outbox` |
| 31 | Deletion | `request_deletion`, `finish_deletion` |
| 32 | AI | [17](17-ai-assistant.md) |
| 33 | Design | [16](16-design-system.md) |
| 34 | Data safety | [20](20-data-safety.md) |
| 35 | Operator access | `operator_access`, procedure |
| 36 | Zero cost | [03](03-free-services-and-limits.md) |
| 37 | Public sign-up | `SIGNUPS_OPEN`, launch checklist |
| 38 | Leaving later | Stake rule |
| 39 | Hosting | [D-01](01-decisions.md) |
| 40 | New contributions | `entry_acks`, `issues.blocks_split` |
| 41 | Removing members | `member_stake` |
| 42 | Installable website | [16 §13](16-design-system.md) |

## 4. Deliberately left for later

| Item | Already prepared |
|---|---|
| Leaving and settlement | Permanent member ids, capital and units |
| Stronger legal e-signature | `agreements.method` and versioned templates |
| Automatic statement matching | Imports create drafts, checks store evidence |
| Automatic value updates | Values arrive through `asset.update_value`, whoever sends it |
| Store apps | PWA and versioned API |
| Other AI languages | English is only in the prompt and parser |
| Voice input | The assistant takes text from any source |
