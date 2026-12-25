# Finding your way around

[Handbook](README.md) · [Practice walkthrough](practice.md)

## From sign-in to an account

1. Open the website and use the profile or sign-in controls. Complete verification and profile setup when prompted.
2. Open **Dashboard → My books**. Your personal ledger has a full card alongside the partnerships. Use **Create partnership** to add a shared book. An invitation is still needed to add another user.
3. Select the book. Check the name in the breadcrumb and the currency before entering anything. A new book needs an opening date in **Setup**.
4. Choose a category card to see its accounts or activity. Select an account to inspect its balance and transactions. Use the breadcrumb to return to the containing book.
5. Use the **Current book** selector at the bottom to switch contexts. Check it again before posting. Browser Back may skip tab changes because the workspace replaces the current history entry.

## Reading the numbers

| Label or area | Meaning |
|---|---|
| My current investment | Your recorded capital across the relevant partnerships. Compare like currencies. |
| Total across partnerships | Whole partnership values. Your share is already represented within those books. |
| Partnership value | The book’s overall position, including assets and obligations. Moving cash to an investment changes its location. |
| My share | Your recorded partner capital. Unallocated gains can make the sum of partners’ capital different from the book value. |
| Free cash | Unrestricted cash. A bank total can include funds with restrictions. |
| Realised profit | Recognised results such as realised investment gains, interest and allocated deal results after relevant expenses. |
| Unrealised gain or loss | The change still reflected in the value of holdings. A valuation can change it without moving bank cash. |
| Personal ledger value | Value in your own book. The additional personal overview also summarises your interests elsewhere. |

**Example.** If the two capital cards show ₹15,475 and ₹4,475, their sum is ₹19,950. A ₹500 gain still sitting in a holding can bring the partnership value to ₹20,450. That difference alone is not a missing deposit.

## Below the cards

* **Add entry** opens the general form and saved drafts. **Rearrange** changes your display order where offered. **Timeline** and **Setup** are shortcuts.
* **Partnership performance** compares the displayed period with all time. Inspect realised results, unrealised changes, interest, spending, net result and allocation choices. Some rows are components of other totals. Avoid adding the entire column together.
* **Book activity** links to issues, approvals and your drafts. A pending vote and a saved draft require different actions.
* **Purpose targets** track progress from the combined Cash & Bank balance. ₹15,950 toward ₹1,00,000 leaves ₹84,050. Moving money between two banks in that book leaves this progress unchanged. Multiple goals may reference the same cash. This display does not set funds aside.
* **Where the money is** separates account locations, restrictions, money owed and amounts held for other people. Loan and IPO panels show operational counts alongside money.
* **Partner capital** opens individual histories. **Recent activity** shows a short selection. **Profit splitting** opens the separate split workflow and its history before **Export this book**.

## Personal ledger and shortcuts

The personal screen groups your position by currency. Partnership capital, amounts owed to you and linked borrowing have separate meanings. **Needs my attention** can take you into another book. Personal accounts and a partnership’s IPO application accounts have separate scopes.

The workspace navigation includes Home, Partnerships, Add entry, Me, Holdings, Timeline, Approvals, Checks, Setup and Notifications where available. Open **Loans** and **IPOs** through their category cards. Lending starts inside Loans. The profile menu includes account actions.

## Customising the screen

Use **Edit** on a category to change its displayed name. For example, rename US Stock Market to International Stock Market. Routing continues to use the original category key. Creating a broker and renaming the category are separate actions. Use the account or record’s own edit control to rename that item. Changing a holder can affect IPO eligibility.

Use **Rearrange** on supported lists and save the order. The preference belongs to the signed-in person. It does not reorder another member’s view, change a historical sequence or change allocation weights. Transaction history retains its date ordering.

**Implementation** · [Workspace](../../src/ui/workspace.tsx) · [Overview](../../src/ui/book-overview.tsx) · [Personal home](../../src/ui/personal-home.tsx) · [Ordering](../../src/ui/list-order.tsx) · [Category keys](../../src/contracts/categories.ts) · [Theme](../handoff/THEME.md)
