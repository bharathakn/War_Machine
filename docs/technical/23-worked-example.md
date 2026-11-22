# 23 — Worked Example, with Real Figures

The story in Product Plan §30, run through the tested schema on Postgres 18. Every number below was printed by the database. All amounts are rupees.

The plan's story gave no starting balances, so these are assumed for the example:

| Item | Amount |
|---|--:|
| Bank 1, free | 80,000 |
| Bank 1, IPO reserve | 15,000 |
| Bank 2 | 20,000 |
| US Stocks — Broker 3, money put in | 25,000 |
| Silver | 10,000 |
| **Total** | **1,50,000** |
| Partner A's contribution | 60,000 |
| Partner B's contribution | 90,000 |

The start date is 1 Dec 2025, so every event is in the past. Interest of 180 is also received from February to May.

---

## 1. What happens

| Step | Who | Command | Approval | Entry, in ledger words |
|---|---|---|---|---|
| 3a | A | `setup.opening_balances` | No | cash +1,15,000 · asset_cost +35,000 · opening_difference −1,50,000 |
| 3b | A, then B | `setup.opening_contributions` | Both | opening_difference +1,50,000 · contribution A −60,000 · B −90,000 |
| 4 | A | `member.contribute` | No | cash +10,000 · contribution A −10,000 |
| 5 | B | `loan.give` | No | loan_receivable +9,000 · cash (IPO reserve) −9,000 |
| 6 | D reports, B confirms | `loan.record_payment` | Lender | cash +180 · interest_income −180 |
| 7 | A | `asset.update_value` | No | Value 27,500. No entry |
| 8a | A | `deal.transfer` | No | cash (held for X) +60,000 · held_for_side −60,000 |
| 8b | A | `deal.apply` | No | ipo_blocked +1,20,000 · cash held −60,000 · cash free −60,000 |
| 8c | A | `deal.record_results` | No | blocked −1,20,000 · shares +15,000 · cash held +45,000 · cash free +60,000 |
| 8d | A | `deal.record_sale` | No | cash held +15,000 · cash result +8,000 · shares −15,000 · pending −8,000 |
| 8e | A | `deal.finalise` | No | pending +8,000 · deal_profit −4,000 · settlement −4,000 |
| 8f | A | `deal.settle` | No | held_for_side +60,000 · settlement +4,000 · cash held −64,000 |
| 9 | B | `member.out_of_pocket` | No | spending +300 · member_payable B −300 |
| 10b | A | `profit.split` | Waiting for B | Nothing yet |
| 11 | B | `loan.record_payment`, `loan.close` | No | cash (IPO reserve) +9,000 · loan_receivable −9,000 |
| 10c | A, for B after 7 days | Override, execute | Recorded as override | profit_allocated +4,600 · allocation A −2,012.50 · B −2,587.50 |

Step 11 (10 June) falls between proposing the split (5 June) and locking it (12 June). It is dated after the period, so the proposal is **not** stale.

---

## 2. The dashboard after each step

### Where the money is

| Step | Bank | Free | IPO reserve | Held for others | Invested | Blocked | Lent out |
|---|--:|--:|--:|--:|--:|--:|--:|
| 3a Starting balances | 1,15,000 | 1,00,000 | 15,000 | 0 | 35,000 | 0 | 0 |
| 3b Both approve contributions | 1,15,000 | 1,00,000 | 15,000 | 0 | 35,000 | 0 | 0 |
| 4 Partner A adds 10,000 | 1,25,000 | 1,10,000 | 15,000 | 0 | 35,000 | 0 | 0 |
| 5 Loan 9,000 from IPO reserve | 1,16,000 | 1,10,000 | 6,000 | 0 | 35,000 | 0 | 9,000 |
| 6 Borrower D reports 180 interest | 1,16,180 | 1,10,180 | 6,000 | 0 | 35,000 | 0 | 9,000 |
| 7 Broker 3 value 27,500 | 1,16,180 | 1,10,180 | 6,000 | 0 | 37,500 | 0 | 9,000 |
| 8a Group X sends 60,000 | 1,76,180 | 1,10,180 | 6,000 | 60,000 | 37,500 | 0 | 9,000 |
| 8b 1,20,000 blocked | 56,180 | 50,180 | 6,000 | 0 | 37,500 | 1,20,000 | 9,000 |
| 8c One allotment, rest released | 1,61,180 | 1,10,180 | 6,000 | 45,000 | 37,500 | 15,000 | 9,000 |
| 8d Sold, 8,000 waiting to be shared | 1,84,180 | 1,10,180 | 6,000 | 68,000 | 37,500 | 0 | 9,000 |
| 8e Result shared: owe Group X 64,000 | 1,84,180 | 1,14,180 | 6,000 | 64,000 | 37,500 | 0 | 9,000 |
| 8f Group X paid 64,000 | 1,20,180 | 1,14,180 | 6,000 | 0 | 37,500 | 0 | 9,000 |
| 9 Partner B pays 300 charge | 1,20,360 | 1,14,360 | 6,000 | 0 | 37,500 | 0 | 9,000 |
| 10a Interest to May | 1,20,900 | 1,14,900 | 6,000 | 0 | 37,500 | 0 | 9,000 |
| 10b Split proposed (nothing counted yet) | 1,20,900 | 1,14,900 | 6,000 | 0 | 37,500 | 0 | 9,000 |
| 11 Loan closed without last interest | 1,29,900 | 1,14,900 | 15,000 | 0 | 37,500 | 0 | 0 |
| 10c Approved after 7 days, locked | 1,29,900 | 1,14,900 | 15,000 | 0 | 37,500 | 0 | 0 |

### Owed and earned

| Step | We owe | Interest | Spent | Realised | Unrealised |
|---|--:|--:|--:|--:|--:|
| 3a Starting balances | 0 | 0 | 0 | 0 | 0 |
| 3b Both approve contributions | 0 | 0 | 0 | 0 | 0 |
| 4 Partner A adds 10,000 | 0 | 0 | 0 | 0 | 0 |
| 5 Loan 9,000 from IPO reserve | 0 | 0 | 0 | 0 | 0 |
| 6 Borrower D reports 180 interest | 0 | 180 | 0 | 180 | 0 |
| 7 Broker 3 value 27,500 | 0 | 180 | 0 | 180 | 2,500 |
| 8a Group X sends 60,000 | 60,000 | 180 | 0 | 180 | 2,500 |
| 8b 1,20,000 blocked | 60,000 | 180 | 0 | 180 | 2,500 |
| 8c One allotment, rest released | 60,000 | 180 | 0 | 180 | 2,500 |
| 8d Sold, 8,000 waiting to be shared | 68,000 | 180 | 0 | 180 | 2,500 |
| 8e Result shared: owe Group X 64,000 | 64,000 | 180 | 0 | 4,180 | 2,500 |
| 8f Group X paid 64,000 | 0 | 180 | 0 | 4,180 | 2,500 |
| 9 Partner B pays 300 charge | 300 | 360 | 300 | 4,060 | 2,500 |
| 10a Interest to May | 300 | 900 | 300 | 4,600 | 2,500 |
| 10b Split proposed (nothing counted yet) | 300 | 900 | 300 | 4,600 | 2,500 |
| 11 Loan closed without last interest | 300 | 900 | 300 | 4,600 | 2,500 |
| 10c Approved after 7 days, locked | 300 | 900 | 300 | 4,600 | 2,500 |

### Stakes

| Step | Opening difference | Members’ capital | Allocated | Total value |
|---|--:|--:|--:|--:|
| 3a Starting balances | 1,50,000 | 0 | 0 | 1,50,000 |
| 3b Both approve contributions | 0 | 1,50,000 | 0 | 1,50,000 |
| 4 Partner A adds 10,000 | 0 | 1,60,000 | 0 | 1,60,000 |
| 5 Loan 9,000 from IPO reserve | 0 | 1,60,000 | 0 | 1,60,000 |
| 6 Borrower D reports 180 interest | 0 | 1,60,000 | 0 | 1,60,180 |
| 7 Broker 3 value 27,500 | 0 | 1,60,000 | 0 | 1,62,680 |
| 8a Group X sends 60,000 | 0 | 1,60,000 | 0 | 1,62,680 |
| 8b 1,20,000 blocked | 0 | 1,60,000 | 0 | 1,62,680 |
| 8c One allotment, rest released | 0 | 1,60,000 | 0 | 1,62,680 |
| 8d Sold, 8,000 waiting to be shared | 0 | 1,60,000 | 0 | 1,62,680 |
| 8e Result shared: owe Group X 64,000 | 0 | 1,60,000 | 0 | 1,66,680 |
| 8f Group X paid 64,000 | 0 | 1,60,000 | 0 | 1,66,680 |
| 9 Partner B pays 300 charge | 0 | 1,60,000 | 0 | 1,66,560 |
| 10a Interest to May | 0 | 1,60,000 | 0 | 1,67,100 |
| 10b Split proposed (nothing counted yet) | 0 | 1,60,000 | 0 | 1,67,100 |
| 11 Loan closed without last interest | 0 | 1,60,000 | 0 | 1,67,100 |
| 10c Approved after 7 days, locked | 0 | 1,64,600 | 4,600 | 1,67,100 |

Things to notice:
- **Rows 9 and 10a** include the monthly interest received since the row before.
- **Step 5:** the reserve falls to 6,000 and neither profit nor total value moves.
- **Step 8a:** 60,000 arrives, and free cash and total value don't move.
- **Step 8d:** the 8,000 gain isn't profit until the round is shared.
- **Step 8e:** profit rises by exactly 4,000, and 64,000 is owed to Group X.
- **Step 11:** principal returns and realised profit does not move.
- **Step 10c:** the split moves 4,600 into capital and total value does not change.

---

## 3. The split, by units

| | Partner A | Partner B | Total |
|---|--:|--:|--:|
| Units. All money came in at price 1 | 70,000 | 90,000 | 1,60,000 |
| Value of units on 5 June | 73,106.25 | 93,993.75 | 1,67,100 |
| Capital before | 70,000 | 90,000 | 1,60,000 |
| Gain so far | 3,106.25 | 3,993.75 | 7,100 |
| **Realised-only split** | **2,012.50** | **2,587.50** | **4,600** |
| Capital after | 72,012.50 | 92,587.50 | 1,64,600 |
| Gain left for later | 1,093.75 | 1,406.25 | 2,500 |

The amount: realised 900 interest + 4,000 IPO − 300 charge = **4,600**. The 2,500 unrealised gain is left for later.

---

## 4. Final check

```text
total value = capital + realised − allocated + unrealised + opening difference
1,67,100 = 1,64,600 + 4,600 − 4,600 + 2,500 + 0
```

The integrity check returned no problems.

---

## 5. What each person sees at the end

| Person | Sees |
|---|---|
| Partner A, Partner B | All of the above. B also sees "Partnership owes you 300" |
| Borrower D | One loan: 9,000, five payments of 180, principal returned, closed, agreement. No banks, reserve or totals |
| Group X | One deal: accounts by label, one allotment, 8,000 gain, 4,000 share, 64,000 paid |
| Anyone else | Nothing |
