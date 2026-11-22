# 18 — Notifications and Scheduled Jobs

Implements Product Plan §22.

## 1. Delivery

```mermaid
flowchart LR
    T["Money or social action"] -->|same transaction| N["notifications"]
    T -->|same transaction| O["outbox"]
    O -->|"after the response"| D["Dispatcher"]
    J["Sweep job"] --> D
    D -->|"person's choices and daily budget"| E["Email"]
    D --> P["Push"]
    N --> B["Bell"]
```

- The notification is saved with the event, so a failed action notifies nobody.
- The dispatcher claims rows with `for update skip locked` and a 2-minute lease. Two can run safely.
- It checks the person's preferences when sending.
- The bell refreshes on navigation and when the window regains focus. **No polling**, because it would keep the database awake.

## 2. Content rules

| Channel | May contain | Never |
|---|---|---|
| In the site | Names, amounts | Anything the person can't already see |
| Email | Book name, actor, action, a link | Amounts in the subject, UPI IDs, tokens other than the one intended |
| Push | Short action and book name | **Amounts and borrower names.** Lock screens are public |

An invitation to an email with no account is sent directly, like P1 mail, because there is nobody to own a notification yet.

Wording is created from `kind` and `params` at display time. Links are internal paths, checked by the database.

## 3. Events

P0 is most important. ✓ means on by default.

| Kind | To | In site | Email | Push | Priority |
|---|---|:-:|:-:|:-:|:-:|
| Email verification, password reset, agreement code | That person | — | Always | — | P0 |
| `invite.received` | Invitee | ✓ | ✓ | ✓ | P1 |
| `invite.claimed` | Inviter | ✓ | ✓ | ✓ | P1 |
| `invite.accepted` | Inviter | ✓ | — | ✓ | P2 |
| `approval.requested` | Voters | ✓ | ✓ | ✓ | P1 |
| `approval.reminder` | Silent voter | ✓ | ✓ | ✓ | P2 |
| `approval.override_available` | Other admins | ✓ | — | ✓ | P2 |
| `approval.overridden` | That member | ✓ | Always | ✓ | P1 |
| `approval.decided` | Proposer | ✓ | — | ✓ | P2 |
| `entry.recorded` | Other members | ✓ | — | — | P3 |
| `contribution.recorded` | Other members | ✓ | ✓ | ✓ | P2 |
| `entry.disputed` | Author and members | ✓ | ✓ | ✓ | P1 |
| `correction.proposed` | Author and admins | ✓ | — | ✓ | P2 |
| `correction.decided` | Proposer | ✓ | — | — | P3 |
| `loan.created` | Linked borrower | ✓ | ✓ | ✓ | P1 |
| `payment.reported` | Lending partner | ✓ | ✓ | ✓ | P1 |
| `payment.decided` | Borrower | ✓ | ✓ | ✓ | P2 |
| `loan.due_soon` | Borrower, if reminders on | ✓ | ✓ | ✓ | P2 |
| `loan.overdue` | Lending partner, and borrower if reminders on | ✓ | ✓ | ✓ | P2 |
| `loan.defaulted` | Other members | ✓ | ✓ | — | P2 |
| `agreement.sent`, `agreement.decided` | Borrower, lender | ✓ | ✓ | ✓ | P1 |
| `deal.settlement_due` | Members and linked side | ✓ | — | ✓ | P2 |
| `split.locked` | Members | ✓ | ✓ | ✓ | P2 |
| `member.changed`, `settings.changed` | All members | ✓ | ✓ | — | P2 |
| `draft.offered` | Linked recipient | ✓ | — | ✓ | P2 |
| `account.deletion` | That person | ✓ | Always | — | P1 |

## 4. Email budget

Gmail allows 500 a day. One shared counter has a lower ceiling for less important mail, so sign-in keeps working on a busy day.

| Priority | Sends while today's count is below |
|---|---|
| P0 | 450 |
| P1 | 380 |
| P2 | 300 |
| P3 | 150 |

- Implemented as `use_quota('email', 'all', 1, ceiling)`.
- Held mail stays in the outbox for up to 24 hours, then only the in-site notice remains.
- Retries: 1 minute, 10 minutes, 1 hour, 6 hours, then `dead`.
- An invalid address is never retried.
- P0 mail contains secrets, so it is sent directly after the response and **never stored** in the outbox. The person can press "Send again".
- Connection: `smtp.gmail.com:465` with TLS. Sender name "War Machine". Plain text and simple HTML.

## 5. Push

- VAPID keys per environment.
- Subscribe only after a tap. Store endpoint and keys per browser.
- Delete the subscription on 404 or 410, and at sign-out.
- iPhone needs the installed app. The settings screen detects and explains this.

## 6. Scheduled jobs

Vercel Hobby runs each cron once a day, up to 59 minutes late.

```json
{
  "crons": [
    { "path": "/api/jobs/morning", "schedule": "30 3 * * *" },
    { "path": "/api/jobs/sweep",   "schedule": "30 11 * * *" }
  ]
}
```
In India these are about 9:00–10:00 and 17:00–18:00.

Both check `Authorization: Bearer $CRON_SECRET`, use `wm_jobs`, take an advisory lock, write `job_runs`, are safe to run twice, and stop at 250 seconds.

### Morning
| # | Task | Detail |
|---|---|---|
| 1 | Expire | Invitations older than 7 days |
| 2 | Approval reminders | Daily for 3 days, then every 3 days. Announce when override opens |
| 3 | Loan reminders | `next_due_on` within the loan's reminder days. Once per due date |
| 4 | Overdue | Recalculate. Open or close `overdue` issues. Notify once per date |
| 5 | Issues | Negative bank, stale value, unfinished setup. Deduplicated |
| 6 | Deletions | Accounts past 14 days: database purge, then remove returned storage keys |
| 7 | Tidy | Sign-in rows, abandoned sign-ups, expired AI sessions, codes, old rate counters, outbox over 30 days, errors over 30 days |
| 8 | Integrity | `integrity_problems()`. Email the operator if anything is returned |
| 9 | Dispatch | Drain the outbox |

### Sweep
Dispatch the outbox and retry failed storage deletions (their keys are saved in `job_runs.details`).

A missing agreement PDF is not a job. It is built the next time either side opens it, because attaching needs that person's permission.

### Dedupe keys

| Event | Key |
|---|---|
| Due soon | `loan-due:{loan}:{date}:{user}` |
| Overdue | `loan-overdue:{loan}:{date}:{user}` |
| Approval reminder | `approval:{id}:{member}:{today}` |
| Stale value issue | `stale:{section}` |
| Negative bank issue | `negative:{section}` |

## 7. Operator alerts

Plain emails with no user data, to the operator:
- integrity problem
- a job failed, or didn't run for 26 hours (noticed by GitHub's daily check)
- the email counter passed 350
- backup failure (GitHub's own failure email)
