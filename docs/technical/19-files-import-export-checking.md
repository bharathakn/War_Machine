# 19 — Files, Import, Export and Checking

Implements Product Plan §19, §20 and §21.

---

## 1. Files

### Upload
```mermaid
flowchart LR
    B["Browser shrinks the image"] --> S["Server"]
    S --> T["Check bytes and real type"]
    T --> R["Re-encode image to WebP, drop metadata"]
    R --> H["SHA-256 and random key"]
    H --> O[("Private bucket")]
    O --> D[("files row")]
```

| Purpose | Accepts | Stored as | Maximum stored |
|---|---|---|---|
| Profile photo | JPEG, PNG, WebP | WebP 256×256 | About 30 KB |
| UPI QR | JPEG, PNG, WebP | Lossless WebP, 800 px | About 100 KB |
| Payment proof, attachment | Images, PDF | WebP 1600 px, or the PDF | 3 MB, images usually under 200 KB |
| Agreement | Generated | PDF | About 6–30 KB |
| Import | CSV, XLSX | As uploaded | 2 MB |
| Statement | Images, PDF | As above | 3 MB |

Rules:
- Vercel's request body limit is 4.5 MB, so 3 MB is enforced in the browser, server and database.
- Key: `{env}/{yyyy}/{mm}/{random uuid}`. No names, ids of people or original file names.
- Objects are never overwritten. A replacement is a new object.
- The server has storage credentials. The browser never does.
- Downloads call `file_for_reader()` first. No row means 404.
- PDFs and spreadsheets download as attachments with `nosniff`.
- Avatars are cached privately for 30 days, because their id changes when the photo changes. Other files are `no-store`.
- Image decoding is limited to 25 megapixels.
- Quotas: 20 MB per person, 100 MB per book. Alert at 4 GB total.
- If the upload succeeds and the row insert fails, delete the object at once.

### Download authorisation

| File | Who |
|---|---|
| Book file | Its admins, members, viewers |
| Personal file | Owner |
| Current avatar | Anyone signed in |
| Payment proof | Owner and the lending book |
| QR chosen on a loan | Lending book and that borrower |
| Agreement PDF | Lending book and that borrower |

---

## 2. Starting balances

1. Admin picks the **start date**. It can't change after the first entry.
2. Members enter banks (with purposes), investments, holds, running loans, held money and amounts owed to members.
3. The screen shows the running **difference**.
4. Members' contributions are entered as one command needing everyone.
5. Any remaining difference is classified by everyone, or stays visible as "Unexplained difference at start".
6. Each figure is Verified (with evidence if available) or Estimated.

The screen saves drafts throughout and posts only on confirmation.

---

## 3. Import of old spreadsheets

### The rule that prevents double counting

| Row date | Treatment |
|---|---|
| Before the start date | **History.** Visible, searchable, labelled. Never in balances |
| On or after the start date | Becomes a **draft** command. Counts only when confirmed |
| No usable date | History with an error to fix |

To rebuild the past as real entries, choose an early start date before recording anything.

### Steps
1. Upload CSV or XLSX. Google Sheets can download both.
2. Choose the sheet and header row. Show the first 20 rows.
3. Map columns: date, amount or in and out, description, member, borrower, section, type, reference.
4. Choose the date format explicitly when any value is ambiguous (03/11).
5. Dry run: counts for history, drafts, duplicates and errors.
6. Run. Every row keeps its raw values.
7. Review: label rows Verified, Estimated, Disputed or Missing. Default is "Imported — unverified".

### Rules
- At most 5,000 rows. Read values only, never formulas, with a decompressed-size limit for XLSX.
- Never infer principal and interest, a member or an account. Such rows become drafts with questions.
- Duplicate key: date, amount, normalised description, reference. Show it and let the person decide.
- A row maps to one command through `source_key`, so re-running doesn't duplicate.
- "Missing" history rows can be added by hand for events known to have happened.

---

## 4. Checking against reality

| Method | Use | Compares | Saved |
|---|---|---|---|
| `exact` | Account holds only this book's money | Statement = book balance | Both, difference |
| `whole_account` | All portions are tracked | Statement = sum of the registrant's visible portions | This book's expected, result, difference only on mismatch. **Never the whole balance** |
| `covers_portion` | Account also has untracked money | Statement ≥ the tracked portions | "Covers" or the shortfall. Never the whole balance |
| `physical` | Silver, gold | Quantity counted | Quantities |

- Only the person who registered a real account can run the two shared methods.
- Match → "Checked as of [date]". Covers → "Covered as of [date]", which is deliberately weaker.
- Mismatch → issue with the difference. Checking never creates a correcting entry. The issue offers "Record missing charge", "Find missing entry" and "Resolve with note".
- Investment apps are checked by entering the app's value, which is a value update labelled Verified.
- A linked borrower confirms their balance. The response stores the balance they saw.
- A check records the ledger position. A later backdated entry shows "Changed since last check".
- Later: statement parsers create proposed matches and drafts through the same path.

---

## 5. Export

| Format | Contents |
|---|---|
| XLSX | One sheet each: summary, members, sections, purposes, timeline, lines with plain account names, values, loans, loan events, deals, rounds, splits, approvals, issues, checks, history import |
| CSV zip | The same, plus `README.txt` explaining columns |
| Personal export | Profile, preferences, consents, personal book, loans I borrowed (projection), my attachment list |

- Read in one repeatable-read transaction, so totals agree.
- Amounts have both exact minor units and a decimal string.
- Text starting with `=`, `+`, `-`, `@`, tab or return gets a leading `'`.
- Streamed, rate-limited and recorded as an action without its contents.
- Reversed and archived entries are included and marked.

---

## 6. Agreement PDF

- Built once, after acceptance, from the saved text, never from current data.
- Embeds a subset of Noto Sans for ₹ (tested: about 6 KB).
- Contains the text, SHA-256, who accepted, time, method and agreement id.
- Attached with `attach_agreement_pdf()`, which works once.
