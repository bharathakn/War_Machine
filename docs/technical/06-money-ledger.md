# 06 — The Ledger

The heart of War Machine. Implements Product Plan §11, §12, §13 and §16.

## 1. Basics

- An **entry** is one event. It has two or more **lines**.
- Each line has an **account**, a signed amount, and labels saying which section, purpose, member, loan or deal it concerns.
- **+ is debit and − is credit.** Lines always add up to zero.
- Users never see accounts or signs. They see "₹5,000 moved from Bank 1 to Loan — Borrower D".

| Class | + means | − means |
|---|---|---|
| Asset | We own more | We own less |
| Liability | We owe less | We owe more |
| Equity | Member stake goes down | Member stake goes up |
| Income | Income reduced | Income earned |
| Expense | Spent | Spending reversed |

## 2. Number rules

| Rule | Detail |
|---|---|
| Storage | `bigint` minor units of the book currency |
| JSON | Strings: `"1000000"` is ₹10,000.00 |
| Input | Accept `10000`, `10,000`, `1,00,000.50`. Refuse more decimals than the currency allows |
| Percentages | Parts per million: 2% = `20000`, 50% = `500000` |
| Rounding one value | Half away from zero |
| Dividing among people | Largest remainder. A tie goes to the earlier position. Always exact |
| Foreign currency | Store native amount, rate and book amount. Never fetch or guess a rate |
| Line limit | ±10¹⁵ minor units |

## 3. The account list

| Account | Class | Labels required | Plain meaning |
|---|---|---|---|
| `cash` | asset | section (bank), optional purpose | Money in a bank or as cash |
| `asset_cost` | asset | section (investment, physical, other) | Money put into that thing and still there |
| `on_hold` | asset | section (hold) | Locked but still ours |
| `ipo_blocked` | asset | deal, round, application | Blocked for an application |
| `ipo_shares` | asset | deal, round, application | Allotted and not yet sold, at cost |
| `loan_receivable` | asset | loan | Whole principal the borrower owes |
| `deal_sent` | asset | deal, side | Our money held by another side |
| `deal_settlement` | asset | deal, side | + they pay us, − we pay them |
| `member_payable` | liability | member | Owed back to a member |
| `held_for_side` | liability | deal, side | Held on behalf of another side |
| `deal_pending` | liability | deal, round | Deal result not yet shared |
| `funder_at_risk` | liability | loan, funder | Co-funder's principal still lent |
| `funder_payable` | liability | loan, funder | Collected for a co-funder, not yet paid |
| `capital_contribution` | equity | member | Money added |
| `capital_withdrawal` | equity | member | Money taken out |
| `capital_payout` | equity | member | Profit paid out |
| `capital_allocation` | equity | member | Profit or loss allocated |
| `profit_allocated` | equity | none | Other side of an allocation |
| `opening_difference` | equity | none | Unexplained at start |
| `interest_income` | income | loan | Interest received |
| `investment_gain` | income | section | Realised gain or loss |
| `deal_profit` | income | deal, round | Our share of a deal |
| `other_income` | income | none | Other money received |
| `prior_profit` | income | none | Agreed profit from before the start |
| `spending` | expense | optional category, section, loan | Money gone |
| `loan_writeoff` | expense | loan | Our principal lost |

Users' sections and categories are labels on lines. This list never changes when a user creates something.

## 4. Purposes

- A purpose is a label on `cash` lines only. No label means **free to use**.
- Changing a purpose is two cash lines in the same section.
- System purposes ("Held for Group X", "IPO result to share") keep other people's money out of free cash.
- A purpose cannot be negative in any account.
- When money leaves a purpose, the preview shows the new amount against its target. The dashboard's "where it went" list is the purpose's outgoing lines since it last met its target.

---

## 5. Recipes

`A` is an amount. Each row is one entry.

### 5.1 Starting

| Action | Lines | Approval |
|---|---|---|
| Starting bank balance | cash +A · opening_difference −A | No |
| Starting investment | asset_cost +cost · opening_difference −cost, then a value update. If cost is unknown, cost = current value, labelled Estimated | No |
| Starting hold | on_hold +A · opening_difference −A | No |
| Loan already running | loan_receivable +outstanding · funder_at_risk −co-funders' part · opening_difference −our part | No |
| Already held for another side | cash(held purpose) +A · held_for_side −A | No |
| Already owed to a member | opening_difference +A · member_payable −A | No |
| Starting contributions | opening_difference +total · capital_contribution(each member) −theirs | **All** |
| Agreed earlier undistributed profit | opening_difference +A · prior_profit −A. Signs swap for a loss | **All** |

Until members approve, starting contributions show as "Estimated" from the pending command and count for nothing. A split cannot finish while `opening_difference` is non-zero.

### 5.2 Members

| Action | Lines | Approval |
|---|---|---|
| Add money | cash +A · capital_contribution −A | No. Acknowledge or dispute |
| Withdraw | capital_withdrawal +A · cash −A | **All** |
| Profit payout | capital_payout +A · cash −A. No more than allocated profit not yet paid | **All** |
| Cost from own pocket, as contribution | spending +A · capital_contribution −A | No |
| Cost from own pocket, owed back | spending +A · member_payable −A | No |
| Pay the member back | member_payable +A · cash −A | No |
| Turn owed money into contribution | member_payable +A · capital_contribution −A | No. Acknowledge or dispute |

### 5.3 Moving money

| Action | Lines |
|---|---|
| Between banks | cash(to) +A · cash(from) −A |
| Change purpose | cash(section, new purpose) +A · cash(section, old purpose) −A |
| Charge from bank | spending +A · cash −A |
| Put on hold | on_hold +A · cash −A |
| Release hold | cash +A · on_hold −A |
| Hold not returned | spending +A · on_hold −A |
| Bank interest, dividend to bank, other income | cash +A · other_income −A |

A transfer with a fee is two linked entries: the transfer and the charge. So is a currency conversion: the transfer, plus a linked income or charge for the difference.

Each entry kind has a fixed list of accounts it may touch (`entry_kinds.accounts`). A transfer can use only `cash`, so it can never create income.

### 5.4 Investment, physical and other sections

`value_delta` is the change to the value shown inside the app.

| Action | Lines | value_delta |
|---|---|---|
| Deposit A | asset_cost +A · cash −A | +A |
| Withdraw P, of which R was money put in | cash +P · asset_cost −R · investment_gain −(P − R) | −P |
| Fee taken inside the app, f | spending +f · asset_cost −f | −f |
| Full exit | As withdrawal, with R = all remaining cost | −P |
| Update value | No entry. A `valuations` row | none |

The withdrawal form asks **"What was this?"**: money I put in, profit, both, or full exit. It shows the most that can be money put in. It never guesses.

Physical assets add `quantity` to the same line.

### 5.5 Loans

P = principal, i = interest. `self` is this book's share and `f` is a co-funder's.

| Action | Lines |
|---|---|
| Give a loan | loan_receivable +P · cash −P |
| Co-funded, co-funder's money came to us | loan_receivable +P · cash(received in) +Pf · cash(paid from) −P · funder_at_risk −Pf |
| Co-funded, co-funder paid borrower directly | loan_receivable +P · cash −Pself · funder_at_risk −Pf |
| Payment | cash +(p + i) · loan_receivable −p · interest_income −iself · funder_payable −(pf + if) · funder_at_risk +pf. The co-funder's cash gets a held purpose |
| Pay co-funder | funder_payable +A · cash(held) −A |
| Borrower paid co-funder directly | As payment, with no cash and no funder_payable for that part |
| Write off w | loan_writeoff +wself · funder_at_risk +wf · loan_receivable −w |
| Recover after write-off r | cash +r · loan_writeoff −rself · funder_payable −rf. No more than was written off |
| Loan charge | spending(loan) +A · cash −A |
| Close, or "still owed" | No entry. A loan event |

A member who funds personally: if the partnership setting says it counts, `funder_at_risk` is replaced by `capital_contribution`. Otherwise the member is a co-funder.

### 5.6 Joint deals

| Action | Lines |
|---|---|
| Receive another side's money | cash(held purpose) +A · held_for_side −A |
| Send our money to another side | deal_sent +A · cash −A |
| Block from our bank | ipo_blocked(application) +A · cash(each funding purpose) −part |
| Another side applies from its bank | No entry. A deal fact |
| Not allotted | cash(original purposes) +A · ipo_blocked −A |
| Allotted | ipo_shares +cost · cash +excess · ipo_blocked −A |
| Sold into our bank, net gain G | cash +cost (original purposes) · cash(result purpose) +G · ipo_shares −cost · deal_pending −G |
| Sold into our bank at a loss L | cash +(cost − L), free part absorbs the loss first · ipo_shares −cost · deal_pending +L |
| Another side's application sold into our bank | cash(held purpose) +cost · cash(result purpose) +G · held_for_side −cost · deal_pending −G |
| Our application sold into another side's bank | deal_sent +cost · ipo_shares −cost. The gain is theirs to report until finalising |
| Round charge paid by us | deal_pending +A · cash(result purpose, or free) −A |
| Finalise: collected here C, our share S | deal_pending +C · deal_profit −S · deal_settlement(each other side) ±its amount, plus a cash purpose relabel |
| Pay settlement | deal_settlement +A · cash −A |
| Receive settlement | cash +A · deal_settlement −A |
| Return held money | held_for_side +A · cash(held) −A |
| Our money returned | cash +A · deal_sent −A |

### 5.7 Profit split and moving a section

| Action | Lines | Approval |
|---|---|---|
| Lock a split | profit_allocated +total · capital_allocation(each) −share. Signs swap for a loss, zero shares are omitted | **All** |
| Personal → partnership, personal book | capital_withdrawal +V · asset_cost −cost · investment_gain −(V − cost) | Owner |
| Personal → partnership, partnership book | asset_cost +V · capital_contribution −V | **All** |
| Partnership → personal, partnership book | capital_withdrawal +V · asset_cost −cost · investment_gain −(V − cost) | **All** |
| Partnership → personal, personal book | asset_cost +V · capital_contribution −V | Owner |

A section move touches two books. After approval, the section's owner presses "Move now", so one person with rights in both books writes both entries in one transaction. Loans and deals can't be moved.

---

## 6. Formulas

### Balance
```text
balance = Σ amount_minor of lines, entries dated on or before D
```
There is no stored balance column.

### Investment value
```text
cost      = Σ asset_cost.amount_minor
value     = no value yet ? cost
            : max(0, latest value + Σ value_delta that happened after it)
deposited = Σ value_delta of deposits and incoming moves
withdrawn = −Σ value_delta of withdrawals and outgoing moves
unrealised     = value − cost
profit shown   = value + withdrawn − deposited        (Plan §13)
```
"After" means later date, or the same date and a later position. A corrected value keeps the position of the value it replaces. A reversal sits where its original sat.

### Dashboard
| Figure | Formula |
|---|---|
| Bank | Σ cash |
| Free cash | Σ cash with no purpose |
| Reserved | Σ cash with a user purpose |
| Held for others | Σ cash with a system purpose |
| On hold | Σ on_hold |
| Invested | Σ estimated values |
| Blocked | Σ ipo_blocked + ipo_shares |
| Lent out (our share) | Σ loan_receivable + funder_at_risk |
| Owed to us | Σ deal_sent + positive deal_settlement |
| Owed by us | −Σ member_payable, held_for_side, funder_payable, deal_pending, plus negative deal_settlement |
| Interest received | −Σ interest_income |
| Spent | Σ spending |
| Realised profit | −Σ all income and expense accounts |
| Unrealised | Σ (value − cost) |
| Allocated | Σ profit_allocated |
| Paid out | Σ capital_payout |
| Reinvested | Allocated − paid out |
| Member capital | −Σ of that member's four `capital_*` accounts |
| **Total value** | Σ assets + Σ liabilities + unrealised |

Free cash is also shown as "after what we owe" whenever "owed by us" includes money without a held purpose.

For a period: figure at the end date − figure at the day before the start. `prior_profit` is always shown on its own "Before start" line.

### The identity that must always hold
```text
total value = member capital + realised − allocated + unrealised + opening difference
```
The integrity check tests it for every book.

---

## 7. Invariants and who enforces them

| # | Invariant | Enforced by |
|---|---|---|
| L1 | At least two lines, totalling zero | Database, at commit |
| L2 | Entries and lines never change | Database |
| L3 | Lines are added only by the transaction that made the entry | Database |
| L4 | Nothing posts without a confirmed command | Database, at commit |
| L5 | A command cannot post again | Database |
| L6 | Protected equity lines need an approval | Database |
| L7 | An approved command posts exactly the approved effects | Database |
| L8 | No date before the start, after today, or inside a locked period without approval | Database |
| L9 | Reversals are exact, once only, on the original's date | Database |
| L10 | No purpose below zero | Database |
| L11 | No line points into another book | Composite foreign keys |
| L12 | The card amount cannot exceed what moved | Database |
| L13 | A transfer never creates income or capital. Each kind touches only its own accounts | Database |
| L14 | Principal never becomes income | Engine, tests, principal integrity check |
| L15 | Payout ≤ unpaid allocated profit, recovery ≤ written off, R ≤ cost | Engine and tests |
| L16 | A new contribution or amount owed to a member comes only from real money or a real cost, never from profit or other people's money | Database |
| L17 | A transfer can't turn held money into free cash | Database |
| L18 | A replacement requires the original to be reversed, and an allocation requires a locked split | Database |

## 8. Corrections

- A correction is a **reversal** (exact opposite, same date, reason) plus, for an amendment, a **replacement** linked by `replaces_entry_id`.
- "Archive" is a reversal hidden from the default timeline. "Restore" posts a copy as a replacement.
- An entry with dependants is corrected last. A loan can't be reversed while payments exist, and the preview lists what must be undone first.
- Domain facts (loan event, deal result) are reversed in the same transaction.
- A profit split is never reversed. Differences flow into the next split.

## 9. Warnings that don't block

| Situation | Result |
|---|---|
| Bank goes negative | Warning and a "missing record" issue |
| Value older than the book's setting (7 days) before a contribution or withdrawal | Prompt to update. Can be skipped, and the dates used are shown |
| Possible duplicate: same day, amount and accounts | Ask before confirming |
| Contribution recorded for someone else | That person is notified first |
| A backdated entry affects a pending split | The split must be proposed again |

## 10. Foreign currency

- A book has one currency for totals and it never changes.
- A foreign section stores native amounts and rates on lines and values. The book amount is kept at the rate entered.
- Investment values in foreign currency are entered with a rate, so currency gains appear as unrealised profit.
- Foreign bank balances stay at recorded cost until converted. The difference at conversion is recorded as a gain or a charge chosen by the user.
- My Home never adds different currencies together. It shows one total per currency.
