# What Changed in Version 4 (Final Plan)

**Date:** 22 November 2026
**Full plan:** `PLANNING.md`, now Version 4, the final planning version. This page lists only what changed since Version 3.

---

## 1. New golden rule: zero running cost (Golden Rule 12)
The website uses **only free services**. This changed three things:
- **Phone/SMS sign-in is removed.** People sign in with email and password, or Google.
- **The AI assistant runs on a free AI service** with a **daily message limit per user**. When the limit runs out, the assistant says so and points to the normal forms, which always work.
- **Digital loan agreements** are accepted with a code sent to the borrower's **email**, not their phone.

## 2. First-time details (Section 3.1a)
After signing in for the first time, a new user fills in:
- **Full name** (required)
- **Username**, unique, e.g. `@partner_a` (required)
- **Email**, verified by a link (required)
- **Phone number** (required). It is not verified, and **no "verified" or "not verified" label is ever shown**.

## 3. Profile (Section 3.1b)
Opened by tapping the profile photo or the **Me** tab. It has five parts:
1. **About me:** upload a photo (shrunk automatically) or pick an initials avatar; name, username, email, phone, city, bio.
2. **Privacy:** each detail is set separately to **Everyone**, **My connections** or **Only me**. Name, username and photo are always visible so invitations work.
3. **Payment details:** UPI IDs and QR codes.
4. **Security:** change password, linked sign-in methods, signed-in devices, sign out everywhere, delete account.
5. **Preferences:** light/dark mode, number format, notifications.

**Trust info** is optional and **off by default**. It can show "Email verified", "Member since", and "Loans repaid on time: X of Y".
Someone else's profile never shows anything about their money, loans or partnerships.

## 4. Finding people to invite (Section 3.1c)
By username, by exact phone or email, by name (only people whose profiles are public), or by an invite link or QR code.

## 5. Design (Sections 4 and 21)
- **Name:** War Machine.
- **Style:** bold cash-note. Strong money-green, subtle banknote-style patterns, note-shaped cards for big totals, simple money icons.
- **Light/dark:** follows the phone's setting; can be changed in Preferences.
- **Navigation:** a bottom tab bar on phones with **Home · Partnerships · Add (+) · Loans · Me**, plus the profile photo and notification bell at the top. On large screens these become a side menu.
- **Front page:** a short intro page with Sign up and Sign in buttons.
- **Also added:**
  - Money in and money out always shown with a + or − sign, not colour alone.
  - Helpful empty screens, each with one clear "add" button.
  - Large tap targets and good contrast.

## 6. Housekeeping
- Build Phase 1 now includes the intro page, profiles, finding people, navigation and the design system.
- Section 25 (Confirmed Decisions) gained items 20 to 25.
- The plan is marked as the **final planning version**.
