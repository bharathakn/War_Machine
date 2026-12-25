# Source and test directory

[Handbook](README.md) · [Engineering map](engineering.md) · [SQL index](database.md)

Paths link to Codex files. The right column lists named exports found in source declarations. Default components, side effects, private helpers and re-exports can require opening the file. For a change, trace the user action across layers.


## .github

| File | Named exports or role |
|---|---|
| [`.github/workflows/backup.yml`](../../.github/workflows/backup.yml) | Workflow |
| [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) | Workflow |

## public

| File | Named exports or role |
|---|---|
| [`public/sw.js`](../../public/sw.js) | Browser asset |

## scripts

| File | Named exports or role |
|---|---|
| [`scripts/backup/delta.mjs`](../../scripts/backup/delta.mjs) | `excluded`, `stableSettings`, `catalog`, `inventory`, `schemaVersion`, `saveIndex`, `openIndex`, `sequences`, `createDelta`, `applyDelta` |
| [`scripts/backup/ledger.mjs`](../../scripts/backup/ledger.mjs) | `fingerprints`, `verify` |
| [`scripts/backup/nightly.mjs`](../../scripts/backup/nightly.mjs) | Operational script |
| [`scripts/backup/process.mjs`](../../scripts/backup/process.mjs) | `run`, `postgres` |
| [`scripts/backup/publish.mjs`](../../scripts/backup/publish.mjs) | Operational script |
| [`scripts/backup/restore.mjs`](../../scripts/backup/restore.mjs) | `restore` |
| [`scripts/backup/weekly-index.mjs`](../../scripts/backup/weekly-index.mjs) | Operational script |
| [`scripts/check-migrations.mjs`](../../scripts/check-migrations.mjs) | Operational script |
| [`scripts/local-demo.mjs`](../../scripts/local-demo.mjs) | Operational script |
| [`scripts/local.mjs`](../../scripts/local.mjs) | Operational script |
| [`scripts/migrate.mjs`](../../scripts/migrate.mjs) | `migrate` |
| [`scripts/rehearse-release.mjs`](../../scripts/rehearse-release.mjs) | `rehearse` |
| [`scripts/staging-check.mjs`](../../scripts/staging-check.mjs) | Operational script |

## src/app

| File | Named exports or role |
|---|---|
| [`src/app/api/auth/[...all]/route.ts`](../../src/app/api/auth/%5B...all%5D/route.ts) | Module |
| [`src/app/api/health/route.ts`](../../src/app/api/health/route.ts) | `GET` |
| [`src/app/api/jobs/[job]/route.ts`](../../src/app/api/jobs/%5Bjob%5D/route.ts) | `maxDuration`, `GET` |
| [`src/app/api/v1/[...path]/route.ts`](../../src/app/api/v1/%5B...path%5D/route.ts) | `dynamic` |
| [`src/app/api/v1/agreements/[agreement]/pdf/route.ts`](../../src/app/api/v1/agreements/%5Bagreement%5D/pdf/route.ts) | `POST` |
| [`src/app/api/v1/books/[book]/imports/route.ts`](../../src/app/api/v1/books/%5Bbook%5D/imports/route.ts) | `POST`, `GET` |
| [`src/app/api/v1/files/[file]/route.ts`](../../src/app/api/v1/files/%5Bfile%5D/route.ts) | `GET` |
| [`src/app/api/v1/files/route.ts`](../../src/app/api/v1/files/route.ts) | `POST` |
| [`src/app/design.css`](../../src/app/design.css) | Styles |
| [`src/app/invite/page.tsx`](../../src/app/invite/page.tsx) | `Invite` |
| [`src/app/layout.tsx`](../../src/app/layout.tsx) | `dynamic`, `metadata`, `viewport`, `Layout` |
| [`src/app/manifest.ts`](../../src/app/manifest.ts) | `manifest` |
| [`src/app/overview.css`](../../src/app/overview.css) | Styles |
| [`src/app/page.tsx`](../../src/app/page.tsx) | `Page` |
| [`src/app/privacy/page.tsx`](../../src/app/privacy/page.tsx) | `Privacy` |
| [`src/app/sign-in/page.tsx`](../../src/app/sign-in/page.tsx) | `Page` |
| [`src/app/style.css`](../../src/app/style.css) | Styles |
| [`src/app/terms/page.tsx`](../../src/app/terms/page.tsx) | `Terms` |
| [`src/app/workspace/page.tsx`](../../src/app/workspace/page.tsx) | `Page` |

## src/contracts

| File | Named exports or role |
|---|---|
| [`src/contracts/categories.ts`](../../src/contracts/categories.ts) | `categoryNames`, `CategoryId`, `marketId` |
| [`src/contracts/commands.ts`](../../src/contracts/commands.ts) | `fields`, `Field`, `commands`, `Payload` |

## src/domain

| File | Named exports or role |
|---|---|
| [`src/domain/commands/parse.ts`](../../src/domain/commands/parse.ts) | `parsePayload` |
| [`src/domain/commands/recipes.ts`](../../src/domain/commands/recipes.ts) | `Line`, `Valuation`, `Recipe`, `derive` |
| [`src/domain/imports/sheet.ts`](../../src/domain/imports/sheet.ts) | `hash`, `mapping`, `Mapping`, `sheets`, `classify` |
| [`src/domain/money/borrowed.ts`](../../src/domain/money/borrowed.ts) | `activeLoanEvents`, `outstandingPrincipal` |
| [`src/domain/money/deal-revision.ts`](../../src/domain/money/deal-revision.ts) | `PreviousOutcome`, `revisedOutcome`, `hostObligations` |
| [`src/domain/money/engine.mjs`](../../src/domain/money/engine.mjs) | `SCALE`, `sum`, `roundDiv`, `allocate`, `dayNo`, `dayStr`, `addMonths`, `emiAmount`, `accrue`, `schedule`, `dueState`, `paymentStatus`, `sharePayment`, `dealOutcome`, `whoPaysWhom`, `splitAmount`, `shareByUnits`, `timeWeights`, `replayUnits`, `checkpointAfter` |
| [`src/domain/money/format.ts`](../../src/domain/money/format.ts) | `toMinor`, `displayMoney`, `decimalAmount` |
| [`src/domain/money/fx.ts`](../../src/domain/money/fx.ts) | `Quote`, `CurrencySection`, `FxSlot`, `FxInput`, `convertNative`, `fxSlots`, `convertedFields` |
| [`src/domain/money/ipo-banks.ts`](../../src/domain/money/ipo-banks.ts) | `IpoBank`, `sameHolder`, `availableCash`, `availableFor`, `canFund` |
| [`src/domain/money/review.ts`](../../src/domain/money/review.ts) | `balanceEffect`, `bankChanges`, `netResult` |

## src/proxy.ts

| File | Named exports or role |
|---|---|
| [`src/proxy.ts`](../../src/proxy.ts) | `proxy`, `config` |

## src/server

| File | Named exports or role |
|---|---|
| [`src/server/auth.ts`](../../src/server/auth.ts) | `appUrl`, `deliverEmail`, `auth`, `memberSession` |
| [`src/server/books.ts`](../../src/server/books.ts) | `bookRequest` |
| [`src/server/commands.ts`](../../src/server/commands.ts) | `makeDraft`, `confirm` |
| [`src/server/corrections.ts`](../../src/server/corrections.ts) | `correctable`, `correctionRecipe` |
| [`src/server/db.ts`](../../src/server/db.ts) | `Connection`, `authPool`, `jobsPool`, `withUser` |
| [`src/server/deal-revisions.ts`](../../src/server/deal-revisions.ts) | `revisionRecipe` |
| [`src/server/deals.ts`](../../src/server/deals.ts) | `configureDeal`, `DealFact`, `dealRecipe`, `recordDeal`, `dealOptions` |
| [`src/server/exports.ts`](../../src/server/exports.ts) | `exportBook` |
| [`src/server/funding.ts`](../../src/server/funding.ts) | `contributions`, `saveFunding`, `fundingRecipe` |
| [`src/server/fx.ts`](../../src/server/fx.ts) | `applyCurrency`, `checkNativeBalances` |
| [`src/server/holdings.ts`](../../src/server/holdings.ts) | `holdings` |
| [`src/server/http.ts`](../../src/server/http.ts) | `HttpError`, `reply`, `failure` |
| [`src/server/ipo-banks.ts`](../../src/server/ipo-banks.ts) | `ipoBanks` |
| [`src/server/jobs.ts`](../../src/server/jobs.ts) | `authorizeJob`, `pushEndpoint`, `runJob` |
| [`src/server/linked.ts`](../../src/server/linked.ts) | `offerCopies` |
| [`src/server/loans.ts`](../../src/server/loans.ts) | `createLoan`, `changeTerms` |
| [`src/server/mirror.ts`](../../src/server/mirror.ts) | `localApplication`, `prepareMirror` |
| [`src/server/moves.ts`](../../src/server/moves.ts) | `moveOptions`, `draftMove`, `confirmMove` |
| [`src/server/payment-methods.ts`](../../src/server/payment-methods.ts) | `paymentMethods`, `savePaymentMethod`, `payTo` |
| [`src/server/payouts.ts`](../../src/server/payouts.ts) | `splitChoices`, `payoutSplit` |
| [`src/server/personal-home.ts`](../../src/server/personal-home.ts) | `ordinaryDraft`, `personalHome` |
| [`src/server/physical.ts`](../../src/server/physical.ts) | `physicalQuantity`, `checkQuantityHistory` |
| [`src/server/profit.ts`](../../src/server/profit.ts) | `calculateSplit` |
| [`src/server/records.ts`](../../src/server/records.ts) | `manageRecord`, `deletedRecords` |
| [`src/server/reopen.ts`](../../src/server/reopen.ts) | `ReopenPlan`, `reopenPlan`, `postReopen` |
| [`src/server/reports.ts`](../../src/server/reports.ts) | `financialReport` |
| [`src/server/scheduled-loans.ts`](../../src/server/scheduled-loans.ts) | `scheduledLoans` |
| [`src/server/sharing.ts`](../../src/server/sharing.ts) | `sharedAction` |
| [`src/server/storage.ts`](../../src/server/storage.ts) | `object`, `newObjectKey`, `upload` |
| [`src/server/timeline.ts`](../../src/server/timeline.ts) | `timelineOptions`, `timeline` |

## src/ui

| File | Named exports or role |
|---|---|
| [`src/ui/account-tools.tsx`](../../src/ui/account-tools.tsx) | `disablePush`, `AccountTools` |
| [`src/ui/audit-history.tsx`](../../src/ui/audit-history.tsx) | `AuditHistory` |
| [`src/ui/book-overview.tsx`](../../src/ui/book-overview.tsx) | `BookOverview` |
| [`src/ui/book-panels.tsx`](../../src/ui/book-panels.tsx) | `useRows`, `TimelineRow`, `transactionLabel`, `transactionTitle`, `transactionSubject`, `TransactionDetail`, `Timeline`, `Issues`, `SectionForm`, `PurposeForm`, `Setup`, `Partnership`, `Approvals`, `CheckBook` |
| [`src/ui/brand.tsx`](../../src/ui/brand.tsx) | `Mark`, `Brand`, `PaperLines` |
| [`src/ui/category-name.tsx`](../../src/ui/category-name.tsx) | `EditCategory` |
| [`src/ui/date-input.tsx`](../../src/ui/date-input.tsx) | `DateInput` |
| [`src/ui/deals.tsx`](../../src/ui/deals.tsx) | `Deals`, `SharedDeal`, `SharedDeals` |
| [`src/ui/download-report.tsx`](../../src/ui/download-report.tsx) | `DownloadReport` |
| [`src/ui/entry-amount.tsx`](../../src/ui/entry-amount.tsx) | `EntryAmount` |
| [`src/ui/entry.tsx`](../../src/ui/entry.tsx) | `draftFields`, `Entry` |
| [`src/ui/forms.tsx`](../../src/ui/forms.tsx) | `SubmitForm`, `Onboard` |
| [`src/ui/holdings.tsx`](../../src/ui/holdings.tsx) | `Holding`, `Holdings` |
| [`src/ui/http.ts`](../../src/ui/http.ts) | `api` |
| [`src/ui/imports.tsx`](../../src/ui/imports.tsx) | `Imports` |
| [`src/ui/ipo-bank.tsx`](../../src/ui/ipo-bank.tsx) | `useIpoBank` |
| [`src/ui/ledger-view.tsx`](../../src/ui/ledger-view.tsx) | `money`, `day`, `initials`, `Summary`, `Crumbs`, `Forward`, `Modal` |
| [`src/ui/lending.tsx`](../../src/ui/lending.tsx) | `Lending` |
| [`src/ui/linked.tsx`](../../src/ui/linked.tsx) | `Linked` |
| [`src/ui/list-order.tsx`](../../src/ui/list-order.tsx) | `Orders`, `OrderContext`, `arranged`, `useOrder`, `Rearrange` |
| [`src/ui/markets.tsx`](../../src/ui/markets.tsx) | `groupFor`, `accountUrl`, `Markets` |
| [`src/ui/moves.tsx`](../../src/ui/moves.tsx) | `MoveSection` |
| [`src/ui/native-currency.tsx`](../../src/ui/native-currency.tsx) | `CurrencyAmount`, `NativeDetails` |
| [`src/ui/payment-methods.tsx`](../../src/ui/payment-methods.tsx) | `personalFile`, `PaymentMethods` |
| [`src/ui/personal-home.tsx`](../../src/ui/personal-home.tsx) | `PersonalSummary`, `PersonalHome`, `SavedDrafts` |
| [`src/ui/profile-menu.tsx`](../../src/ui/profile-menu.tsx) | `ProfileMenu` |
| [`src/ui/profit-choices.tsx`](../../src/ui/profit-choices.tsx) | `ProfitLink`, `ProfitChoices` |
| [`src/ui/profit-splitting.tsx`](../../src/ui/profit-splitting.tsx) | `ProfitSplitting` |
| [`src/ui/pwa.tsx`](../../src/ui/pwa.tsx) | `Pwa` |
| [`src/ui/record-actions.tsx`](../../src/ui/record-actions.tsx) | `RecordKind`, `RecordActions`, `RecordManager`, `TransactionActions` |
| [`src/ui/review.tsx`](../../src/ui/review.tsx) | `Effects`, `Review` |
| [`src/ui/shared-loans.tsx`](../../src/ui/shared-loans.tsx) | `BorrowedLoan`, `AgreementPDF`, `Borrower`, `FundedLoan`, `Funded` |
| [`src/ui/sign-in.tsx`](../../src/ui/sign-in.tsx) | `SignIn` |
| [`src/ui/timeline-link.tsx`](../../src/ui/timeline-link.tsx) | `TimelineLink` |
| [`src/ui/types.ts`](../../src/ui/types.ts) | `Option`, `Book`, `SplitChoice`, `BookData`, `Profile`, `Invitation`, `HomeData`, `ReviewLine`, `ShareResult`, `Preview`, `NativeDisplay` |
| [`src/ui/welcome.tsx`](../../src/ui/welcome.tsx) | `CreatePartnership`, `Welcome` |
| [`src/ui/workspace.tsx`](../../src/ui/workspace.tsx) | `Workspace` |

## tests/database

| File | Named exports or role |
|---|---|
| [`tests/database/diff.test.mjs`](../../tests/database/diff.test.mjs) | Module |
| [`tests/database/driver.mjs`](../../tests/database/driver.mjs) | `uuid`, `R`, `connect` |
| [`tests/database/migrate.mjs`](../../tests/database/migrate.mjs) | `PW`, `url`, `fresh` |
| [`tests/database/paths.test.mjs`](../../tests/database/paths.test.mjs) | Module |
| [`tests/database/recovery.mjs`](../../tests/database/recovery.mjs) | Module |
| [`tests/database/run-story.mjs`](../../tests/database/run-story.mjs) | Module |
| [`tests/database/story.mjs`](../../tests/database/story.mjs) | `story` |

## tests/domain

| File | Named exports or role |
|---|---|
| [`tests/domain/deal-revision.test.ts`](../../tests/domain/deal-revision.test.ts) | Module |
| [`tests/domain/engine.test.mjs`](../../tests/domain/engine.test.mjs) | Module |
| [`tests/domain/fx.test.ts`](../../tests/domain/fx.test.ts) | Module |
| [`tests/domain/ipo-banks.test.ts`](../../tests/domain/ipo-banks.test.ts) | Module |
| [`tests/domain/records.test.ts`](../../tests/domain/records.test.ts) | Module |
| [`tests/domain/review.test.ts`](../../tests/domain/review.test.ts) | Module |
| [`tests/domain/spreadsheets.test.ts`](../../tests/domain/spreadsheets.test.ts) | Module |

## tests/e2e

| File | Named exports or role |
|---|---|
| [`tests/e2e/currency.mjs`](../../tests/e2e/currency.mjs) | `verifyCurrency` |
| [`tests/e2e/ipo-create.mjs`](../../tests/e2e/ipo-create.mjs) | `verifyIpoCreation` |
| [`tests/e2e/markets.mjs`](../../tests/e2e/markets.mjs) | `verifyMarkets` |
| [`tests/e2e/partnership-archive.mjs`](../../tests/e2e/partnership-archive.mjs) | `verifyArchive` |
| [`tests/e2e/payout.mjs`](../../tests/e2e/payout.mjs) | `verifyPayout` |
| [`tests/e2e/personal-home.mjs`](../../tests/e2e/personal-home.mjs) | `verifyPersonalHome` |
| [`tests/e2e/records.mjs`](../../tests/e2e/records.mjs) | `verifyRecords` |
| [`tests/e2e/review.mjs`](../../tests/e2e/review.mjs) | `verifyReview`, `verifyApplicationCopy` |
| [`tests/e2e/screens.mjs`](../../tests/e2e/screens.mjs) | `verifyBookScreens`, `verifyCategoryNames` |
| [`tests/e2e/split-broker.mjs`](../../tests/e2e/split-broker.mjs) | `verifySplitBroker` |
| [`tests/e2e/workspace.mjs`](../../tests/e2e/workspace.mjs) | Module |
