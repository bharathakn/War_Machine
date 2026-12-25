# Keeping the handbook current

[Handbook](README.md) · [Change history](changes.md)

This handbook is shared by the owners and future agents. Update the affected Markdown in the same change as the behaviour it describes. Keep the current instructions in the relevant guide. Add a short historical note for changes that alter behaviour, data, testing or operations. The owner handles Git.

## Before changing a feature

1. Verify the requested branch and working tree. Respect existing edits. Read the handbook index, current boundaries and the relevant user and engineering pages.
2. Trace the page, form, contract, server checks, latest applicable migrations and tests on that branch. A plan documents a goal. A passing test documents a particular case. Check the code when they disagree.
3. Identify who can read, write, approve, restore and export the result. Decide how existing books, saved drafts and locked history behave after the change.

## Match a change to its documentation

| Change | Update these guides | Evidence to collect |
|---|---|---|
| Navigation, theme, profiles or permissions | [Tour](tour.md), [Access](access.md), [Engineering](engineering.md) | Mobile and desktop, alternate role, empty state, reload and navigation. |
| Money, opening rules or currencies | [Money](money.md), [Calculations](calculations.md), [Investments](investments.md), [Commands](commands.md) | Before and after balances, rounding, backdating, reversals and reports. |
| Loan, IPO or profit logic | [Loans](loans.md), [IPOs](ipo.md), [Profit](profit.md) as applicable | Two-sided example, relevant domain and DB tests, confirmation, privacy and lock behaviour. |
| Corrections, archive or validation | [Controls](controls.md), [Troubleshooting](troubleshooting.md) | Authorised and blocked paths, restored state, audit evidence. |
| Files, communication or exports | [Reports](reports.md), [Operations](operations.md) | Actual file contents or delivery path, quota and access failures. |
| Routes, modules, commands or migrations | [Engineering](engineering.md), [Source](source.md), [Database](database.md), [Commands](commands.md) | Compare names, optional fields, privileges and effective schema to the working tree. |
| Setup, tests or release | [Operations](operations.md), [Practice](practice.md), [Changes](changes.md) | Commands actually run, date, prerequisites, limitations and skipped tests. |

## Refresh the reference tables

These tables are checked-in snapshots. They do not update automatically.

* Compare the command and field tables with the `commands` and `fields` objects in [the contract](../../src/contracts/commands.ts). Include the parser’s extra fields and any UI-only restrictions.
* Compare the migration table with the filenames in [db/migrations](../../db/migrations/). Include new tables and function replacements. Describe ALTER statements and changed policies in the relevant workflow. Preserve applied checksums.
* Compare [source](source.md) with the current source, tests, scripts, service worker and workflow files. Check new files in the working tree as well as tracked files. Verify default exports and helpers manually.
* Add relative links to every new page, check that each destination exists and keep a route back to the index. Check examples against a synthetic book. Remove superseded instructions from current pages.

## Completion checklist

- [ ] The owner can find the change by the visible screen name and follow it without reading code.
- [ ] Examples show the starting values, action, result and any separate approval or cash movement.
- [ ] Engineering references explain affected contracts, database changes and failure cases.
- [ ] The index and change history match the current branch. Remaining work is labelled clearly.
- [ ] Verification distinguishes checks run now from inherited results. Missing coverage is disclosed.
- [ ] The diff contains no private data, credentials, generated builds or unintended changes.

## Change entry template

Copy into [the history](changes.md), with the newest change first. Use the actual date and identify the source revision when known.

```md
### YYYY-MM-DD • Short feature name

- **Owner impact** Describe what changed, where to find it and what happens to existing records.
- **Implementation** Link the relevant files, routes and migrations.
- **Verification** List completed tests and expected figures. Identify anything skipped.
- **Remaining work** Record unresolved issues and decisions.
```

The handbook does not require live financial information or credentials. Use invented names and figures even when a real example motivated the change.
