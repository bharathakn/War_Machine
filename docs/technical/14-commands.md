# 14 — Command Catalogue

Every action that changes money or a money fact. Each is one folder in `src/domain/commands/` with a schema and a `derive`, plus a fact loader on the server.

Common fields, not repeated below: `occurredOn` (required, never defaulted silently), `reference?`, `note?`, `attachmentIds?`, `verification?`.

A field marked `?` is optional. A missing required field produces a question, never a value.

---

## 1. Setup

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `setup.opening_balances` | `items[]`: cash by section and purpose, investments (cost?, value), holds, running loans, held for sides, owed to members | `opening_balance` | No |
| `setup.opening_contributions` | `members[]`: memberId, amount | `opening_contributions` | All |
| `setup.classify_difference` | amount, as prior profit or loss, explanation | `opening_classify` | All |

A difference that is really a contribution error uses `setup.opening_contributions` with a correction.

## 2. Members

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `member.contribute` | memberId, amount, to section, purpose?, origin? | `contribution` | No |
| `member.withdraw` | memberId, amount, from section and purpose | `withdrawal` | All |
| `member.payout` | memberId, amount, from section and purpose, splitId? | `payout` | All |
| `member.out_of_pocket` | memberId, amount, treatment (`contribution` or `owed_back`), categoryId?, linked section or loan? | `out_of_pocket` | No |
| `member.reimburse` | memberId, amount, from section and purpose | `reimbursement` | No |
| `member.owed_to_contribution` | memberId, amount | `reimbursement` | No |

## 3. Moving and spending

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `money.transfer` | amount, from (section, purpose), to (section, purpose), fee? | `transfer`, linked `charge` | No |
| `money.change_purpose` | amount, section, from purpose, to purpose | `purpose_change` | No |
| `money.charge` | amount, paid from bank **or** inside an app, categoryId?, linked section or loan? | `charge` | No |
| `money.income` | amount, to section and purpose, description | `other_income` | No |
| `hold.place` | amount, from, hold section, refundable | `hold_place` | No |
| `hold.release` | amount, hold section, to | `hold_release` | No |
| `hold.forfeit` | amount, hold section, categoryId? | `hold_forfeit` | No |

## 4. Investment, physical, other

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `asset.deposit` | sectionId, amount, from, native?, rate?, quantity? | `asset_deposit` | No |
| `asset.withdraw` | sectionId, amount, **whatWasIt** (`capital`, `profit`, `both`, `full_exit`), capitalPart for both, to, native?, quantity? | `asset_withdrawal` | No |
| `asset.update_value` | sectionId, asOf, value, native?, rate?, quantity? | Valuation | No, unless locked |
| `asset.correct_value` | valuationId, value or void, reason | Valuation | No, unless locked |

## 5. Loans

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `loan.give` | sectionId, borrower (party or new name), amount, source, terms, funders?, managerMemberId, payTo?, agreement, reminders, inviteUserId? | `loan_disbursed` | No |
| `loan.record_payment` | loanId, **principal**, **interest**, to section and purpose, settlement?, reportId?, route? | `loan_payment` | No |
| `loan.pay_funder` | loanId, funderId, amount, from | `loan_funder_paid` | No |
| `loan.close` | loanId, whenPrincipalLeft (`write_off` or `still_owed`) | `loan_write_off` or none | Lending partner for write-off |
| `loan.declare_default` | loanId, reason | `loan_write_off` | Lending partner |
| `loan.record_recovery` | loanId, amount, to | `loan_recovery` | No |
| `loan.change_terms` | loanId, effectiveOn, new terms | None | No |
| `loan.waive_due` | loanId, dueOn, component, reason? | None | No |
| `loan.change_manager` | loanId, memberId, reason | None | Manager or admin |
| `loan.reopen` | loanId, reason | Reversal if needed | No |

A loan charge is `money.charge` with the loan linked.

## 6. Joint deals

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `deal.create` | sectionId, name, sides[] with shares | None | No |
| `deal.open_round` | dealId, name, openedOn, shares? | None | No |
| `deal.transfer` | fromSide, toSide, amount, roundId?, kind (`hold`, `return`), our section? | `deal_transfer` | No |
| `deal.apply` | roundId, applications[]: account, applying side, amount, funding by side, our source? | `deal_block` | No |
| `deal.record_results` | roundId, results[]: application, outcome, shares?, cost? | `deal_release`, `deal_allot` | No |
| `deal.record_sale` | applicationId, shares, proceeds, charges, collected by, our section? | `deal_sale` | No |
| `deal.record_charge` | roundId, amount, paid by side, our source? | `deal_sale` | No |
| `deal.finalise` | roundId | `deal_finalise` | No |
| `deal.settle` | dealId, roundId?, fromSide, toSide, held part, profit part, our section? | `deal_settle` | No |
| `deal.cancel_round` | roundId, reason | `deal_release` | No |

## 7. Profit

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `profit.split` | from, to, basis, includeEarlier, method, customPercents? | `profit_split` | All |

A "withdraw" choice after a split creates a `member.payout` draft.

## 8. Corrections and resolution

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `entry.amend` | entryId, reason, replacement command, correctionId? | `reversal` and the original kind | If sensitive or locked |
| `entry.archive` | entryId, reason, correctionId? | `reversal` | If sensitive or locked |
| `entry.restore` | reversed entryId, reason | Original kind | If sensitive or locked |
| `issue.resolve_dispute` | issueId, resolution | None | All |

## 9. Moving a section

| Command | Fields | Entry kind | Approval |
|---|---|---|---|
| `section.move` | sectionId, targetBookId, value, asOf, target heading? | `section_move` in both books | All, then the owner presses "Move now" |

Allowed types: bank, investment, physical, hold, other. A bank moves at its balance.

## 10. Drafts offered by another book

| Command | Offered when | Becomes, after the recipient confirms |
|---|---|---|
| `linked.loan_funding` | A loan I co-funded is created | A loan in my book for my share |
| `linked.loan_share` | My share is collected or paid | A payment on that loan |
| `linked.deal_event` | A host records a deal fact | The same fact in my mirror deal |

These are the only types the database accepts from another book.

---

## 11. What every command must provide

1. Zod schema, with unknown fields refused.
2. Questions for every missing required field, in a sensible order.
3. `derive`, pure and deterministic.
4. A preview title in plain language, both sides and resulting balances.
5. Warnings: stale value, possible duplicate, negative bank, purpose shortfall.
6. Approval action and whether a locked period is touched.
7. A correction rule: what must be undone first, and which facts reverse with it.
8. Tests: a normal case, each question, each error, a reversal, a locked date.
9. An AI slot map, or an explicit "forms only".

## 12. Confirmation pipeline

```text
 1. session → rate limit → schema
 2. begin, set identity, lock book
 3. command already exists?  same body → return its result.  different → ID_REUSED
 4. load facts, derive
 5. questions or errors → save as draft, return them
 6. save draft with preview (the database computes the fingerprint)
 --- person confirms with the fingerprint ---
 7. begin, set identity, lock book, load facts, derive again
 8. effects differ → save new preview, 409
 9. approval → needs_approval, create approval with fixed voters, notify, commit
10. otherwise → write records, entries, lines, values, notify, posted, commit
11. after the response → dispatch messages
```
