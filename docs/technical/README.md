# War Machine — Technical Plan

| | |
|---|---|
| **Version** | 1 |
| **Date** | 22 November 2026 |
| **Built from** | [Product Plan](../../PLANNING.md), Version 6 |
| **Status** | Planning complete. The application has not been built. |
| **Next step** | Build-phase plan |

The Product Plan says **what** War Machine does. These documents say **how** it works.

---

## 1. The whole system in one picture

```mermaid
flowchart TB
    U["Phone or computer browser<br/>installable website"]
    subgraph V["Vercel Hobby, Singapore"]
        S["Screens"]
        A["API and sign-in"]
        E["Money engine"]
        J["Daily jobs"]
    end
    subgraph N["Neon Free, Singapore"]
        DB[("Postgres 18<br/>all records and rules")]
        F[("Private file storage")]
    end
    subgraph X["Free outside services"]
        G["Google sign-in"]
        M["Gmail for email"]
        Q["Groq for the AI assistant"]
        P["Browser push"]
    end
    subgraph H["GitHub Free"]
        CI["Tests and releases"]
        B["Encrypted backups"]
    end
    U -->|HTTPS| S
    U -->|HTTPS| A
    S --> DB
    A --> E
    E --> DB
    A --> F
    A --> G
    A --> M
    A --> Q
    J --> DB
    J --> M
    J --> P
    CI --> V
    CI --> DB
    DB --> B
    F --> B
```

The browser talks only to War Machine's own address. The database, files, email and AI are reached by the server. The one exception is the redirect to Google for sign-in.

## 2. Software for each part

| Part | Software | Runs on | Cost |
|---|---|---|---|
| Screens, server, API | Next.js, React, TypeScript | Vercel Hobby | ₹0 |
| Database | PostgreSQL 18 | Neon Free | ₹0 |
| Photos, proofs, PDFs | S3-compatible private storage | Neon Free | ₹0 |
| Sign-in | Better Auth, Google OAuth | Our server and database | ₹0 |
| Look and feel | Tailwind CSS, Radix UI, Lucide icons | Built into the site | ₹0 |
| Email | Nodemailer and a dedicated Gmail account | Gmail | ₹0 |
| Phone notifications | Web Push | Browser vendors | ₹0 |
| AI assistant | Open model with strict JSON output | Groq Free | ₹0 |
| Scheduled work | Cron | Vercel | ₹0 |
| Code, tests, releases | Git, GitHub Actions | GitHub Free | ₹0 |
| Backups | pg_dump, age encryption | Private GitHub repository | ₹0 |
| Phone app | Installable website (PWA) | Browser | ₹0 |

Render is not used. Its free database is deleted after 30 days. See [decision D-01](01-decisions.md).

## 3. The seven ideas everything rests on

1. **A book owns records.** A personal space is a book and a partnership is a book. One set of rules serves both.
2. **Every money movement is a balanced entry.** Two or more lines that add up to exactly zero. Balances are always calculated.
3. **One way to change money.** Command → preview → confirm → (approve) → post. Forms, AI, imports and borrower reports all use it.
4. **The money engine is pure.** It knows nothing about screens, AI or databases, so a redesign cannot change a number.
5. **The database is the last guard.** It refuses unbalanced entries, edits to history, missing approvals and cross-book access, even if the website code has a bug.
6. **Outsiders get chosen fields, never rows.** Borrowers and co-investors read through narrow functions that return only their part.
7. **Updates only add.** Each release is backed up, rehearsed on a masked copy, and compared by fingerprint.

## 4. Documents

### Read first
| Document | Answers |
|---|---|
| [01 Decisions](01-decisions.md) | What was chosen, why, and what was corrected in the Product Plan |
| [02 Architecture](02-architecture.md) | How all the parts connect |
| [03 Free services and limits](03-free-services-and-limits.md) | What ₹0 gives us and where it stops |
| [25 Risks and legal review](25-risks-and-legal-review.md) | What could go wrong |

### Foundation
| Document | Answers |
|---|---|
| [04 Tech stack](04-tech-stack.md) | Which libraries and versions |
| [05 Project structure](05-project-structure.md) | Where each piece of code lives |

### Money
| Document | Answers |
|---|---|
| [06 Ledger](06-money-ledger.md) | How every kind of money movement is recorded |
| [07 Loans](07-loans.md) | Schedules, payments, overdue, closing |
| [08 Joint deals](08-joint-deals.md) | IPO rounds, held money, settlement |
| [09 Profit and units](09-profit-and-units.md) | Profit, the five split methods, locking |
| [10 Workflows and states](10-workflows-and-states.md) | Drafts, approvals, corrections, status changes |

### People and safety
| Document | Answers |
|---|---|
| [11 Accounts, privacy, invitations](11-accounts-privacy-invitations.md) | Sign-in, profiles, who sees what |
| [12 Security](12-security.md) | Threats and the defence for each |

### Interfaces
| Document | Answers |
|---|---|
| [13 API](13-api.md) | Every endpoint and error |
| [14 Commands](14-commands.md) | Every action that changes money |
| [15 Screens and data map](15-screens-and-data-map.md) | Each screen → endpoint → table |
| [16 Design system](16-design-system.md) | Colours, type, components, accessibility |

### Services inside the product
| Document | Answers |
|---|---|
| [17 AI assistant](17-ai-assistant.md) | How a sentence becomes a safe draft |
| [18 Notifications and jobs](18-notifications-and-jobs.md) | Alerts, reminders, scheduled work |
| [19 Files, import, export, checking](19-files-import-export-checking.md) | Uploads, spreadsheets, reconciliation |

### Running it
| Document | Answers |
|---|---|
| [20 Data safety](20-data-safety.md) | Backups, updates, rollback, restore |
| [21 Deployment and operations](21-deployment-and-operations.md) | Environments, setup, monitoring |
| [22 Testing](22-testing.md) | What must pass before a release |
| [23 Worked example](23-worked-example.md) | The plan's story with real figures from Postgres |
| [24 Plan coverage](24-plan-coverage.md) | Every plan section → where it is designed |

### Data structures
Start with the [database overview](database/00-overview.md). It links to every table, rule and privacy policy.

### Tested reference code
| Document | Contains |
|---|---|
| [Money engine](reference/money-engine.md) | Reference code for every formula |
| [Data masking](reference/data-masking.md) | Script that removes personal details from a test copy |
| [Design test suite](reference/design-test-suite.md) | The tests that were run against this design |

## 5. Words used in these documents

| Word | Meaning |
|---|---|
| **Book** | A personal space or a partnership |
| **Entry** | One money event, shown as one timeline card |
| **Line** | One side of an entry |
| **Command** | A requested money action, from draft to posted |
| **Effects** | The exact lines a command will post |
| **Party** | A person or group named in a book who isn't acting as a member |
| **Projection** | The limited view a borrower or co-investor receives |
| **RLS** | Row-level security: Postgres decides which rows each person can touch |
| **Minor unit** | The smallest unit of a currency (paise). All money is stored this way |
| **Watermark** | A ledger position, used to compare totals before and after an update |
| **Operator** | The person running the website |

## 6. Rules for changing this plan

- A product change goes into the Product Plan first, then here.
- A technical change gets a row in [Decisions](01-decisions.md).
- A database change is a **new** migration. An applied migration is never edited.
- A change to a money formula gets a new algorithm version and new test vectors.
