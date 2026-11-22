# 20 — Data Safety: Backups, Updates, Rollback

Implements Product Plan §24. **A website update must never lose, damage or change a user's records.**

## 1. The eight promises and their mechanism

| Plan promise | Mechanism |
|---|---|
| Data and website separate | Data in Neon, code in Vercel. A deploy can't touch a disk |
| Backup before every update | Instant Neon branch and an encrypted dump, before any migration |
| Changes only add | Expand → switch → contract, checked in CI |
| Tested on a copy | Masked branch of production |
| Undo without undoing data | The schema supports the previous code. Vercel instant rollback |
| Totals unchanged | Ledger fingerprint at a watermark, before and after |
| Users can't truly delete | No delete permission, archive by reversal |
| Export | [19](19-files-import-export-checking.md#5-export) |

## 2. Layers of recovery

| Layer | Protects against | How far back | Where |
|---|---|---|---|
| Reversal | A user's mistake | Forever | The ledger |
| Point-in-time restore | Operator mistake, bad migration | 6 hours | Neon |
| Pre-release branch | Bad release | Last release, kept up to 7 days | Neon |
| Nightly backup | Provider loss, account loss | 14 days | Encrypted on GitHub |
| Weekly backup | Slow-noticed damage | 12 weeks | Encrypted on GitHub |
| Monthly owner copy | Loss of GitHub and Neon together | As kept | Owner's encrypted disk |

Targets: lose at most **24 hours** in a total provider disaster and 0–6 hours otherwise. Service back within **4 hours** once someone acts.

## 3. Backups

### Nightly workflow
```text
1. pg_dump 18 --format=custom over the DIRECT connection
     --exclude-table-data=auth.sessions
     --exclude-table-data=auth.verifications
     --exclude-table-data=auth.rate_limits
     --exclude-table-data=app.agreement_codes
2. pg_restore into an empty Postgres 18 inside the runner (create the three roles first)
3. integrity_problems() must be empty, and book count and fingerprints must match
4. encrypt with age to the owner's public key
5. copy storage objects that are new since the last manifest, encrypted
6. upload as release assets in the private repository "backups", with checksums
7. delete assets older than retention
```
Only an encrypted file leaves the runner. Step 2 means every backup is proven restorable on the night it is made.

### Size tiers, because free transfer is 5 GB a month

| Raw dump | Pattern | Transfer a month |
|---|---|---|
| Up to 40 MB, about 15,000 actions | Full every night | Up to 1.2 GB |
| 40–250 MB | Full weekly, plus nightly delta of entries, lines, values, loan events and deal facts since the last watermark | Up to about 1.1 GB |
| Over 250 MB | Alert. Decide using [03 §9](03-free-services-and-limits.md#9-when-free-is-no-longer-enough) | |

In the middle tier a total disaster keeps all money records to 24 hours, while profile and settings changes may be up to 7 days old.

### Keys
- `age` key pair made by the owner. Only the public key is in GitHub.
- Private key: two offline copies, never on the project drive.
- The owner proves the key works every 3 months by restoring.

## 4. Schema change rules

### Allowed in a normal release
- new table (with RLS, policies, grants and audit trigger in the same migration)
- new nullable column, or a column with a constant default
- new index
- new lookup row
- new function, or a compatible replacement
- a wider check constraint
- a new constraint as `not valid`, validated separately

### Never in a normal release
- drop table or column, rename, change type, narrow a constraint
- update or delete financial rows
- disable triggers or RLS
- edit an applied migration
- backfill permanent tables

### Replacing something

| Release | Step |
|---|---|
| N | **Expand:** add the new thing beside the old. Code writes both, reads old |
| N+1 | **Switch:** copy data, prove equality, read new |
| N+2 or later | **Contract:** retire the old, only with a written decision, a fresh verified backup and at least 30 days since the switch |

A permanent table is never backfilled. New meaning goes in a new table keyed by the old id, or is derived when read.

Outside function bodies, CI refuses migrations containing `drop`, `truncate`, `delete from`, `update app.`, `alter column … type`, `rename`, `disable trigger` or `disable row level security`, unless the file is labelled a reviewed contract step.

Every migration sets `lock_timeout = '5s'` and runs in a transaction.

## 5. Release pipeline

```mermaid
flowchart TB
    A["Manual start on a commit from main"] --> B["All tests"]
    B --> C["Watermarks and fingerprints of production"]
    C --> D["Pre-release branch and encrypted dump"]
    D --> E["Rehearsal branch from production"]
    E --> F["Mask personal details"]
    F --> G["Run migrations, compare fingerprints, integrity"]
    G -->|different| X["Stop. Production untouched"]
    G -->|same| H["Run migrations on production"]
    H --> I["Compare production fingerprints"]
    I -->|different| Y["Stop deploy and start recovery"]
    I -->|same| J["Deploy code"]
    J --> K["Smoke test"]
    K --> L["Delete rehearsal branch"]
```

Only one release runs at a time.

### Fingerprints
1. Before: for each book, save `ledger_seq` as its watermark and `ledger_fingerprint(book, watermark)`.
2. After: recompute with the **same watermark**. Entries made by users during the release don't disturb it.
3. Any difference stops the release.

### Masking
- [The script](reference/data-masking.md) refuses to run unless the transaction declares it is a test copy.
- It removes sessions, passwords, tokens, names, contacts, notes, payloads and free text.
- Amounts and dates stay, because they are what is being tested.
- After masking, the integrity check excludes only `audit_chain_broken`, which masking breaks by design.
- The branch is deleted at the end, including on failure.

Planning rehearsal result: dump, restore, mask and an additive migration all kept the fingerprint identical, none of 16 known personal strings remained, and a marker planted in free-text fields was fully removed.

## 6. Rollback

| Problem | Action | Data |
|---|---|---|
| Screens or logic broken | Vercel Instant Rollback to the previous deployment | Untouched |
| Older than the previous release | Revert commit and release again | Untouched |
| Migration failed | Its transaction rolled back. Fix and release again | Untouched |
| Migration succeeded, code rolled back | Nothing. The old code works with the expanded schema | Untouched |
| A formula bug posted wrong entries | Fix code. List affected entries. Users confirm corrections | History kept |
| Corruption | §7 | |

After an instant rollback Vercel stops auto-assigning production. The next release must promote explicitly.

**Never restore the database to undo a code problem.** It would erase what users recorded since.

## 7. Restore runbook

1. Switch on maintenance so no new writes arrive.
2. Branch the damaged database, to keep evidence.
3. Pick the newest good source: point in time, pre-release branch, nightly, weekly.
4. Restore into a **new** branch or project, never over the original.
5. For a new project: run the role bootstrap first, then `pg_restore`, then set new role passwords.
6. Apply deltas if the middle tier is in use, as owner, in sequence order.
7. Run integrity and fingerprints, and compare key totals with the last known export.
8. Point Vercel's connection strings at the restored database and redeploy.
9. List anything recorded after the restore point and tell those users.
10. Restore storage objects from the manifest.

## 8. Drills

| How often | Drill |
|---|---|
| Every night | Automatic restore check |
| Every month | Fresh dump into a runner database, run the database test suite. CI has no key to open stored backups |
| Every quarter | Owner decrypts and restores using the offline key, and times it |
| Before public launch | Full runbook into a new Neon project |

## 9. Deletion and backups

Purged personal data remains in encrypted backups for at most 12 weeks. If a backup is restored, re-run deletions completed since that backup before reopening. A list of deleted user ids and dates, with no other data, is kept with the manifests for this.
