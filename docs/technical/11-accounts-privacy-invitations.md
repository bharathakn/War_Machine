# 11 — Accounts, Privacy and Invitations

Implements Product Plan §5, §6, §7 and §25.

## 1. Sign-up and sign-in

```mermaid
flowchart TB
    A["Sign up"] --> B{"Method"}
    B -->|Email and password| C["Verification link by email"]
    C --> D["Verified session"]
    B -->|Google| E["Google confirms the email"]
    E --> D
    D --> F{"Profile exists?"}
    F -->|No| G["About you: name, username, phone, currency, 18+, privacy, terms"]
    G --> H["Profile and empty personal space"]
    F -->|Yes| I["My Home"]
    H --> I
```

| Rule | Detail |
|---|---|
| Password | 10–128 characters, stored as a scrypt hash by Better Auth |
| Verification | Required before the first session and checked again by the database at profile creation |
| Session | 30 days, refreshed daily, database-backed, no cookie cache so revocation is immediate |
| Fresh session | 15 minutes, for changing password or email, deleting, and unlinking a method |
| Forgot password | Emailed link. All sessions end after a reset |
| Enumeration | Sign-up and reset answer the same whether or not the email exists |
| Google scopes | `openid email profile` only |
| Tokens | OAuth tokens encrypted. Reset identifiers stored hashed |
| Phone | Required, saved as E.164 with India as the default country. Never verified, never labelled, never used to sign in |

### Linking without account takeover
- Google links automatically only when **both** Google and the local account have verified the email.
- `trustedProviders` stays empty. `requireLocalEmailVerified` stays on.
- If someone pre-registered another person's email without verifying it, Google sign-in is refused with "Use Forgot password to prove this email". Unverified sign-ups with no profile are deleted after 24 hours.
- A Google-only user adds a password through "Forgot password".

### Required Better Auth settings
```ts
betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: authPool,                           // role wm_auth, search_path = auth
  trustedOrigins: [env.APP_URL],
  emailAndPassword: { enabled: true, requireEmailVerification: true,
    minPasswordLength: 10, revokeSessionsOnPasswordReset: true, sendResetPassword },
  emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true,
    sendVerificationEmail, afterEmailVerification: syncVerifiedEmail },
  socialProviders: { google: { clientId, clientSecret } },
  user:    { modelName: 'users', changeEmail: { enabled: true, sendChangeEmailConfirmation } },
  session: { modelName: 'sessions', expiresIn: 2592000, updateAge: 86400,
             freshAge: 900, cookieCache: { enabled: false } },
  account: { modelName: 'accounts', encryptOAuthTokens: true,
             accountLinking: { enabled: true, trustedProviders: [] } },
  verification: { modelName: 'verifications', storeIdentifier: 'hashed' },
  rateLimit: { enabled: true, storage: 'database', modelName: 'rate_limits' },
  advanced: { database: { generateId: 'uuid' },
              ipAddress: { ipAddressHeaders: ['x-real-ip'] } },   // REQUIRED, see below
  databaseHooks: { session: { create: { after: s => syncVerifiedEmail(s.userId) } } },
});
```
**`ipAddressHeaders` is not optional.** Without it every visitor shares one rate-limit bucket and one attacker can lock everybody out of signing in. This was reproduced during planning. Vercel overwrites `x-real-ip`, so a client can't forge it.

Also run `syncVerifiedEmail` whenever a session is created, so a changed email always reaches the profile.

## 2. Profile

| Field | Who sees it | Default |
|---|---|---|
| Name, username, photo | Everyone signed in | Always |
| Email, phone | The field's setting | My connections |
| City, bio | The field's setting | Everyone |
| Trust panel | Everyone signed in, if switched on | Off |
| Public profile | Allows name search | Off |
| Payment methods | Owner, and borrowers of loans where one was chosen | Not applicable |
| Anything about money | Nobody, through a profile | Not applicable |

**My connections** means either:
- we are active members or viewers of the same book, or
- one of us is a member and the other is a linked party of that book.

Two borrowers of the same lender are not connections.

Usernames are 3–30 characters of `a-z 0-9 _`. Reserved: `admin`, `support`, `war_machine`, `operator`, `system`, `api`, `me`, and anything starting `deleted_`. A changed username becomes free immediately, so invitations always store user ids.

## 3. Finding people

| By | Needs | Not found when |
|---|---|---|
| Username | Exact | Account deleted |
| Email | Exact | Their email setting is "Only me" |
| Phone | Exact E.164 | Their phone setting is "Only me" |
| Name | 3+ characters, prefix | "Public profile" is off |

- Results show only name, username and photo, at most 10.
- Limits: 20 searches an hour, 5 of them by phone or email.
- Several accounts may have the same phone, because it isn't verified. The inviter always sees and confirms the username.
- For money relationships the screen recommends sharing a link or QR code directly.

## 4. Who can see what

| Data | Admin | Member | Viewer | Borrower | Co-investor, other side | Other user |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Book, members, sections, entries, totals | ✓ | ✓ | ✓ | — | — | — |
| Commands, approvals, issues, audit | ✓ | ✓ | ✓ | — | — | — |
| All loans and deals of the book | ✓ | ✓ | ✓ | — | — | — |
| Own borrowed loan, chosen fields | | | | ✓ | — | — |
| Own funded loan or deal, chosen fields | | | | — | ✓ | — |
| Whole physical account across books | Only the person who registered it | | | — | — | — |
| Another member's personal book | — | — | — | — | — | — |
| Profile | By each field's setting | | | | | |

| Action | Admin | Member | Viewer |
|---|:-:|:-:|:-:|
| Create drafts, record, acknowledge, dispute | ✓ | ✓ | — |
| Sections, headings, purposes, categories | ✓ | ✓ | — |
| Approve | ✓ | ✓ | — |
| Invite borrower, co-investor, deal side | ✓ | ✓ | — |
| Invite member or viewer, change roles, settings | ✓ | — | — |
| Accept another member's correction | ✓ | If author | — |
| Approve after no response | ✓ | — | — |
| Use the AI assistant | ✓ | ✓ | — |

## 5. Invitations

| Kind | Who invites | Accepting creates |
|---|---|---|
| Member, viewer | Admin, partnerships only | A membership |
| Borrower | Admin or member | Party linked, loans visible |
| Co-investor | Admin or member | Party linked, funded loans visible |
| Deal side | Admin or member | Party linked, deal visible |

| Delivery | Second confirmation |
|---|---|
| Chosen user | No |
| Email, with a matching verified account email | No |
| Link or QR | **Yes**, by the inviter or an admin |

- Tokens are 32 random bytes. Only a SHA-256 hash is stored.
- Links look like `/invite#<token>`. The part after `#` never reaches server logs. The page posts it over HTTPS.
- Single use, 7 days.
- Before accepting, people see only the inviter, the role, and for partnerships the name.
- A wrong link can be undone with "Unlink" and a reason. It ends access immediately.

## 6. Real accounts shared by books

- A **real account** is registered by one person and visible only to them.
- A **section** is one book's portion of it and is visible to that book.
- Only the registrant can connect a section to their real account.
- The registrant sees "₹40,000: P1 ₹25,000, personal ₹15,000". P1 sees "₹25,000".
- Only the last 2–4 characters of an account number may be stored.

## 7. Privacy wording

| Place | Wording |
|---|---|
| Sign-up | "Other users can't see your partnerships or loans. The operator of War Machine can access stored data to run and fix the service." |
| Invitation | "You will share this partnership's records with its members." or "You will see only this loan." |
| Phone field | "Used as a contact detail. Choose who can see it in Privacy." |
| AI first use | "Your message is sent to Groq in the United States to understand it. Known names are replaced first. You can always use forms." |
| Delete account | "Shared records stay for the other people, with your name. Encrypted backups expire within 12 weeks." |

Never write "only you can see your data", "end-to-end encrypted" or "we cannot see your data". None is true.

The privacy policy must name: operator access, Vercel, Neon (Singapore), Google, Groq (United States), GitHub encrypted backups, push providers, retention, deletion and a contact.
