# Spreadsheets, evidence and notifications

[Handbook](README.md) · [Operations](operations.md)

## Bring in a spreadsheet

1. In **Setup**, open the import controls for the intended book. Set the opening date first. Prepare UTF-8 CSV or XLSX. Keep the original file for comparison.
2. Select **Read columns**, choose the sheet and header row, then map date, description, amount or incoming/outgoing, and reference where available. Check whether ambiguous dates are day-first or month-first. ISO dates are also recognised.
3. Preview. Check totals by classification and the sample of up to 20 rows. Unrecognised dates and invalid amounts need correction. With separate columns, avoid entering both an incoming and outgoing amount on one row.
4. Rows before the start date are **history**. Later valid rows are for **review**. Duplicate detection compares date, amount, normalised description and reference with known rows and others in the batch. Two real transfers with identical details may require closer inspection.
5. Confirm the same preview. A changed checksum requires another preview. A previously saved matching import is recognised. Open review rows, check the suggested action and complete normal entry confirmation. Saving the batch alone does not post every row.

The parser accepts files up to 2 MiB, 32 sheets, 5,100 rows per sheet, 64 columns and 4,000 characters per cell, with additional workbook checks. Header selection is limited to the first 100 rows by the mapping contract. Use smaller statements if a file exceeds these bounds.

## Choose a download

| Control | What it contains |
|---|---|
| Download Excel on a book | Financial report including profit and loss, account information, loans, IPO data and underlying book sheets. |
| Download Excel in a category or section | Account report scoped by selected sections where provided. Check the account names before sharing. |
| Download Excel in IPOs | IPO results, applications, funding, sales and charges, profit shares, transfers and settlements, and IPO activity. A selected IPO partnership can narrow it. |
| Download Excel in Loans | Loan-specific records. Compare current outstanding values with recorded payment activity. |
| Export this book → Excel workbook or CSV archive | Underlying ledger datasets in a workbook or zipped CSV files. |
| Me → personal export | Data about the account. It is separate from a financial book export. |

The underlying sets cover Summary, Members, Headings, Sections, Purposes, Timeline, Lines, Values, Loans, LoanEvents, Deals, Rounds, DealRevisions, SplitChoices, Splits, Approvals, Issues, Checks and History. Distinguish decimal amounts from raw minor-unit fields. Inspect dates, currencies, scope and reversal status when matching rows to the website.

Open the downloaded workbook in Excel or import it into Google Sheets yourself. Downloading does not keep a cloud sheet synchronised. Check who can access the destination before uploading private information. A workbook omits system state and cannot replace a tested recovery backup.

## Files and agreement evidence

The attachment path checks a 3 MiB file limit before and after processing, a 20 MiB personal quota and a 100 MiB book quota where applicable. Spreadsheet imports use the separate 2 MiB limit above.

Upload controls use purpose-specific permissions. The storage service recognises JPEG, PNG and WebP and processes images into WebP. PDFs are allowed for suitable document contexts, excluding avatars and payment QR images. The service checks size, image limits and quotas. Use a readable image, verify that the attachment belongs to the right entry and test access from a permitted session. Agreement PDF generation has a separate authenticated route.

## Reminders and connectivity

Use **Notifications** to review messages and mark them read. In **Me**, check notification preferences and browser permissions. In-app messages, email and web push use separate delivery paths. A reminder or payment report does not record a receipt.

The production service worker shows a generic ledger update and opens Notifications. Offline navigation asks you to reconnect. Offline entry posting is unavailable. If a message is missing, check permissions, configured channel, scheduled job runs and the delivery queue. Local email can go to the private local inbox. External delivery and scheduled jobs require setup beyond a running preview.

**Implementation** · [Import UI](../../src/ui/imports.tsx) · [Parser](../../src/domain/imports/sheet.ts) · [Export datasets](../../src/server/exports.ts) · [Report queries](../../src/server/reports.ts) · [Storage](../../src/server/storage.ts) · [Job handlers](../../src/server/jobs.ts) · [Service worker](../../public/sw.js)
