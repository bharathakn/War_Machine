# Database — Data Dictionary

[Database overview](00-overview.md)

Generated from the tested schema on a real Postgres 18: **66 tables, 671 columns**.

How to read it:
- **Required** means the column can't be empty.
- **Website** is what `wm_app` may do with that column: **R** read, **A** add, **C** change. Row-level security then limits it to that person's rows.
- A blank under Website means only database functions or jobs touch it.

## All tables

| Table | One row is | Defined in |
|---|---|---|
| [`account_codes`](#account_codes) | The fixed internal account list | [01](01-roles-and-foundation.md) |
| [`agreement_codes`](#agreement_codes) | A short-lived code hash | [06](06-loans.md) |
| [`agreements`](#agreements) | The exact agreement text and its acceptance | [06](06-loans.md) |
| [`ai_sessions`](#ai_sessions) | Unfinished assistant questions, 24 hours | [09](09-system.md) |
| [`application_accounts`](#application_accounts) | A reusable account used to apply | [07](07-joint-deals.md) |
| [`approval_votes`](#approval_votes) | One member's answer, or an admin's override after no response | [04](04-workflow.md) |
| [`approvals`](#approvals) | One request for all members' agreement, bound to a preview | [04](04-workflow.md) |
| [`attachments`](#attachments) | A file linked to a record | [05](05-ledger.md) |
| [`audit_events`](#audit_events) | One change, hash-chained | [09](09-system.md) |
| [`book_members`](#book_members) | One person's permanent membership id in one book | [03](03-books-and-structure.md) |
| [`books`](#books) | A personal space or partnership, with its settings | [03](03-books-and-structure.md) |
| [`checks`](#checks) | One comparison with reality | [08](08-profit-checks-imports.md) |
| [`commands`](#commands) | One requested action: draft, preview, confirmation and retry key | [04](04-workflow.md) |
| [`consents`](#consents) | A permanent record of something they agreed to or withdrew | [02](02-identity.md) |
| [`corrections`](#corrections) | A proposed fix to someone else's entry | [05](05-ledger.md) |
| [`currencies`](#currencies) | Currency and decimal places. A new one is a row | [01](01-roles-and-foundation.md) |
| [`deal_accounts`](#deal_accounts) | That account's use in one deal | [07](07-joint-deals.md) |
| [`deal_acks`](#deal_acks) | Another side's response | [07](07-joint-deals.md) |
| [`deal_applications`](#deal_applications) | One application | [07](07-joint-deals.md) |
| [`deal_outcomes`](#deal_outcomes) | Each side's final share and balance | [07](07-joint-deals.md) |
| [`deal_proceeds`](#deal_proceeds) | A sale or a round charge, and who collected it | [07](07-joint-deals.md) |
| [`deal_results`](#deal_results) | Allotted, not allotted or cancelled | [07](07-joint-deals.md) |
| [`deal_round_sides`](#deal_round_sides) | The ratio frozen for that IPO | [07](07-joint-deals.md) |
| [`deal_rounds`](#deal_rounds) | One IPO | [07](07-joint-deals.md) |
| [`deal_sides`](#deal_sides) | One side, treated as one unit | [07](07-joint-deals.md) |
| [`deal_transfers`](#deal_transfers) | Money moved between sides | [07](07-joint-deals.md) |
| [`deals`](#deals) | One partnership between sides, as seen by one book | [07](07-joint-deals.md) |
| [`entries`](#entries) | One money event, one timeline card. Permanent | [05](05-ledger.md) |
| [`entry_acks`](#entry_acks) | A member's acknowledgement | [05](05-ledger.md) |
| [`entry_kinds`](#entry_kinds) | Kinds of entry, and which need approval | [01](01-roles-and-foundation.md) |
| [`entry_lines`](#entry_lines) | One side of an entry. Permanent | [05](05-ledger.md) |
| [`error_events`](#error_events) | One scrubbed error | [09](09-system.md) |
| [`files`](#files) | A stored object's metadata | [03](03-books-and-structure.md) |
| [`headings`](#headings) | A user's group of sections | [03](03-books-and-structure.md) |
| [`import_rows`](#import_rows) | One old row. History rows never count in balances | [08](08-profit-checks-imports.md) |
| [`imports`](#imports) | One uploaded spreadsheet | [08](08-profit-checks-imports.md) |
| [`invitations`](#invitations) | An offer of a role | [03](03-books-and-structure.md) |
| [`issues`](#issues) | One unresolved matter | [04](04-workflow.md) |
| [`job_runs`](#job_runs) | One scheduled run | [09](09-system.md) |
| [`loan_acks`](#loan_acks) | One borrower response | [06](06-loans.md) |
| [`loan_events`](#loan_events) | One fact the borrower may see. Permanent | [06](06-loans.md) |
| [`loan_funders`](#loan_funders) | One funder's principal and interest share. Permanent | [06](06-loans.md) |
| [`loan_reports`](#loan_reports) | One "I paid" from the borrower | [06](06-loans.md) |
| [`loan_terms`](#loan_terms) | One version of the agreed terms. Permanent | [06](06-loans.md) |
| [`loan_waivers`](#loan_waivers) | One waived due | [06](06-loans.md) |
| [`loans`](#loans) | One loan and its current status | [06](06-loans.md) |
| [`notification_preferences`](#notification_preferences) | One event and channel choice | [02](02-identity.md) |
| [`notifications`](#notifications) | One bell item | [09](09-system.md) |
| [`operator_access`](#operator_access) | One logged operator access | [09](09-system.md) |
| [`outbox`](#outbox) | One email or push waiting to send | [09](09-system.md) |
| [`parties`](#parties) | Someone named in a book: borrower, co-investor, side, holder | [03](03-books-and-structure.md) |
| [`payment_methods`](#payment_methods) | A saved UPI ID or QR | [02](02-identity.md) |
| [`profiles`](#profiles) | A person. Survives account deletion with the name only | [02](02-identity.md) |
| [`profit_split_shares`](#profit_split_shares) | One member's share and units checkpoint | [08](08-profit-checks-imports.md) |
| [`profit_splits`](#profit_splits) | One split with its saved calculation | [08](08-profit-checks-imports.md) |
| [`purposes`](#purposes) | A label on cash, such as IPO reserve | [03](03-books-and-structure.md) |
| [`push_subscriptions`](#push_subscriptions) | One browser | [09](09-system.md) |
| [`rate_counters`](#rate_counters) | A rate-limit window | [09](09-system.md) |
| [`real_accounts`](#real_accounts) | A whole physical account, private to whoever registered it | [03](03-books-and-structure.md) |
| [`section_types`](#section_types) | How a section behaves. A new one is a row | [01](01-roles-and-foundation.md) |
| [`sections`](#sections) | Something users track. All user-created | [03](03-books-and-structure.md) |
| [`service_usage`](#service_usage) | A day's email or AI use | [09](09-system.md) |
| [`spending_categories`](#spending_categories) | A user's spending category | [03](03-books-and-structure.md) |
| [`user_preferences`](#user_preferences) | Their defaults | [02](02-identity.md) |
| [`valuations`](#valuations) | One "current value" update. Permanent | [05](05-ledger.md) |
| [`verifications`](#verifications) | A new Verified, Estimated, Disputed or Missing label | [05](05-ledger.md) |

---

## account_codes

The fixed internal account list

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `code` | text | ✓ |  |  | R |  |
| `class` | text | ✓ |  |  | R |  |
| `requires` | text[] | ✓ | `'{}'[]` |  | R | entry_lines columns that must be filled |
| `section_types` | text[] |  |  |  | R | allowed section types, where a section is required |
| `label` | text | ✓ |  |  | R | plain-language label |

---

## agreement_codes

A short-lived code hash

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `agreement_id` | uuid | ✓ |  | `agreements` |  |  |
| `user_id` | uuid | ✓ |  | `profiles` |  |  |
| `code_hmac` | bytea | ✓ |  |  |  | never the code itself |
| `expires_at` | timestamptz | ✓ |  |  |  |  |
| `attempts` | int2 | ✓ | `0` |  |  |  |
| `created_at` | timestamptz | ✓ | `now()` |  |  |  |

---

## agreements

The exact agreement text and its acceptance

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `loan_id` | uuid | ✓ |  | `loan_terms` | R A |  |
| `terms_version` | int2 | ✓ |  | `loan_terms` | R A |  |
| `template` | text | ✓ |  |  | R A | template name and version |
| `body` | text | ✓ |  |  | R A | the exact wording shown |
| `body_sha256` | bytea | ✓ |  |  | R A |  |
| `status` | text | ✓ | `'sent'` |  | R A |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |
| `accepted_by` | uuid |  |  | `profiles` | R A |  |
| `accepted_at` | timestamptz |  |  |  | R A |  |
| `accepted_email` | text |  |  |  | R A |  |
| `method` | text |  |  |  | R A | 'email_code' |
| `pdf_file_id` | uuid |  |  | `files` | R A |  |

---

## ai_sessions

Unfinished assistant questions, 24 hours

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A C |  |
| `user_id` | uuid | ✓ |  | `profiles` | R A C |  |
| `book_id` | uuid | ✓ |  | `books` | R A C |  |
| `state` | jsonb | ✓ |  |  | R A C |  |
| `expires_at` | timestamptz | ✓ | `(now() + '24:00:00'::interval)` |  | R A C |  |
| `updated_at` | timestamptz | ✓ | `now()` |  | R A C |  |

---

## application_accounts

A reusable account used to apply

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `label` | text | ✓ |  |  | R A C |  |
| `holder_name` | text | ✓ |  |  | R A C |  |
| `holder_party_id` | uuid |  |  | `parties` | R A | third-party holders receive nothing |
| `operator_name` | text |  |  |  | R A C |  |
| `institution` | text |  |  |  | R A C |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## approval_votes

One member's answer, or an admin's override after no response

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `approval_id` | uuid | ✓ |  | `approvals` | R |  |
| `book_id` | uuid | ✓ |  |  | R |  |
| `member_id` | uuid | ✓ |  | `book_members` | R |  |
| `decision` | text | ✓ | `'pending'` |  | R |  |
| `decided_by` | uuid |  |  | `profiles` | R |  |
| `on_behalf` | boolean | ✓ | `false` |  | R | "approved by admin after no response" |
| `note` | text |  |  |  | R |  |
| `decided_at` | timestamptz |  |  |  | R |  |
| `last_reminded_at` | timestamptz |  |  |  | R |  |

---

## approvals

One request for all members' agreement, bound to a preview

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `book_id` | uuid | ✓ |  | `books` | R |  |
| `command_id` | uuid | ✓ |  | `commands` | R |  |
| `action` | text | ✓ |  |  | R |  |
| `touches_locked_period` | boolean | ✓ | `false` |  | R |  |
| `payload_hash` | text | ✓ |  |  | R | approvers approve exactly this preview |
| `status` | text | ✓ | `'pending'` |  | R |  |
| `override_after` | timestamptz | ✓ |  |  | R | creation + the waiting period at that moment |
| `reason` | text |  |  |  | R |  |
| `created_by` | uuid | ✓ |  | `profiles` | R |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |
| `decided_at` | timestamptz |  |  |  | R |  |
| `decision_note` | text |  |  |  | R |  |

---

## attachments

A file linked to a record

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `file_id` | uuid | ✓ |  | `files` | R A |  |
| `subject_kind` | text | ✓ |  |  | R A |  |
| `subject_id` | uuid | ✓ |  |  | R A |  |
| `added_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## audit_events

One change, hash-chained

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | bigint | ✓ |  |  | R |  |
| `scope` | text | ✓ |  |  | R | without this, a book with a chosen id could read a person's chain |
| `chain_id` | uuid | ✓ |  |  | R | the book, or the person |
| `at` | timestamptz | ✓ | `clock_timestamp()` |  | R |  |
| `actor_id` | uuid |  |  |  | R |  |
| `actor_role` | text | ✓ |  |  | R |  |
| `table_name` | text | ✓ |  |  | R |  |
| `record_id` | text |  |  |  | R |  |
| `action` | text | ✓ |  |  | R |  |
| `changed` | jsonb | ✓ |  |  | R | {column: {from, to}}; private columns are masked |
| `reason` | text |  |  |  | R |  |
| `request_id` | text |  |  |  | R |  |
| `prev_hash` | bytea |  |  |  | R |  |
| `hash` | bytea | ✓ |  |  | R |  |

---

## book_members

One person's permanent membership id in one book

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `book_id` | uuid | ✓ |  | `books` | R |  |
| `user_id` | uuid | ✓ |  | `profiles` | R |  |
| `role` | text | ✓ |  |  | R |  |
| `status` | text | ✓ | `'active'` |  | R |  |
| `joined_at` | timestamptz | ✓ | `now()` |  | R |  |
| `ended_at` | timestamptz |  |  |  | R |  |

---

## books

A personal space or partnership, with its settings

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `kind` | text | ✓ |  |  | R |  |
| `name` | text | ✓ |  |  | R C |  |
| `currency` | text | ✓ |  | `currencies` | R | cannot be changed |
| `time_zone` | text | ✓ | `'Asia/Kolkata'` |  | R C | decides what "today" means |
| `owner_user_id` | uuid |  |  | `profiles` | R | personal books only |
| `start_date` | date |  |  |  | R C | chosen by users, never assumed |
| `approval_wait_days` | int2 | ✓ | `7` |  | R C |  |
| `default_split_method` | text |  |  |  | R C |  |
| `deal_money_counts_as_contribution` | boolean | ✓ | `false` |  | R C |  |
| `stale_value_days` | int2 | ✓ | `7` |  | R C |  |
| `setup_done_at` | timestamptz |  |  |  | R C |  |
| `ledger_seq` | bigint | ✓ | `0` |  | R | one counter orders every money event |
| `archived_at` | timestamptz |  |  |  | R |  |
| `created_by` | uuid | ✓ |  | `profiles` | R |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |

---

## checks

One comparison with reality

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `section_id` | uuid | ✓ |  | `sections` | R A |  |
| `method` | text | ✓ |  |  | R A |  |
| `as_of` | date | ✓ |  |  | R A |  |
| `as_of_seq` | bigint | ✓ |  |  | R A |  |
| `expected_minor` | bigint |  |  |  | R A | this book's figure only |
| `actual_minor` | bigint |  |  |  | R A | left null for shared-account checks |
| `difference_minor` | bigint |  |  |  | R A |  |
| `expected_qty` | numeric(24,8) |  |  |  | R A |  |
| `actual_qty` | numeric(24,8) |  |  |  | R A |  |
| `result` | text | ✓ |  |  | R A |  |
| `file_id` | uuid |  |  | `files` | R A |  |
| `note` | text |  |  |  | R A |  |
| `checked_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `checked_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## commands

One requested action: draft, preview, confirmation and retry key

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ |  |  | R A | made by the client, so a retry cannot post twice |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `actor_id` | uuid | ✓ |  | `profiles` | R A |  |
| `type` | text | ✓ |  |  | R A | see the command catalogue |
| `version` | int2 | ✓ | `1` |  | R A |  |
| `payload` | jsonb | ✓ |  |  | R A C | validated input; money as decimal strings of minor units |
| `source` | text | ✓ |  |  | R A |  |
| `source_key` | text |  |  |  | R A | stops the same linked or imported item appearing twice |
| `original_message` | text |  |  |  | R A |  |
| `preview` | jsonb |  |  |  | R A C | exactly what was shown |
| `preview_hash` | text |  |  |  | R A C |  |
| `status` | text | ✓ | `'draft'` |  | R C |  |
| `result` | jsonb |  |  |  | R C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |
| `confirmed_by` | uuid |  |  | `profiles` | R |  |
| `confirmed_at` | timestamptz |  |  |  | R |  |
| `finished_at` | timestamptz |  |  |  | R |  |

---

## consents

A permanent record of something they agreed to or withdrew

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `user_id` | uuid | ✓ |  | `profiles` | R A |  |
| `document` | text | ✓ |  |  | R A |  |
| `version` | text | ✓ |  |  | R A |  |
| `granted` | boolean | ✓ |  |  | R A |  |
| `at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## corrections

A proposed fix to someone else's entry

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `entry_id` | uuid | ✓ |  | `entries` | R A |  |
| `action` | text | ✓ |  |  | R A |  |
| `reason` | text | ✓ |  |  | R A |  |
| `replacement` | jsonb |  |  |  | R A | proposed command payload for an amend |
| `status` | text | ✓ | `'proposed'` |  | R C |  |
| `proposed_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R |  |
| `proposed_at` | timestamptz | ✓ | `now()` |  | R |  |
| `decided_by` | uuid |  |  | `profiles` | R |  |
| `decided_at` | timestamptz |  |  |  | R |  |
| `decision_note` | text |  |  |  | R C |  |
| `command_id` | uuid |  |  | `commands` | R C | the command that applied it |

---

## currencies

Currency and decimal places. A new one is a row

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `code` | text | ✓ |  |  | R |  |
| `name` | text | ✓ |  |  | R |  |
| `symbol` | text | ✓ |  |  | R |  |
| `decimals` | int2 | ✓ |  |  | R | INR 2: money is stored in paise |

---

## deal_accounts

That account's use in one deal

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  | `deals` | R A |  |
| `account_id` | uuid | ✓ |  | `application_accounts` | R A |  |
| `responsible_side_id` | uuid | ✓ |  | `deal_sides` | R A |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |

---

## deal_acks

Another side's response

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `book_id` | uuid | ✓ |  |  | R |  |
| `deal_id` | uuid | ✓ |  | `deals` | R |  |
| `subject_id` | uuid | ✓ |  |  | R | a transfer, round or sale |
| `user_id` | uuid | ✓ |  | `profiles` | R |  |
| `kind` | text | ✓ |  |  | R |  |
| `note` | text |  |  |  | R |  |
| `at` | timestamptz | ✓ | `now()` |  | R |  |

---

## deal_applications

One application

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  |  | R A |  |
| `round_id` | uuid | ✓ |  | `deal_rounds` | R A |  |
| `deal_account_id` | uuid | ✓ |  | `deal_accounts` | R A |  |
| `applying_side_id` | uuid | ✓ |  | `deal_sides` | R A | whoever's bank is blocked |
| `funded_by` | jsonb | ✓ |  |  | R A | {side_id: minor units}; never changes the profit share |
| `amount_minor` | bigint | ✓ |  |  | R A |  |
| `applied_on` | date | ✓ |  |  | R A |  |
| `entry_id` | uuid |  |  | `entries` | R A | only when blocked from this book's money |
| `reverses_id` | uuid |  |  | `deal_applications` | R A |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## deal_outcomes

Each side's final share and balance

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `round_id` | uuid | ✓ |  | `deal_rounds` | R A |  |
| `revision` | int2 | ✓ |  |  | R A |  |
| `side_id` | uuid | ✓ |  | `deal_sides` | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  |  | R A |  |
| `share_ppm` | integer | ✓ |  |  | R A |  |
| `share_minor` | bigint | ✓ |  |  | R A | this side's profit or loss |
| `collected_minor` | bigint | ✓ |  |  | R A | result already sitting with this side |
| `balance_minor` | bigint | ✓ |  |  | R A | share - collected: + receives, - pays |
| `entry_id` | uuid |  |  | `entries` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## deal_proceeds

A sale or a round charge, and who collected it

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  |  | R A |  |
| `round_id` | uuid | ✓ |  | `deal_rounds` | R A |  |
| `application_id` | uuid |  |  | `deal_applications` | R A | null for a charge on the whole round |
| `kind` | text | ✓ |  |  | R A |  |
| `collected_by_side_id` | uuid | ✓ |  | `deal_sides` | R A | who received or paid the money |
| `occurred_on` | date | ✓ |  |  | R A |  |
| `shares` | numeric(20,4) | ✓ | `0` |  | R A |  |
| `proceeds_minor` | bigint | ✓ | `0` |  | R A |  |
| `charges_minor` | bigint | ✓ | `0` |  | R A |  |
| `cost_minor` | bigint | ✓ | `0` |  | R A |  |
| `entry_id` | uuid |  |  | `entries` | R A |  |
| `reverses_id` | uuid |  |  | `deal_proceeds` | R A |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## deal_results

Allotted, not allotted or cancelled

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `application_id` | uuid | ✓ |  | `deal_applications` | R A |  |
| `outcome` | text | ✓ |  |  | R A |  |
| `result_on` | date | ✓ |  |  | R A |  |
| `shares` | numeric(20,4) |  |  |  | R A |  |
| `cost_minor` | bigint | ✓ | `0` |  | R A |  |
| `entry_id` | uuid |  |  | `entries` | R A |  |
| `reverses_id` | uuid |  |  | `deal_results` | R A |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## deal_round_sides

The ratio frozen for that IPO

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `round_id` | uuid | ✓ |  | `deal_rounds` | R A |  |
| `side_id` | uuid | ✓ |  | `deal_sides` | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  |  | R A |  |
| `share_ppm` | integer | ✓ |  |  | R A |  |

---

## deal_rounds

One IPO

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  | `deals` | R A |  |
| `name` | text | ✓ |  |  | R A | the IPO |
| `opened_on` | date | ✓ |  |  | R A |  |
| `status` | text | ✓ | `'open'` |  | R A C |  |
| `finalised_on` | date |  |  |  | R A C |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## deal_sides

One side, treated as one unit

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  | `deals` | R A |  |
| `is_self` | boolean | ✓ |  |  | R A |  |
| `name` | text | ✓ |  |  | R A C |  |
| `party_id` | uuid |  |  | `parties` | R A |  |
| `share_ppm` | integer | ✓ |  |  | R A C | default for new rounds |
| `position` | int2 | ✓ |  |  | R A |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |

---

## deal_transfers

Money moved between sides

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `deal_id` | uuid | ✓ |  | `deals` | R A |  |
| `round_id` | uuid |  |  | `deal_rounds` | R A |  |
| `from_side_id` | uuid | ✓ |  | `deal_sides` | R A |  |
| `to_side_id` | uuid | ✓ |  | `deal_sides` | R A |  |
| `kind` | text | ✓ |  |  | R A |  |
| `amount_minor` | bigint | ✓ |  |  | R A |  |
| `moved_on` | date | ✓ |  |  | R A |  |
| `reference` | text |  |  |  | R A |  |
| `entry_id` | uuid |  |  | `entries` | R A |  |
| `reverses_id` | uuid |  |  | `deal_transfers` | R A |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## deals

One partnership between sides, as seen by one book

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `section_id` | uuid | ✓ |  | `sections` | R A | a section of type 'deal' |
| `name` | text | ✓ |  |  | R A C |  |
| `status` | text | ✓ | `'active'` |  | R A C |  |
| `mirror_of_side` | uuid |  |  | `deal_sides` | R A | set when this is another host's deal, copied into our book |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## entries

One money event, one timeline card. Permanent

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `seq` | bigint | ✓ |  |  | R A | set by the database |
| `kind` | text | ✓ |  | `entry_kinds` | R A |  |
| `occurred_on` | date | ✓ |  |  | R A | when it happened |
| `recorded_at` | timestamptz | ✓ | `now()` |  | R A | when it was entered |
| `recorded_by` | uuid | ✓ |  | `profiles` | R A |  |
| `member_id` | uuid | ✓ |  | `book_members` | R A | recorder's membership |
| `amount_minor` | bigint | ✓ |  |  | R A | headline amount for the card |
| `reference` | text |  |  |  | R A |  |
| `note` | text |  |  |  | R A |  |
| `verification` | text | ✓ | `'none'` |  | R A |  |
| `command_id` | uuid | ✓ |  | `commands` | R A |  |
| `approval_id` | uuid |  |  | `approvals` | R A |  |
| `link_id` | uuid |  |  |  | R A | groups related entries |
| `reverses_entry_id` | uuid |  |  | `entries` | R A |  |
| `replaces_entry_id` | uuid |  |  | `entries` | R A |  |
| `reason` | text |  |  |  | R A | required for a correction |
| `txid` | xid8 | ✓ |  |  | R A | lets only the creating transaction add lines |

---

## entry_acks

A member's acknowledgement

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `book_id` | uuid | ✓ |  |  | R A |  |
| `entry_id` | uuid | ✓ |  | `entries` | R A |  |
| `member_id` | uuid | ✓ |  | `book_members` | R A |  |
| `at` | timestamptz | ✓ | `now()` |  | R |  |

---

## entry_kinds

Kinds of entry, and which need approval

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `code` | text | ✓ |  |  | R |  |
| `label` | text | ✓ |  |  | R |  |
| `needs_approval` | boolean | ✓ | `false` |  | R |  |
| `accounts` | text[] |  |  |  | R | the only accounts this kind may touch (null = reversal: any) |

---

## entry_lines

One side of an entry. Permanent

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `entry_id` | uuid | ✓ |  | `entries` | R A |  |
| `line_no` | int2 | ✓ |  |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `account` | text | ✓ |  | `account_codes` | R A |  |
| `amount_minor` | bigint | ✓ |  |  | R A | book currency, minor units |
| `value_delta` | bigint |  |  |  | R A | asset_cost only: change to the app's market value |
| `section_id` | uuid |  |  | `sections` | R A |  |
| `purpose_id` | uuid |  |  | `purposes` | R A | cash only; null = free to use |
| `member_id` | uuid |  |  | `book_members` | R A |  |
| `party_id` | uuid |  |  | `parties` | R A |  |
| `category_id` | uuid |  |  | `spending_categories` | R A |  |
| `loan_id` | uuid |  |  | `loans` | R A |  |
| `funder_id` | uuid |  |  | `loan_funders` | R A |  |
| `deal_id` | uuid |  |  | `deals` | R A |  |
| `side_id` | uuid |  |  | `deal_sides` | R A |  |
| `round_id` | uuid |  |  | `deal_rounds` | R A |  |
| `application_id` | uuid |  |  | `deal_applications` | R A |  |
| `quantity` | numeric(24,8) |  |  |  | R A | physical assets |
| `native_minor` | bigint |  |  |  | R A | same amount in the section's own currency |
| `native_currency` | text |  |  | `currencies` | R A |  |
| `fx_rate` | numeric(24,10) |  |  |  | R A | book currency per 1 unit of native currency |

---

## error_events

One scrubbed error

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | A |  |
| `at` | timestamptz | ✓ | `now()` |  | A |  |
| `request_id` | text |  |  |  | A |  |
| `route` | text |  |  |  | A |  |
| `code` | text |  |  |  | A |  |
| `message` | text |  |  |  | A | scrubbed: no money, names or payloads |

---

## files

A stored object's metadata

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid |  |  | `books` | R A | null = belongs to a person |
| `owner_id` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `purpose` | text | ✓ |  |  | R A |  |
| `object_key` | text | ✓ |  |  | R A | random; never contains names |
| `mime` | text | ✓ |  |  | R A |  |
| `bytes` | integer | ✓ |  |  | R A | 3 MB |
| `sha256` | bytea | ✓ |  |  | R A |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## headings

A user's group of sections

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `name` | text | ✓ |  |  | R A C |  |
| `sort_order` | integer | ✓ | `0` |  | R A C |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## import_rows

One old row. History rows never count in balances

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `import_id` | uuid | ✓ |  | `imports` | R A |  |
| `row_no` | integer | ✓ |  |  | R A |  |
| `raw` | jsonb | ✓ |  |  | R A |  |
| `parsed` | jsonb |  |  |  | R A C |  |
| `occurred_on` | date |  |  |  | R A C |  |
| `amount_minor` | bigint |  |  |  | R A C |  |
| `error` | text |  |  |  | R A C |  |
| `command_id` | uuid |  |  | `commands` | R A C | only rows on or after the start date can become drafts |

---

## imports

One uploaded spreadsheet

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `file_id` | uuid |  |  | `files` | R A |  |
| `mode` | text | ✓ |  |  | R A |  |
| `mapping` | jsonb |  |  |  | R A C |  |
| `status` | text | ✓ | `'uploaded'` |  | R A C |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## invitations

An offer of a role

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `kind` | text | ✓ |  |  | R A |  |
| `party_id` | uuid |  |  | `parties` | R A | required for the three non-member kinds |
| `invited_user_id` | uuid |  |  | `profiles` | R A | found through search |
| `invited_email` | text |  |  |  | R A |  |
| `token_hash` | bytea |  |  |  | R A | SHA-256; the link itself is never stored |
| `status` | text | ✓ | `'pending'` |  | R |  |
| `claimed_by` | uuid |  |  | `profiles` | R | open link: waits for the inviter's confirmation |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |
| `expires_at` | timestamptz | ✓ | `(now() + '7 days'::interval)` |  | R |  |
| `decided_at` | timestamptz |  |  |  | R |  |

---

## issues

One unresolved matter

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `kind` | text | ✓ |  |  | R A |  |
| `subject_kind` | text |  |  |  | R A |  |
| `subject_id` | uuid |  |  |  | R A |  |
| `title` | text | ✓ |  |  | R A |  |
| `details` | text |  |  |  | R A |  |
| `amount_minor` | bigint |  |  |  | R A |  |
| `owner_member_id` | uuid |  |  | `book_members` | R A C |  |
| `blocks_split` | boolean | ✓ | `false` |  | R A |  |
| `dedupe_key` | text |  |  |  | R A |  |
| `status` | text | ✓ | `'open'` |  | R A C |  |
| `raised_by` | uuid |  |  | `profiles` | R A | null = found by the system |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |
| `resolved_by` | uuid |  |  | `profiles` | R A |  |
| `resolved_at` | timestamptz |  |  |  | R A |  |
| `resolution` | text |  |  |  | R A C |  |
| `resolution_approval_id` | uuid |  |  | `approvals` | R A C |  |

---

## job_runs

One scheduled run

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  |  |  |
| `job` | text | ✓ |  |  |  |  |
| `started_at` | timestamptz | ✓ | `now()` |  |  |  |
| `finished_at` | timestamptz |  |  |  |  |  |
| `status` | text | ✓ | `'running'` |  |  |  |
| `details` | jsonb |  |  |  |  |  |

---

## loan_acks

One borrower response

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `book_id` | uuid | ✓ |  |  | R |  |
| `loan_id` | uuid | ✓ |  | `loans` | R |  |
| `event_id` | uuid |  |  | `loan_events` | R |  |
| `user_id` | uuid | ✓ |  | `profiles` | R |  |
| `kind` | text | ✓ |  |  | R |  |
| `balance_minor` | bigint |  |  |  | R |  |
| `note` | text |  |  |  | R |  |
| `at` | timestamptz | ✓ | `now()` |  | R |  |

---

## loan_events

One fact the borrower may see. Permanent

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `loan_id` | uuid | ✓ |  | `loans` | R A |  |
| `kind` | text | ✓ |  |  | R A |  |
| `occurred_on` | date | ✓ |  |  | R A |  |
| `principal_minor` | bigint | ✓ | `0` |  | R A |  |
| `interest_minor` | bigint | ✓ | `0` |  | R A |  |
| `entry_id` | uuid |  |  | `entries` | R A |  |
| `report_id` | uuid |  |  | `loan_reports` | R A |  |
| `reverses_id` | uuid |  |  | `loan_events` | R A |  |
| `public_note` | text |  |  |  | R A | visible to the borrower |
| `recorded_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `recorded_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## loan_funders

One funder's principal and interest share. Permanent

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `loan_id` | uuid | ✓ |  | `loans` | R A |  |
| `is_self` | boolean | ✓ |  |  | R A |  |
| `party_id` | uuid |  |  | `parties` | R A |  |
| `member_id` | uuid |  |  | `book_members` | R A | a member funding personally |
| `principal_minor` | bigint | ✓ |  |  | R A |  |
| `interest_share_ppm` | integer | ✓ |  |  | R A |  |
| `route` | text | ✓ | `'through_lender'` |  | R A |  |
| `position` | int2 | ✓ |  |  | R A | fixed order for rounding |

---

## loan_reports

One "I paid" from the borrower

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `book_id` | uuid | ✓ |  |  | R |  |
| `loan_id` | uuid | ✓ |  | `loans` | R |  |
| `reported_by` | uuid | ✓ |  | `profiles` | R |  |
| `paid_on` | date | ✓ |  |  | R |  |
| `amount_minor` | bigint | ✓ |  |  | R |  |
| `principal_minor` | bigint |  |  |  | R | borrower's view of the split, if given |
| `interest_minor` | bigint |  |  |  | R |  |
| `proof_file_id` | uuid |  |  | `files` | R |  |
| `note` | text |  |  |  | R |  |
| `status` | text | ✓ | `'pending'` |  | R C |  |
| `decided_by` | uuid |  |  | `profiles` | R |  |
| `decided_at` | timestamptz |  |  |  | R |  |
| `decision_note` | text |  |  |  | R C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |

---

## loan_terms

One version of the agreed terms. Permanent

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `loan_id` | uuid | ✓ |  | `loans` | R A |  |
| `version` | int2 | ✓ |  |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `effective_on` | date | ✓ |  |  | R A |  |
| `base_principal_minor` | bigint | ✓ |  |  | R A | outstanding when this version starts |
| `interest_basis` | text | ✓ |  |  | R A |  |
| `rate_ppm` | integer |  |  |  | R A | parts per million: 2% = 20000 |
| `fixed_interest_minor` | bigint |  |  |  | R A |  |
| `style` | text | ✓ |  |  | R A |  |
| `emi_method` | text |  |  |  | R A |  |
| `term_months` | int2 |  |  |  | R A |  |
| `due_on` | date |  |  |  | R A |  |
| `agreement_required` | boolean | ✓ | `true` |  | R A |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## loan_waivers

One waived due

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `loan_id` | uuid | ✓ |  | `loans` | R A |  |
| `due_on` | date | ✓ |  |  | R A |  |
| `component` | text | ✓ |  |  | R A |  |
| `reason` | text |  |  |  | R A |  |
| `by_user` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## loans

One loan and its current status

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A | a partnership, or a personal book for a personal loan |
| `section_id` | uuid | ✓ |  | `sections` | R A | a section of type 'loans' |
| `borrower_party_id` | uuid | ✓ |  | `parties` | R A |  |
| `manager_member_id` | uuid | ✓ |  | `book_members` | R A C | "the lending partner" |
| `principal_minor` | bigint | ✓ |  |  | R A | original amount lent |
| `disbursed_on` | date | ✓ |  |  | R A |  |
| `status` | text | ✓ | `'active'` |  | R A C |  |
| `closed_on` | date |  |  |  | R A C |  |
| `next_due_on` | date |  |  |  | R A C | cache for reminders; rebuilt from terms and events |
| `reminders_on` | boolean | ✓ | `false` |  | R A C |  |
| `reminder_days` | int2 | ✓ | `3` |  | R A C |  |
| `pay_to` | jsonb |  |  |  | R A C | copy of the chosen payment method |
| `private_note` | text |  |  |  | R A C | never shown to the borrower |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## notification_preferences

One event and channel choice

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `user_id` | uuid | ✓ |  | `profiles` | R A C |  |
| `kind` | text | ✓ |  |  | R A C |  |
| `channel` | text | ✓ |  |  | R A C |  |
| `enabled` | boolean | ✓ |  |  | R A C |  |

---

## notifications

One bell item

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `user_id` | uuid | ✓ |  | `profiles` | R |  |
| `book_id` | uuid |  |  | `books` | R |  |
| `kind` | text | ✓ |  |  | R |  |
| `params` | jsonb | ✓ | `'{}'` |  | R | ids and amounts; wording comes from code |
| `url` | text | ✓ |  |  | R | inside this website only |
| `dedupe_key` | text |  |  |  | R |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |
| `read_at` | timestamptz |  |  |  | R C |  |

---

## operator_access

One logged operator access

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  |  |  |
| `at` | timestamptz | ✓ | `now()` |  |  |  |
| `operator` | text | ✓ |  |  |  |  |
| `action` | text | ✓ |  |  |  |  |
| `scope` | text | ✓ |  |  |  |  |
| `reason` | text | ✓ |  |  |  |  |

---

## outbox

One email or push waiting to send

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  |  |  |
| `notification_id` | uuid |  |  | `notifications` |  |  |
| `channel` | text | ✓ |  |  |  |  |
| `priority` | int2 | ✓ | `2` |  |  |  |
| `status` | text | ✓ | `'pending'` |  |  |  |
| `attempts` | int2 | ✓ | `0` |  |  |  |
| `next_at` | timestamptz | ✓ | `now()` |  |  |  |
| `locked_until` | timestamptz |  |  |  |  |  |
| `last_error` | text |  |  |  |  |  |
| `created_at` | timestamptz | ✓ | `now()` |  |  |  |
| `sent_at` | timestamptz |  |  |  |  |  |

---

## parties

Someone named in a book: borrower, co-investor, side, holder

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `display_name` | text | ✓ |  |  | R A C |  |
| `phone_e164` | text |  |  |  | R A C | private note of this book, never used for access |
| `email` | text |  |  |  | R A C |  |
| `linked_user_id` | uuid |  |  | `profiles` | R | set only when an invitation is accepted |
| `linked_book_id` | uuid |  |  | `books` | R | where the linked person wants mirror drafts |
| `linked_at` | timestamptz |  |  |  | R |  |
| `archived_at` | timestamptz |  |  |  | R C |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |

---

## payment_methods

A saved UPI ID or QR

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A C |  |
| `user_id` | uuid | ✓ |  | `profiles` | R A C |  |
| `label` | text | ✓ |  |  | R A C |  |
| `upi_id` | text |  |  |  | R A C |  |
| `qr_file_id` | uuid |  |  | `files` | R A C |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A C |  |

---

## profiles

A person. Survives account deletion with the name only

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `user_id` | uuid | ✓ |  |  | R |  |
| `username` | text | ✓ |  |  | R C |  |
| `full_name` | text | ✓ |  |  | R C |  |
| `email` | text |  |  |  | R | copy of the VERIFIED sign-in email |
| `phone_e164` | text |  |  |  | R C | never verified, never labelled |
| `city` | text |  |  |  | R C |  |
| `bio` | text |  |  |  | R C |  |
| `avatar_file_id` | uuid |  |  | `files` | R C | null = initials avatar |
| `email_visibility` | text | ✓ | `'connections'` |  | R C |  |
| `phone_visibility` | text | ✓ | `'connections'` |  | R C |  |
| `city_visibility` | text | ✓ | `'everyone'` |  | R C |  |
| `bio_visibility` | text | ✓ | `'everyone'` |  | R C |  |
| `name_searchable` | boolean | ✓ | `false` |  | R C | the "Public profile" switch |
| `trust_visible` | boolean | ✓ | `false` |  | R C |  |
| `status` | text | ✓ | `'active'` |  | R |  |
| `delete_after` | timestamptz |  |  |  | R |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R |  |
| `updated_at` | timestamptz | ✓ | `now()` |  | R C |  |

---

## profit_split_shares

One member's share and units checkpoint

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `split_id` | uuid | ✓ |  | `profit_splits` | R A |  |
| `member_id` | uuid | ✓ |  | `book_members` | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `weight` | numeric | ✓ |  |  | R A |  |
| `gain_minor` | numeric |  |  |  | R A | units method: this member's gain before the split |
| `amount_minor` | bigint | ✓ |  |  | R A |  |
| `capital_after` | bigint | ✓ |  |  | R A |  |
| `units_after` | numeric(38,12) |  |  |  | R A | checkpoint for the next units calculation |
| `choice` | text |  |  |  | R A |  |
| `choice_at` | timestamptz |  |  |  | R A |  |

---

## profit_splits

One split with its saved calculation

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `command_id` | uuid | ✓ |  | `commands` | R A |  |
| `approval_id` | uuid |  |  | `approvals` | R A C |  |
| `from_on` | date | ✓ |  |  | R A |  |
| `to_on` | date | ✓ |  |  | R A |  |
| `basis` | text | ✓ |  |  | R A |  |
| `method` | text | ✓ |  |  | R A |  |
| `as_of_seq` | bigint | ✓ |  |  | R A | ledger position the preview was built from |
| `realised_minor` | bigint | ✓ |  |  | R A | realised part included in this split |
| `earlier_minor` | bigint | ✓ | `0` |  | R A | of which: from before from_on |
| `carried_before` | bigint | ✓ |  |  | R A | unrealised profit already shared, before |
| `carried_after` | bigint | ✓ |  |  | R A | and after this split |
| `amount_minor` | bigint | ✓ |  |  | R A | realised + carried_after - carried_before |
| `algorithm` | int2 | ✓ |  |  | R A | formula version, so old splits stay explainable |
| `calculation` | jsonb | ✓ |  |  | R A | step-by-step figures and value dates |
| `status` | text | ✓ | `'proposed'` |  | R A C |  |
| `entry_id` | uuid |  |  | `entries` | R A C |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |
| `locked_at` | timestamptz |  |  |  | R A |  |

---

## purposes

A label on cash, such as IPO reserve

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `kind` | text | ✓ | `'user'` |  | R A |  |
| `name` | text | ✓ |  |  | R A C |  |
| `held_key` | text |  |  |  | R A | system labels, e.g. deal:<id>:side:<id> |
| `target_minor` | bigint |  |  |  | R A C |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## push_subscriptions

One browser

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A C |  |
| `user_id` | uuid | ✓ |  | `profiles` | R A C |  |
| `session_id` | uuid |  |  |  | R A C |  |
| `endpoint` | text | ✓ |  |  | R A C |  |
| `p256dh` | text | ✓ |  |  | R A C |  |
| `auth` | text | ✓ |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A C |  |

---

## rate_counters

A rate-limit window

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `key` | text | ✓ |  |  |  | HMAC of user or IP + action |
| `window_start` | timestamptz | ✓ |  |  |  |  |
| `hits` | integer | ✓ | `0` |  |  |  |

---

## real_accounts

A whole physical account, private to whoever registered it

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `registered_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `label` | text | ✓ |  |  | R A C |  |
| `institution` | text |  |  |  | R A C |  |
| `holder_name` | text | ✓ |  |  | R A C |  |
| `last4` | text |  |  |  | R A C | never a full account number |
| `currency` | text | ✓ |  | `currencies` | R A |  |
| `untracked_other_money` | boolean | ✓ | `false` |  | R A C | it also holds money not tracked here |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## section_types

How a section behaves. A new one is a row

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `code` | text | ✓ |  |  | R |  |
| `label` | text | ✓ |  |  | R |  |

---

## sections

Something users track. All user-created

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `heading_id` | uuid |  |  | `headings` | R A C |  |
| `type` | text | ✓ |  | `section_types` | R A | cannot be changed |
| `name` | text | ✓ |  |  | R A C |  |
| `currency` | text | ✓ |  | `currencies` | R A | cannot be changed |
| `real_account_id` | uuid |  |  | `real_accounts` | R A C | links this book's portion to the whole account |
| `institution` | text |  |  |  | R A C | always typed by users |
| `holder_name` | text |  |  |  | R A C |  |
| `operator_member_id` | uuid |  |  | `book_members` | R A C |  |
| `operator_name` | text |  |  |  | R A C | when the operator is not a member |
| `quantity_unit` | text |  |  |  | R A C | grams, pieces |
| `target_minor` | bigint |  |  |  | R A C |  |
| `notes` | text |  |  |  | R A C |  |
| `sort_order` | integer | ✓ | `0` |  | R A C |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_by` | uuid | ✓ | `app.current_user_id()` | `profiles` | R A |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## service_usage

A day's email or AI use

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `day` | date | ✓ |  |  | R |  |
| `service` | text | ✓ |  |  | R |  |
| `scope` | text | ✓ |  |  | R | 'all' or a user id |
| `used` | bigint | ✓ | `0` |  | R |  |

---

## spending_categories

A user's spending category

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `name` | text | ✓ |  |  | R A C |  |
| `archived_at` | timestamptz |  |  |  | R A C |  |
| `created_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## user_preferences

Their defaults

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `user_id` | uuid | ✓ |  | `profiles` | R A C |  |
| `theme` | text | ✓ | `'system'` |  | R A C |  |
| `number_format` | text | ✓ | `'indian'` |  | R A C |  |
| `time_zone` | text | ✓ | `'Asia/Kolkata'` |  | R A C |  |
| `default_interest_basis` | text | ✓ | `'percent_month'` |  | R A C |  |
| `default_rate_ppm` | integer |  |  |  | R A C | 2% = 20000 |
| `updated_at` | timestamptz | ✓ | `now()` |  | R A C |  |

---

## valuations

One "current value" update. Permanent

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R A |  |
| `book_id` | uuid | ✓ |  |  | R A |  |
| `section_id` | uuid | ✓ |  | `sections` | R A |  |
| `seq` | bigint | ✓ |  |  | R A | same counter as entries |
| `position_seq` | bigint | ✓ |  |  | R A | a corrected value keeps the original's place in the order |
| `as_of` | date | ✓ |  |  | R A |  |
| `value_minor` | bigint |  |  |  | R A | null only when voiding an earlier value |
| `native_minor` | bigint |  |  |  | R A |  |
| `fx_rate` | numeric(24,10) |  |  |  | R A |  |
| `quantity` | numeric(24,8) |  |  |  | R A |  |
| `label` | text | ✓ | `'none'` |  | R A |  |
| `note` | text |  |  |  | R A |  |
| `supersedes_id` | uuid |  |  | `valuations` | R A |  |
| `approval_id` | uuid |  |  | `approvals` | R A | needed when dated inside a locked period |
| `command_id` | uuid | ✓ |  | `commands` | R A |  |
| `recorded_by` | uuid | ✓ |  | `profiles` | R A |  |
| `recorded_at` | timestamptz | ✓ | `now()` |  | R A |  |

---

## verifications

A new Verified, Estimated, Disputed or Missing label

| Column | Type | Required | Default | Points to | Website | Meaning |
|---|---|:-:|---|---|:-:|---|
| `id` | uuid | ✓ | `uuidv7()` |  | R |  |
| `book_id` | uuid | ✓ |  | `books` | R A |  |
| `subject_kind` | text | ✓ |  |  | R A |  |
| `subject_id` | uuid | ✓ |  |  | R A |  |
| `label` | text | ✓ |  |  | R A |  |
| `note` | text |  |  |  | R A |  |
| `file_id` | uuid |  |  | `files` | R A |  |
| `by_user` | uuid | ✓ | `app.current_user_id()` | `profiles` | R |  |
| `at` | timestamptz | ✓ | `now()` |  | R |  |

---

## Functions the website may call

| Function | Arguments |
|---|---|
| `accept_agreement` | `p_agreement uuid, p_body_sha bytea, p_hmac bytea` |
| `accept_invitation` | `p_id uuid, p_token_hash bytea` |
| `attach_agreement_pdf` | `p_agreement uuid, p_file uuid` |
| `balances` | `p_book uuid, p_on date, p_seq bigint` |
| `book_people` | `p_book uuid` |
| `book_role` | `p_book uuid` |
| `book_today` | `p_book uuid` |
| `book_totals` | `p_book uuid, p_on date, p_seq bigint` |
| `can_write` | `p_book uuid` |
| `cancel_approval` | `p_approval uuid, p_note text` |
| `cancel_deletion` | none |
| `cast_vote` | `p_approval uuid, p_hash text, p_decision text, p_note text` |
| `complete_profile` | `p_username text, p_full_name text, p_phone text, p_privacy text, p_terms text, p_currency text, p_time_zone text` |
| `connect_party_book` | `p_party uuid, p_book uuid` |
| `create_approval` | `p_command uuid, p_action text, p_touches_locked boolean, p_reason text` |
| `create_partnership` | `p_id uuid, p_name text, p_currency text, p_time_zone text` |
| `current_user_id` | none |
| `decide_invitation` | `p_id uuid, p_action text` |
| `decline_agreement` | `p_agreement uuid` |
| `file_for_reader` | `p_file uuid` |
| `find_people` | `p_query text, p_by text` |
| `hit_limit` | `p_key text, p_window_seconds integer, p_limit integer` |
| `is_admin` | `p_book uuid` |
| `is_borrower` | `p_loan uuid` |
| `lock_book` | `p_book uuid` |
| `member_capital` | `p_book uuid, p_on date, p_seq bigint` |
| `my_borrowed_loans` | none |
| `my_invitations` | none |
| `my_member_id` | `p_book uuid` |
| `my_shared_deals` | none |
| `my_shared_loans` | none |
| `notify` | `p_user uuid, p_book uuid, p_kind text, p_params jsonb, p_url text, p_dedupe text, p_channels text[], p_priority smallint` |
| `offer_linked_draft` | `p_party uuid, p_id uuid, p_type text, p_payload jsonb, p_key text` |
| `override_vote` | `p_approval uuid, p_member uuid, p_hash text, p_note text` |
| `preview_invitation` | `p_id uuid, p_token_hash bytea` |
| `public_profile` | `p_user uuid` |
| `readable_book_ids` | none |
| `report_payment` | `p_id uuid, p_loan uuid, p_paid_on date, p_amount bigint, p_principal bigint, p_interest bigint, p_proof uuid, p_note text` |
| `request_deletion` | none |
| `respond_to_deal` | `p_deal uuid, p_subject uuid, p_kind text, p_note text` |
| `respond_to_loan` | `p_loan uuid, p_event uuid, p_kind text, p_balance bigint, p_note text` |
| `section_values` | `p_book uuid, p_on date, p_seq bigint` |
| `set_member` | `p_member uuid, p_role text, p_status text` |
| `set_split_choice` | `p_split uuid, p_choice text` |
| `start_agreement_code` | `p_agreement uuid, p_hmac bytea` |
| `unlink_party` | `p_party uuid` |
| `use_quota` | `p_service text, p_scope text, p_units bigint, p_limit bigint` |
| `withdraw_report` | `p_report uuid` |
| `writable_book_ids` | none |
