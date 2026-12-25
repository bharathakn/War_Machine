# Brokers, commodities and other holdings

[Handbook](README.md) · [Daily money](money.md)

## Choose the right container

* A **category** is a dashboard destination such as Indian Stock Market, US Stock Market, Commodities or Cash & Bank. Display names are editable.
* A **section** is an account inside a book, such as a broker, bank or gold holding. A holder records who keeps it. Ownership of the partnership capital is tracked separately.
* A **heading** groups sections in Holdings. Use it to organise existing or new sections and compare deposited, withdrawn, current value and result. Moving a section under a heading does not move its cash.
* The underlying commodity section type can still be named `physical` in code. The visible category can include digital gold. Specify a clear unit if you want quantity tracking.

## A broker from deposit to withdrawal

1. Open the market card and choose **Add broker**. Enter the name, default statement currency and holder if applicable. Use **Add account** for other account types.
2. Open the broker. **Record deposit** selects the investment and bank. Choose the transaction currency for an investment movement. Enter the native amount and rate when conversion is needed. Check the book-currency equivalent.
3. Enter **Charges** if a separate fee applies. For example, USD 50 at ₹92 per USD gives ₹4,600 invested. A separate ₹40 fee brings the bank outflow to ₹4,640. The fee is spending. Avoid entering a charge again if it is already included in another figure.
4. **Update value** records a dated statement value. A value of ₹5,100 against ₹4,600 cost gives ₹500 unrealised gain in this simplified case. No additional deposit occurred.
5. **Record withdrawal** distinguishes proceeds from principal cost removed. A complete sale returning ₹5,100 with ₹4,600 principal recognises ₹500 before expenses. On a partial sale, use the cost for the part sold. Check remaining cost and value afterward.
6. Review **Transaction history**, expand the type for details and use **Full timeline** for corrections. Review the latest valuation date before relying on the summary.

## Currency and quantity rules

Book currency is the common reporting unit. Statement currency describes the section. A broker movement can carry its own trade currency, so one broker can have deposits in different currencies. This does not create separate live portfolios or fetch rates. Preserve the actual rate and native amount for each entry. Valuations are a separate operation. Loan and IPO bank paths require book-currency banks.

Use consistent units for quantities, for example grams throughout one silver account. The command parser accepts up to eight fractional digits for these quantities. IPO share inputs have separate precision. A backdated change must leave a valid quantity history. **Correct a holding valuation** replaces or voids a recorded valuation with a reason. Changing market value is separate from correcting the cash entry.

## Moving an eligible section between books

Use the partnership **Setup** move controls. Select source and destination, identify the section and review the effective date, amounts, quantity and destination holder where relevant. Check both books and complete the approval flow. A move is a coordinated change in two ledgers. Never reproduce it by deleting the source and creating an unconnected copy. The server checks eligibility, dates and access for both sides.

**Implementation** · [Market UI](../../src/ui/markets.tsx) · [Holdings](../../src/server/holdings.ts) · [Currency conversion](../../src/server/fx.ts) · [Quantity checks](../../src/server/physical.ts) · [Moves](../../src/server/moves.ts) · [Broker movement migration](../../db/migrations/38_broker_movements.sql)
