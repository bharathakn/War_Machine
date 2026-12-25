# Financial command and field catalogue

[Handbook](README.md) · [Request lifecycle](engineering.md) · [`src/contracts/commands.ts`](../../src/contracts/commands.ts) · [`src/domain/commands/parse.ts`](../../src/domain/commands/parse.ts)

This snapshot lists 47 command definitions and 61 field definitions. These are contract names. The entry form filters actions, supplies context, changes some labels and hides inapplicable options. A field marked optional here can be required by a particular event. For example, a cash movement in our IPO book needs a bank.

Every command requires `occurredOn` in YYYY-MM-DD. All accept `note` and some require it. Fields below are the additional declarations from the contract. Payload values are strings. Use UUID references for selected records. Do not submit display names in their place.

| Command | Meaning | Required | Optional |
|---|---|---|---|
| `setup.opening_cash` | Opening bank balance | `bank`, `amountMinor`, `verification` | `purpose` |
| `setup.opening_asset` | Opening investment | `asset`, `costMinor`, `valueMinor`, `verification` | `units` |
| `setup.opening_capital` | Opening partner contribution | `member`, `amountMinor`, `verification` | — |
| `setup.opening_hold` | Opening money on hold | `hold`, `amountMinor`, `verification` | — |
| `setup.opening_payable` | Opening amount owed to a partner | `member`, `amountMinor`, `verification` | — |
| `setup.classify_difference` | Classify opening difference | `amountMinor`, `direction`, `note` | — |
| `member.contribute` | Member contribution | `member`, `bank`, `amountMinor` | `purpose` |
| `member.withdraw` | Capital withdrawal | `member`, `bank`, `amountMinor` | `purpose` |
| `member.payout` | Profit payout | `member`, `bank`, `amountMinor` | `purpose`, `payoutSplit` |
| `member.out_of_pocket` | Out-of-pocket expense | `member`, `amountMinor`, `treatment` | — |
| `member.reimburse` | Reimburse a partner | `member`, `bank`, `amountMinor` | `purpose` |
| `member.owed_to_contribution` | Convert reimbursement to capital | `member`, `amountMinor` | — |
| `money.transfer` | Transfer between accounts | `bank`, `otherBank`, `amountMinor` | `purpose`, `otherPurpose` |
| `money.change_purpose` | Change a reserve | `bank`, `amountMinor` | `purpose`, `otherPurpose` |
| `money.charge` | Expense or fee | `bank`, `amountMinor` | `purpose` |
| `money.income` | Other income | `bank`, `amountMinor`, `note` | `purpose` |
| `hold.place` | Place money on hold | `hold`, `bank`, `amountMinor` | `purpose` |
| `hold.release` | Release a hold | `hold`, `bank`, `amountMinor` | `purpose` |
| `hold.forfeit` | Forfeit a hold | `hold`, `amountMinor` | — |
| `asset.deposit` | Investment deposit | `asset`, `bank`, `amountMinor` | `purpose`, `units`, `feeMinor` |
| `asset.withdraw` | Investment withdrawal | `asset`, `bank`, `amountMinor`, `principalMinor` | `purpose`, `units` |
| `asset.correct_value` | Correct a holding valuation | `valuation`, `valueAction`, `note` | `valueMinor` |
| `asset.update_value` | Update a holding’s value | `asset`, `valueMinor` | `units` |
| `loan.give` | Give a loan | `bank`, `loansSection`, `borrower`, `member`, `amountMinor`, `basis`, `style`, `agreement` | `purpose`, `ratePpm`, `fixedMinor`, `method`, `months`, `dueOn`, `funding`, `reminders`, `paymentMethod` |
| `setup.opening_loan` | Opening loan principal | `loansSection`, `borrower`, `member`, `amountMinor`, `basis`, `style`, `agreement`, `verification` | `ratePpm`, `fixedMinor`, `method`, `months`, `dueOn`, `funding`, `reminders`, `paymentMethod` |
| `loan.record_payment` | Loan repayment | `bank`, `loan`, `principalMinor`, `interestMinor` | `purpose`, `report`, `settlement` |
| `loan.change_terms` | Change loan terms | `loan`, `basis`, `style`, `agreement` | `ratePpm`, `fixedMinor`, `method`, `months`, `dueOn` |
| `loan.waive_due` | Waive a scheduled due | `loan`, `dueOn`, `component` | `note` |
| `loan.change_manager` | Change lending partner | `loan`, `member`, `note` | — |
| `loan.record_recovery` | Recover written-off principal | `loan`, `bank`, `amountMinor` | `purpose` |
| `loan.pay_funder` | Pay a co-funder | `loan`, `funder`, `bank`, `amountMinor` | — |
| `loan.reopen` | Reopen a loan | `loan`, `note` | `closingPayment` |
| `loan.close` | Close loan | `loan`, `closeMode` | — |
| `loan.declare_default` | Declare loan default | `loan`, `note` | — |
| `entry.archive` | Reverse an entry | `entry`, `note` | `correction` |
| `entry.restore` | Restore a reversed entry | `entry`, `note` | `correction` |
| `entry.amend` | Correct an entry amount | `entry`, `amountMinor`, `note` | `correction` |
| `deal.transfer` | Send or receive IPO funding | `round`, `fromSide`, `toSide`, `amountMinor` | `bank` |
| `deal.apply` | Record IPO application | `round`, `dealAccount`, `amountMinor` | `fundingSide`, `fundedBy`, `bank` |
| `deal.result` | Record IPO allotment | `round`, `application`, `outcome` | `costMinor`, `shares`, `bank` |
| `deal.sale` | Sell allotted shares | `round`, `application`, `side`, `shares`, `amountMinor` | `bank`, `feeMinor` |
| `deal.charge` | IPO round charge | `round`, `side`, `amountMinor` | `bank`, `purpose` |
| `deal.revise` | Correct completed IPO sale or charge | `round`, `proceeds`, `grossMinor`, `feeMinor`, `note` | — |
| `deal.finalise` | Finalise IPO round | `round` | — |
| `deal.settle` | Settle an IPO round | `round`, `fromSide`, `toSide`, `principalMinor`, `profitMinor` | `bank` |
| `deal.cancel` | Cancel an IPO round | `round`, `note` | — |
| `profit.split` | Split partnership profit | `fromOn`, `planBasis`, `splitMethod` | `percentages` |

## Conditional fields and units

* Positive money and zero-allowed money use whole minor units up to 1,000,000,000,000,000. In INR, ₹15,000 becomes `1500000`. Check currency decimals before conversion.
* Rates and split weights use parts per million. 15% becomes `150000`. Custom weights are comma-separated in participant order and sum to 1,000,000. Text is trimmed to 1–500 characters. Terms are 1–600 months.
* The strict parser adds `fx` for eligible non-loan, non-deal actions involving bank, hold, asset, valuation or amendment. Investment deposits and withdrawals also accept `tradeCurrency`. A transfer may include `differenceKind` (gain or charge) and `differenceMinor`.
* Funding, deal funding and FX strings undergo further domain validation. Check the linked server modules before extending the contract. The table omits form-only values, calculated data and command envelope fields.

## Field dictionary

| Key | Default caption | Control, reference or choices |
|---|---|---|
| `payoutSplit` | Profit allocation | `payoutSplit` |
| `proceeds` | Sale or round charge | `proceeds` |
| `grossMinor` | Correct gross proceeds (zero for a round charge) | `zeroMoney` |
| `occurredOn` | Date | `date` |
| `amountMinor` | Amount | `money` |
| `principalMinor` | Principal | `zeroMoney` |
| `interestMinor` | Interest | `zeroMoney` |
| `costMinor` | Cost remaining | `zeroMoney` |
| `valueMinor` | Current value | `zeroMoney` |
| `bank` | Bank or cash account | `bank` |
| `otherBank` | Destination account | `bank` |
| `purpose` | Purpose | `purpose` |
| `otherPurpose` | Destination purpose | `purpose` |
| `member` | Partner | `member` |
| `asset` | Investment or commodity | `asset` |
| `hold` | Hold account | `hold` |
| `treatment` | Paid from personal funds | `contribution`, `owed_back` |
| `direction` | Classification | `profit`, `loss` |
| `component` | Waive scheduled component | `principal_schedule`, `interest` |
| `settlement` | Final settlement | `yes`, `no` |
| `reminders` | Borrower reminders | `yes`, `no` |
| `valuation` | Recorded valuation | `valuation` |
| `valueAction` | Correction | `replace`, `void` |
| `entry` | Original entry | `entry` |
| `correction` | Correction request | `id` |
| `round` | IPO round | `round` |
| `side` | Collecting or paying side | `side` |
| `fromSide` | Sending side | `side` |
| `toSide` | Receiving side | `side` |
| `fundingSide` | Funding side | `side` |
| `fundedBy` | Funding by side | `dealFunding` |
| `dealAccount` | Application account | `dealAccount` |
| `application` | Application | `application` |
| `outcome` | Result | `allotted`, `not_allotted`, `cancelled` |
| `shares` | Number of shares | `quantity` |
| `feeMinor` | Charges | `zeroMoney` |
| `profitMinor` | Settlement portion | `zeroMoney` |
| `note` | Note | `text` |
| `verification` | Confidence | `verified`, `estimated` |
| `loan` | Loan | `loan` |
| `loansSection` | Loan section | `loans` |
| `funder` | Co-funder | `funder` |
| `funding` | Other funders | `funding` |
| `report` | Borrower payment report | `report` |
| `borrower` | Borrower | `party` |
| `basis` | Interest basis | `none`, `percent_month`, `percent_year`, `fixed_month`, `fixed_total` |
| `ratePpm` | Interest rate (%) | `percent` |
| `fixedMinor` | Fixed interest | `zeroMoney` |
| `style` | Repayment style | `free_form`, `monthly_interest`, `emi`, `lump_sum` |
| `method` | EMI method | `flat`, `reducing` |
| `months` | Term in months | `months` |
| `dueOn` | Due date | `date` |
| `agreement` | Create agreement | `yes`, `no` |
| `units` | Quantity in the section’s units | `physicalQuantity` |
| `paymentMethod` | Borrower payment details | `paymentMethod` |
| `closingPayment` | Closing payment | `keep_payment`, `reverse_payment` |
| `closeMode` | Outstanding principal | `still_owed`, `write_off` |
| `planBasis` | Profit to share | `realised`, `realised_unrealised` |
| `splitMethod` | Split method | `equal`, `contribution`, `time_amount`, `units`, `custom` |
| `fromOn` | Start of period | `date` |
| `percentages` | Custom percentages in member order | `weights` |
