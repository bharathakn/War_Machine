# 13 — API

Base path `/api/v1`. JSON, camelCase, session cookie.

## 1. Conventions

| Topic | Rule |
|---|---|
| Money | String of minor units |
| Dates | `YYYY-MM-DD`. Timestamps are ISO 8601 UTC |
| Ids | UUID. The client creates ids for commands, payment reports and uploads |
| Retry | The same id with the same body returns the first result. A different body is `409 ID_REUSED` |
| Lists | `?limit=30&cursor=…`, returns `{ items, nextCursor }`. Maximum 100 |
| No access | `404`, so existence isn't revealed. `403` only when the person can see it but may not act |
| Caching | `private, no-store` |
| Compatibility | Only add fields in v1. A breaking change needs `/api/v2` |

### Error shape
```json
{
  "type": "about:blank",
  "status": 409,
  "code": "PREVIEW_CHANGED",
  "title": "The numbers changed. Please check again.",
  "fields": [{ "path": "amountMinor", "code": "REQUIRED" }],
  "requestId": "01J…"
}
```

## 2. Endpoints

`Who` uses: **any** (signed in with a profile), **reader** (admin, member, viewer), **writer** (admin, member), **admin**, **self**, **party** (linked outsider).

### Account
| Method | Path | Who | Does |
|---|---|---|---|
| * | `/api/auth/*` (outside v1) | Public or session | Better Auth: sign-up, sign-in, Google, verify, reset, sessions, change email and password |
| POST | `/onboarding` | Session | About you → profile and personal book |
| GET | `/me` | self | Profile, preferences, personal book id, counts |
| PATCH | `/me` | self | Profile and privacy |
| PATCH | `/me/preferences` | self | Theme, format, defaults |
| GET | `/me/notification-preferences` | self | Event × channel |
| PUT | `/me/notification-preferences` | self | Save them |
| GET | `/me/payment-methods` | self | List |
| POST | `/me/payment-methods` | self | Add |
| PATCH | `/me/payment-methods/:id` | self | Rename or archive |
| GET | `/me/real-accounts` | self | Accounts with portions across my books |
| POST | `/me/real-accounts` | self | Register |
| PATCH | `/me/real-accounts/:id` | self | Edit or archive |
| POST | `/me/consents` | self | Grant or withdraw, for example AI |
| POST | `/me/deletion` | self, fresh | Start 14-day deletion |
| DELETE | `/me/deletion` | self | Cancel |
| GET | `/me/export` | self, fresh | Zip of everything I can export |

### People and invitations
| Method | Path | Who | Does |
|---|---|---|---|
| POST | `/people/search` | any | `{by, query}`. POST keeps details out of URLs |
| GET | `/people/:userId` | any | Public profile |
| POST | `/books/:bookId/invitations` | admin, or writer for outsiders | Invite. Returns a link once, for open invites |
| GET | `/books/:bookId/invitations` | reader | List |
| GET | `/invitations` | any | Mine |
| POST | `/invitations/preview` | any | By id or token |
| POST | `/invitations/accept` | any | By id or token |
| POST | `/invitations/:id/decide` | inviter, admin, invitee | Confirm, revoke, decline |

### Home
| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/home` | any | Partnerships, totals per currency, invitations, attention list |
| GET | `/notifications` | self | List and unread count |
| POST | `/notifications/read` | self | Mark read |
| POST | `/push-subscriptions` | self | Subscribe this browser |
| DELETE | `/push-subscriptions/:id` | self | Unsubscribe |

### Books and structure
| Method | Path | Who | Does |
|---|---|---|---|
| POST | `/books` | any | Create an empty partnership |
| GET | `/books` | any | Mine |
| GET | `/books/:bookId` | reader | Settings, role, setup progress |
| PATCH | `/books/:bookId` | admin | Settings |
| GET | `/books/:bookId/dashboard` | reader | `?from&to` |
| GET | `/books/:bookId/holdings` | reader | Sections by heading |
| GET | `/books/:bookId/members` | reader | People with capital |
| PATCH | `/books/:bookId/members/:memberId` | admin | Role or remove |
| GET | `/books/:bookId/structure` | reader | Headings, sections, purposes, categories |
| POST | `/books/:bookId/headings` | writer | Create |
| PATCH | `/books/:bookId/headings/:id` | writer | Edit, order, archive |
| POST | `/books/:bookId/sections` | writer | Create |
| GET | `/books/:bookId/sections/:id` | reader | Detail and figures |
| PATCH | `/books/:bookId/sections/:id` | writer | Edit, archive |
| POST | `/books/:bookId/purposes` | writer | Create |
| PATCH | `/books/:bookId/purposes/:id` | writer | Edit, archive |
| POST | `/books/:bookId/categories` | writer | Create |
| PATCH | `/books/:bookId/categories/:id` | writer | Edit, archive |
| GET | `/books/:bookId/parties` | reader | With linked status |
| POST | `/books/:bookId/parties` | writer | Create |
| PATCH | `/books/:bookId/parties/:id` | writer | Edit, archive |
| POST | `/books/:bookId/parties/:id/unlink` | writer | With a reason |

### Money: one door
| Method | Path | Who | Does |
|---|---|---|---|
| POST | `/books/:bookId/commands` | writer | Create or preview a draft |
| GET | `/books/:bookId/commands` | reader | Queue by status |
| GET | `/books/:bookId/commands/:id` | reader | Draft, preview, result |
| PATCH | `/books/:bookId/commands/:id` | author | Change and preview again |
| POST | `/books/:bookId/commands/:id/confirm` | author | `{previewHash}` |
| POST | `/books/:bookId/commands/:id/cancel` | author | Cancel a draft |
| POST | `/books/:bookId/commands/:id/execute` | writer | Run an approved command |
| GET | `/books/:bookId/timeline` | reader | Filters: section, person, type, dates, archived |
| GET | `/books/:bookId/entries/:id` | reader | Sides, notes, files, history, corrections |
| POST | `/books/:bookId/entries/:id/acknowledge` | writer | Acknowledge |
| POST | `/books/:bookId/entries/:id/dispute` | writer | Opens an issue |
| POST | `/books/:bookId/entries/:id/verification` | writer | New label |
| POST | `/books/:bookId/entries/:id/corrections` | writer | Propose |
| POST | `/books/:bookId/corrections/:id/decide` | author, admin, proposer | Accept, decline, withdraw |

### Approvals
| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/books/:bookId/approvals` | reader | With votes |
| POST | `/books/:bookId/approvals/:id/vote` | voter | `{decision, payloadHash, note}` |
| POST | `/books/:bookId/approvals/:id/override` | admin | `{memberId, payloadHash, note}` |
| POST | `/books/:bookId/approvals/:id/cancel` | writer | With a reason |

### Loans
| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/books/:bookId/loans` | reader | Filters and totals |
| GET | `/books/:bookId/loans/:loanId` | reader | Terms, schedule, events, reports, profit |
| POST | `/books/:bookId/loans/:loanId/schedule-preview` | writer | Schedule for proposed terms |
| PATCH | `/books/:bookId/loans/:loanId` | writer | Reminders, payment method, private note |
| POST | `/books/:bookId/loans/:loanId/reports/:id/reject` | writer | Reject with a note |
| POST | `/books/:bookId/loans/:loanId/agreements` | writer | Send for latest terms |
| GET | `/me/loans/borrowed` | party | My loan tabs |
| GET | `/me/loans/lent` | self | Personal loans I gave |
| GET | `/me/loans/funded` | party | Co-funded |
| POST | `/shared/loans/:loanId/reports` | party | "I paid" |
| POST | `/shared/reports/:id/withdraw` | party | Withdraw |
| POST | `/shared/loans/:loanId/responses` | party | Acknowledge, dispute, confirm balance |
| POST | `/shared/agreements/:id/code` | party | Email a code |
| POST | `/shared/agreements/:id/accept` | party | `{code, sha256}` |
| POST | `/shared/agreements/:id/decline` | party | Decline |
| POST | `/shared/parties/:partyId/book` | party | Keep this in my book |

### Deals
| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/books/:bookId/deals` | reader | List with balances |
| GET | `/books/:bookId/deals/:dealId` | reader | Sides, accounts, rounds, who owes whom |
| PATCH | `/books/:bookId/deals/:dealId` | writer | Name, default ratio, close |
| GET | `/books/:bookId/application-accounts` | reader | Reusable list |
| POST | `/books/:bookId/application-accounts` | writer | Add |
| PATCH | `/books/:bookId/application-accounts/:id` | writer | Edit, archive |
| POST | `/books/:bookId/deals/:dealId/accounts` | writer | Use an account in this deal |
| GET | `/me/deals` | party | Deals shared with me |
| POST | `/shared/deals/:dealId/responses` | party | Acknowledge or dispute |

### Profit
| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/books/:bookId/splits` | reader | History |
| GET | `/books/:bookId/splits/:id` | reader | Saved calculation |
| POST | `/books/:bookId/splits/preview` | writer | All methods. Saves nothing |
| POST | `/books/:bookId/splits/:id/choice` | self | Withdraw or reinvest |

### Checking and issues
| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/books/:bookId/checks` | reader | History |
| POST | `/books/:bookId/checks` | writer | Perform a check |
| GET | `/books/:bookId/issues` | reader | Including approvals, drafts, corrections |
| POST | `/books/:bookId/issues` | writer | Raise |
| PATCH | `/books/:bookId/issues/:id` | writer | Owner or resolve |
| GET | `/books/:bookId/audit` | reader | Change history |

### Files, import, export
| Method | Path | Who | Does |
|---|---|---|---|
| POST | `/files` | any | Multipart, 3 MB maximum |
| GET | `/files/:id` | Authorised | Streams through the server |
| POST | `/books/:bookId/attachments` | writer | Attach |
| POST | `/books/:bookId/imports` | writer | Start from an uploaded file |
| PATCH | `/books/:bookId/imports/:id` | writer | Mapping |
| GET | `/books/:bookId/imports/:id/rows` | reader | With labels and errors |
| POST | `/books/:bookId/imports/:id/run` | writer | History and drafts |
| PATCH | `/books/:bookId/imports/:id/rows/:rowId` | writer | Label or fix |
| GET | `/books/:bookId/export` | reader | Spreadsheet or CSV zip |

### AI
| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/ai/usage` | self | Remaining today |
| POST | `/books/:bookId/ai/messages` | writer | Question, answer or draft |
| POST | `/books/:bookId/ai/sessions/:id/answer` | self | Answer a follow-up |

### Outside v1
| Path | Trigger |
|---|---|
| `/api/health` | Anyone. No database access |
| `/api/jobs/morning`, `/api/jobs/sweep` | Cron with a bearer secret |

## 3. The command exchange

```json
POST /api/v1/books/{bookId}/commands
{
  "id": "0192f0c4-…",
  "type": "money.transfer",
  "version": 1,
  "payload": {
    "occurredOn": "2026-01-29",
    "amountMinor": "500000",
    "from": { "sectionId": "…", "purposeId": null },
    "to":   { "sectionId": "…", "purposeId": "…" }
  }
}
```
```json
200
{
  "id": "0192f0c4-…",
  "status": "ready",
  "previewHash": "9f2c…",
  "preview": {
    "title": "Move ₹5,000 from Bank 2 to Bank 1 (IPO reserve)",
    "sides": [
      { "label": "Bank 2, free", "changeMinor": "-500000" },
      { "label": "Bank 1, IPO reserve", "changeMinor": "500000" }
    ],
    "balancesAfter": [{ "label": "IPO reserve", "minor": "1100000" }],
    "warnings": []
  },
  "approval": null
}
```

| Response to confirm | Meaning |
|---|---|
| 201 `posted` | Recorded |
| 202 `needs_approval` | Waiting for members |
| 409 `PREVIEW_CHANGED` | Contains the new preview |
| 422 `NEEDS_INPUT` | Contains questions |

## 4. Error catalogue

| HTTP | Codes |
|---|---|
| 400 | `INVALID_BODY`, `BAD_MONEY`, `BAD_DECISION`, `BAD_TIME_ZONE` |
| 401 | `UNAUTHENTICATED`, `FRESH_SESSION_REQUIRED` |
| 403 | `NOT_ALLOWED`, `EMAIL_NOT_VERIFIED`, `PROFILE_REQUIRED`, `ONLY_AUTHOR_CONFIRMS`, `ONLY_AUTHOR_OR_ADMIN`, `ONLY_LENDING_PARTNER`, `ONLY_RAISER_RESOLVES`, `CANNOT_CONFIRM_OWN_LOAN`, `USE_OWN_VOTE`, `NOT_YOUR_ACCOUNT`, `PERSONAL_BOOK_IS_PRIVATE`, `BAD_ORIGIN` |
| 404 | `NOT_FOUND`, `INVITE_INVALID`, `INVITE_FOR_SOMEONE_ELSE` |
| 409, try again or refresh | `PREVIEW_CHANGED`, `ID_REUSED`, `COMMAND_CLOSED`, `COMMAND_FROZEN`, `BAD_STATUS_CHANGE`, `ALREADY_DECIDED`, `ALREADY_RESPONDED`, `ALREADY_DONE`, `ALREADY_MEMBER`, `ALREADY_LINKED`, `SPLIT_STALE`, `ISSUE_CLOSED`, `APPROVAL_STILL_OPEN` |
| 422, a rule | `NEEDS_INPUT`, `START_DATE_REQUIRED`, `START_DATE_FIXED`, `BEFORE_START_DATE`, `FUTURE_DATE`, `PERIOD_LOCKED`, `PERIOD_OVERLAP`, `PURPOSE_INSUFFICIENT`, `PURPOSE_NOT_EMPTY`, `SECTION_NOT_EMPTY`, `WRONG_SECTION_TYPE`, `NATIVE_AMOUNT_REQUIRED`, `APPROVAL_REQUIRED`, `APPROVAL_INVALID`, `WAITING_PERIOD`, `MEMBER_HAS_STAKE`, `LAST_ADMIN`, `USE_AN_INVITATION`, `BAD_MANAGER`, `CONTRIBUTION_DISPUTED`, `OPENING_UNRESOLVED`, `UNITS_UNAVAILABLE`, `CANNOT_REVERSE`, `HISTORY_CANNOT_POST`, `RATIO_NOT_100_PERCENT`, `BOOK_ARCHIVED`, `PREVIEW_REQUIRED`, `HELD_MONEY` |
| 429 | `RATE_LIMITED`, `AI_LIMIT`, `EMAIL_LIMIT` |
| 500, a bug to investigate | `ACCOUNT_NOT_ALLOWED`, `REPLACES_LIVE_ENTRY`, `SPLIT_NOT_LOCKED`, `ENTRY_NOT_BALANCED`, `ENTRY_NEEDS_TWO_SIDES`, `ENTRY_ALREADY_SAVED`, `NOT_CONFIRMED`, `NOT_WHAT_WAS_APPROVED`, `REVERSAL_NOT_EXACT`, `REVERSAL_KEEPS_DATE`, `HEADLINE_TOO_LARGE`, `LINE_MISSING_*`, `WRONG_FUNDER`, `WRONG_VALUATION`, `LOAN_INCOMPLETE`, `LOAN_FUNDERS_FIXED`, `DEFAULT_NOT_DECLARED`, `OUTCOME_NOT_BALANCED`, `SPLIT_NOT_BALANCED`, `SPLIT_SHARES_DIFFER`, `SPLIT_NOT_POSTED`, `AGREEMENT_INVALID`, `PERMANENT_RECORD`, `MUST_START_AS_DRAFT`, `MUST_START_AS_PROPOSED`, `NOT_PERSONAL`, `NOT_DUE` |
| 503 | `AI_UNAVAILABLE`, `STORAGE_UNAVAILABLE`, `MAINTENANCE` |
