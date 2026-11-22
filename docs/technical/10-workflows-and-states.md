# 10 — Workflows and States

Implements Product Plan §18, §19 and Golden Rules 1, 2 and 7.

## 1. Command

```mermaid
stateDiagram-v2
    [*] --> draft: created or previewed
    draft --> draft: author edits
    draft --> cancelled: author cancels
    draft --> posted: author confirms a normal action
    draft --> needs_approval: author confirms a sensitive action
    needs_approval --> posted: approved and executed
    needs_approval --> rejected: someone declined
    needs_approval --> cancelled: withdrawn or out of date
    posted --> [*]
```

| Rule | Enforced by |
|---|---|
| Only the author edits or confirms a draft | Database |
| A preview is required to confirm | Database |
| Payload and preview freeze at confirmation | Database |
| The preview fingerprint is computed by the database | Database |
| Posted commands are final | Database |
| A draft never affects a balance | Drafts are not in the ledger |
| An approved command posts exactly its approved lines and values, and can't close without them | Database, at commit |
| Draft queue is visible to the book's members and viewers | Privacy policy |

A command with missing details stays a draft with a question list and no confirm button.

## 2. Who confirms what

| Action | Needed | `approvals.action` |
|---|---|---|
| Ordinary entry, value, loan, payment, charge | Author | none |
| New contribution | Author, then acknowledge or dispute | none |
| Borrower's report | Lender | none |
| Default, write-off | Lending partner | none |
| Starting contributions | All | `opening_contributions` |
| Classify starting difference | All | `opening_classify` |
| Reduce, reverse or amend a contribution or other capital entry | All | `contribution_change` |
| Reverse a starting balance, because it moves the starting difference | All | `contribution_change` |
| Withdrawal | All | `withdrawal` |
| Payout | All | `payout` |
| Profit split | All | `profit_split` |
| Change inside a locked period | All | `locked_change`, or the action above with `touches_locked_period` |
| Move a section between personal and partnership | All | `section_move` |
| Resolve someone else's contribution dispute | All | `resolve_dispute` |
| Members, roles, settings | An admin, everyone notified | none |

"All" means every active admin and member when the request was made. A person alone in a book is "all", so their approval completes at once.

## 3. Approval

```mermaid
stateDiagram-v2
    [*] --> pending: voters fixed, proposer approves
    pending --> approved: last vote is approve
    pending --> rejected: any decline
    pending --> cancelled: withdrawn, stale or membership changed
    approved --> cancelled: before execution only
    approved --> [*]: executed
```

### No response
1. `override_after` = created + waiting period (default 7 days, minimum 3).
2. The pending member is reminded daily for three days, then every three days.
3. After that date, an admin **other than the silent member** can approve for them, one member at a time, with a note.
4. The vote shows "Approved by [admin] after no response from [member]", and the member is notified.
5. A decline is never overridden.
6. If the only admin is the silent one, the request waits.

### Membership changes
Adding a member, removing one, or switching someone to or from viewer cancels open approvals. They are proposed again with the new voter list.

### Execution
- The final vote commits first, then execution runs in its own transaction.
- If execution is blocked, the approval stays approved and the screen shows why, with "Record now".
- If the recalculated effects differ, the approval is cancelled as out of date.

## 4. Contribution acknowledgement and dispute

```mermaid
stateDiagram-v2
    [*] --> counted: confirmed
    counted --> acknowledged: every other member acknowledges
    counted --> disputed: a member disagrees
    acknowledged --> disputed: a member disagrees later
    disputed --> counted: raiser resolves or all approve a resolution
    disputed --> corrected: approved reversal
```

- It counts in every state except `corrected`.
- These are calculated from `entry_acks` and open issues, not stored.
- "Not yet acknowledged" never blocks a split. "Disputed" does.
- Admins cannot close someone else's dispute alone.

## 5. Correction

| Who | Path |
|---|---|
| Author of the entry | Reason → preview → confirm. Approval if it's a sensitive entry |
| Another member | Propose with a reason → author or an admin accepts → the acceptor previews and confirms → approval if sensitive |

```mermaid
stateDiagram-v2
    [*] --> proposed
    proposed --> accepted: author or admin
    proposed --> declined: author or admin
    proposed --> withdrawn: proposer
    accepted --> [*]: reversal and replacement
```

An open proposal appears in the issues list and on the entry's card.

## 6. Invitation

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> accepted: named user or verified email accepts
    pending --> claimed: someone opens a link
    claimed --> accepted: inviter or admin confirms the person
    pending --> declined
    claimed --> declined
    pending --> revoked
    claimed --> revoked
    pending --> expired: 7 days
    claimed --> expired: 7 days
```

## 7. Membership

| Change | Rule |
|---|---|
| Add | Invitation by an admin, accepted |
| Promote to admin | An admin |
| Admin to member | Allowed if another admin remains |
| To viewer, or remove | Allowed only with **no stake** |
| Re-join | Invitation. The same membership id is reused, so history stays attached |

A member has a stake if any of these is true:
- their capital isn't zero
- the book owes them money
- they had capital activity after the last lock
- they manage an active loan

## 8. Account deletion

```mermaid
stateDiagram-v2
    active --> deletion_pending: confirm and re-authenticate
    deletion_pending --> active: cancel within 14 days
    deletion_pending --> deleted: daily job
```

Blocked while they are the only admin of a partnership that has other people. During the 14 days the account is read-only.

| At deletion | Result |
|---|---|
| Sign-in, sessions, phone, email, bio, photo, payment methods, preferences | Removed |
| Personal book | Purged, except loans and deals shared with a linked person |
| Partnership and shared records | Kept |
| Name | Kept on those records |
| Membership | Kept, so capital stays attached. The admin no-response rule covers votes |
| Accepted agreements and consent proof | Kept |
| Backups | Expire within 12 weeks |

## 9. Issues

| Kind | Opened by | Closes when |
|---|---|---|
| `missing` | System or member | Information added |
| `mismatch` | A check | A later check matches, or resolved with a note |
| `estimated` | System | Verified |
| `disagreement` | Member | Raiser or members resolve |
| `negative_balance` | System | Balance no longer negative |
| `stale_value` | System | Value updated |
| `overdue` | System | No longer overdue |
| `setup` | System | Step done |
| `payment_disputed` | Borrower | Member resolves with a note |
| `other` | Member | Member resolves with a note |

System issues carry a dedupe key, so a daily job can't create copies. Approvals, drafts and proposed corrections are shown in the same list through queries and are not copied into `issues`.

## 10. Audit

- **Permanent tables** (entries, lines, values, loan events, deal facts) are their own history.
- **Changeable tables** write an audit row per change: who, when, which fields, reason, request id.
- Private fields record only "changed".
- Rows are hash-chained per book and per person. The daily check finds an edited or removed link. Comparing with backups finds a chain cut at its end.
- Members and viewers can read their book's history.
