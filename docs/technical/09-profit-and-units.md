# 09 — Profit and Units

Implements Product Plan §17, with corrections C1 and C11.

## 1. Terms

| Symbol | Meaning |
|---|---|
| `R(d)` | Realised profit up to date d: −Σ income and expense accounts |
| `U(d)` | Unrealised profit on date d: Σ (estimated value − cost) |
| `N(d)` | Pool value on date d: assets + liabilities + U |
| `C(m)` | A member's capital |
| `carried` | Unrealised profit already shared by earlier splits |

## 2. How much is being split

```text
r        = R(to) − R(from − 1)
earlier  = R(from − 1) − Σ realised part of all locked splits
realised = r + (earlier, if included; included by default)

if basis = realised only:
    carried_after = clamp(carried, min(0, U(to)), max(0, U(to)))
if basis = realised + unrealised:
    carried_after = U(to)

amount = realised + carried_after − carried
```

What this achieves:

| Case | Result |
|---|---|
| ₹500 unrealised was shared, later withdrawn as realised | Next realised-only split adds ₹0 for it. No double sharing |
| Shared unrealised gain later disappeared | The next split takes it back |
| An entry inside a locked period is corrected with approval | It appears as "earlier" in the next split |
| A period starts later than the last lock | The gap appears as "earlier" and is never lost |

`amount` may be negative. A loss is shared by the same method.

## 3. Period rules

- Default start: the day after the last locked split, or the book's start date.
- The start must be after the last lock. The end is today or earlier.
- Only one proposal can be open in a book.

## 4. The five methods

Participants are active admins and members who had joined by the end date. Viewers get nothing.

"Net contributed" = contributions − capital withdrawals. Profit payouts don't reduce it, and profit left in the pool doesn't increase it.

| Method | Weight | Unavailable when |
|---|---|---|
| Equal | 1 each | Never |
| By total contribution | max(0, net contributed on the end date) | All weights are zero |
| By time and amount | Σ over each day of max(0, net contributed that day) | All weights are zero |
| By units | Gains from units, §5 | Pool or a holding is negative |
| Custom % | Typed percentages, totalling 100% | Total isn't 100% |

The amount is divided by largest remainder, ties by joining order.

Money added on a day counts for that whole day.

## 5. Units, correctly

### 5.1 Why not "units ÷ all units"
A adds ₹1,000 and it earns ₹500, so the price becomes 1.5. B adds ₹1,500 and gets 1,000 units. Both now own half of the **pool**, but all ₹500 of **profit** is A's.

```text
gain(m) = units(m) × price − capital(m)
A: 1,000 × 1.5 − 1,000 = 500
B: 1,000 × 1.5 − 1,500 = 0
```

### 5.2 Replaying units
Replay from the last checkpoint in (date, position) order:

```text
on a member flow F (contribution +, withdrawal or payout −):
    U = all units, N = pool value immediately before this entry
    if U = 0: units change = F                      price 1
    else:     units change = round(F × U ÷ N)       at a scale of 10^12
allocations do not change units
```

- All flows inside one entry use one price.
- The value dates used are saved in `profit_splits.calculation`.
- An entry and its reversal, both inside the window, are omitted together.
- An approved late entry dated before the checkpoint is applied right after the checkpoint.
- If N ≤ 0 while units exist, or a holding would go negative, the units method is unavailable and the wizard says why.
- Replay needs the book's lines. Select only the columns it uses, and run it only in the split wizard, never on a dashboard. At 10,000 entries it takes 11 ms but transfers about 1.5 MB of the monthly allowance.
- `members` includes former members who ever had a capital line.

### 5.3 Gains at the end date
```text
equity(m) = allocate(N(to), units)          exact to the paisa
gain(m)   = equity(m) − C(m)
Σ gain    = undistributed realised + unrealised profit
```

### 5.4 Dividing the amount by gains
```text
amount = Σ gain              → each member gets exactly their gain
amount > 0, some gains > 0   → in proportion to positive gains
amount < 0, some gains < 0   → in proportion to negative gains
otherwise                    → in proportion to units
```
When realised-only profit is less than the total gain, each person's remaining gain stays with them for a later split.

### 5.5 Checkpoint after every split, whatever the method
```text
units method:   stake(m) = equity(m)
other methods:  stake(m) = capital after the split
                         + allocate(N − Σ capital after, that method's weights)
units_after(m) = stake(m)                   price resets to 1
```
Without this, choosing units after a custom split would silently undo what members agreed. A negative stake saves null, and units stay unavailable until the next valid checkpoint.

## 6. Wizard

| Step | Screen shows | Server |
|---|---|---|
| 0 Ready? | Open disputes, unresolved opening difference, open rounds, stale values, unacknowledged contributions | Blocks only the first two |
| 1 Period | Dates, "earlier" amount with a switch | Facts at the current watermark |
| 2 Include | Realised, or realised + unrealised | §2 |
| 3 Method | Five cards in plain words, with the result of each | §4–5 |
| 4 Preview | Every figure, weight, value date and share, step by step | Saves calculation and algorithm number |
| 5 Approve | Same preview for everyone | [10](10-workflows-and-states.md) |
| 6 Record | Allocation entry dated on the end date | Split `locked` |
| 7 Choose | Each member: withdraw or reinvest | Withdraw creates a payout draft needing all members |

## 7. What can stop a lock

| Code | Cause | Fix |
|---|---|---|
| `SPLIT_STALE` | An entry or value inside the period arrived after the preview | Propose again |
| `CONTRIBUTION_DISPUTED` | An open contribution dispute | Raiser resolves it, or all members approve a resolution |
| `OPENING_UNRESOLVED` | Starting difference isn't zero | Classify it |
| `SPLIT_NOT_BALANCED`, `SPLIT_SHARES_DIFFER` | Posted shares differ from approved shares | A bug. Nothing is saved |

Entries dated after the period don't make a proposal stale.

## 8. After locking

- Entries and values dated on or before the end date need all members.
- The locked split, its shares and its calculation never change.
- Changing a formula creates algorithm 2. Split number one will always explain itself with algorithm 1.

## 9. Figures shown elsewhere

| Where | Figure |
|---|---|
| Dashboard | Realised, unrealised, interest, spending, net realised, allocated, paid out, reinvested |
| Member card | Contributed, withdrawn, allocated, paid out, capital, share of contributions |
| My Home | Sum of capital per currency, with "unshared profit not included" beside it |

My Home does not estimate a share of unshared profit, because the method isn't decided until a split.
