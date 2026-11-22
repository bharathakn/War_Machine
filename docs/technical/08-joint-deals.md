# 08 — Joint Deals (IPO Partnerships)

Implements Product Plan §15. Ledger lines are in [06](06-money-ledger.md#56-joint-deals).

## 1. Records

```mermaid
erDiagram
    deals ||--|{ deal_sides : "two or more sides"
    deals ||--o{ deal_accounts : "accounts used here"
    application_accounts ||--o{ deal_accounts : "reusable"
    deals ||--o{ deal_rounds : "one per IPO"
    deal_rounds ||--|{ deal_round_sides : "ratio snapshot"
    deal_rounds ||--o{ deal_applications : "per account"
    deal_applications ||--o{ deal_results : "allotted or not"
    deal_rounds ||--o{ deal_proceeds : "sales and charges"
    deals ||--o{ deal_transfers : "money between sides"
    deal_rounds ||--o{ deal_outcomes : "final shares"
```

One book **hosts** the deal and records facts. Exactly one side is "us". Every other side is a party that may be linked.

## 2. Three different questions, never mixed

| Question | Answer stored in | Affects profit share? |
|---|---|---|
| Whose account applied? | `deal_accounts` | **No** |
| Whose money was used? | `deal_applications.funded_by` | **No** |
| Who shares the result? | `deal_round_sides.share_ppm` | **Yes, only this** |

## 3. Setup

- Two sides default to 50:50. More sides default to equal. Shares must total 100%.
- A round copies the ratio when it opens. A later change affects only new rounds.
- An application account stores a label, holder, operator, institution and the responsible side. **No PAN, no full account numbers, no passwords.**
- A third-party holder is only a name. There is no field that could pay them a share.

## 4. A round

```mermaid
stateDiagram-v2
    [*] --> open: round created with ratio
    open --> finalised: every application resolved and every share sold
    open --> cancelled: nothing allotted and all released
    finalised --> settled: every balance is zero
    finalised --> open: correction creates a new revision
```

| Step | Facts saved | In our ledger |
|---|---|---|
| Money between sides | `deal_transfers` | Held-for-side, or deal-sent |
| Apply | One `deal_applications` row per account | Only if blocked from **our** bank |
| Result | `deal_results` | Release, or shares at cost |
| Sale | `deal_proceeds` with who collected it | Only if **we** collected it |
| Charge | `deal_proceeds` with kind `charge` | Only if **we** paid it |
| Finalise | `deal_outcomes` | Our share becomes income |
| Settle | `deal_transfers` | Clears settlement and held money |

If our money is sent to an account holder's own bank so they can apply, it is still "blocked" from our point of view until it returns.

## 5. Outcome

```text
For each side s:
  collected(s) = Σ (proceeds − charges − cost) for sales s received
               − Σ round charges s paid
G          = Σ collected
share(s)   = allocate(G, ratios)              largest remainder, exact
balance(s) = share(s) − collected(s)          + receives, − pays
Σ balance  = 0
```
Losses use the same formula.

### Who pays whom
Match payers to receivers in side order, paying the smaller of the two amounts each time. This needs at most *sides − 1* payments and clears every balance.

Our book records only payments that involve us. For payments between two other sides, the deal shows the instruction and stores the transfer fact.

## 6. Held money

- Received money goes into an automatic purpose named "Held for [side]".
- A gain waiting to be shared uses "IPO result to share". It isn't income and isn't free cash.
- "Kept for the next IPO" needs no entry. It simply remains held.
- One bank transfer can return held money and settle profit together. It is one entry with both breakdowns and two transfer facts.

### The plan's example

| Step | Held for X | We owe X | Our income |
|---|---|---|---|
| X sends ₹60,000 | 60,000 | 60,000 | 0 |
| ₹1,20,000 blocked | 0 in bank, it is blocked | 60,000 | 0 |
| Sold with ₹8,000 gain | 60,000 + 8,000 waiting | 68,000 until shared | 0 |
| Finalised 50:50 | 64,000 | **64,000** | **4,000** |
| Paid | 0 | 0 | 4,000 |

## 7. When the other side uses War Machine

- A linked person sees the deal projection: sides, rounds, applications by label, results, transfers and outcome. They don't see the host's banks or holdings.
- They can acknowledge or dispute any transfer, sale or outcome.
- If they choose "Keep this in my books", they pick one of their books. The host's changes then **offer drafts** there, through a mirror deal with the sides reversed. They choose their own accounts and confirm. Nothing posts by itself.

## 8. Corrections

Facts are permanent and corrected by reversal rows. After finalising, the correct order is: reverse settlement → reverse finalisation → fix facts → finalise with the next revision.

## 9. Rules to show on this screen

IPO rules in India reject applications paid from a third party's bank account or UPI ID, and allow one application per PAN. The setup screen says so in one neutral sentence. See [25](25-risks-and-legal-review.md).
