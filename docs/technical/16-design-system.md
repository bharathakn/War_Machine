# 16 — Design System

Implements Product Plan §9: bold cash-note, mobile first, light and dark.

## 1. Principles

1. **The number is the hero.** Pattern never sits behind small text.
2. **Money feels like paper.** Big totals are note cards. Everything else is calm.
3. **Never colour alone.** Every status has a word and every movement a + or −.
4. **One thumb.** Main actions sit in the bottom half of the screen.
5. **Original artwork only.** Never copy a real banknote's design, portrait, emblem, serial style or security features. Reproducing currency is regulated.

## 2. Colour tokens

All 64 text, status, border and focus pairs were calculated during planning and pass WCAG 2.2 AA.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#EEF4E8` | `#07130D` | Page |
| `surface` | `#FBFDF7` | `#10231A` | Cards |
| `surface2` | `#E1EBD8` | `#173125` | Inset areas |
| `ink` | `#102A1C` | `#E9F3E6` | Main text |
| `muted` | `#465D4E` | `#A9BEAE` | Secondary text |
| `line` | `#7C917F` | `#627A6A` | Borders of controls |
| `brand` | `#14623D` | `#74D39C` | Buttons, links |
| `on-brand` | `#FFFFFF` | `#062313` | Text on brand |
| `note` | `#14623D` | `#164D33` | Note card |
| `on-note` | `#F6FBEF` | `#F1F9EC` | Text on a note |
| `note-muted` | `#CFE6C9` | `#BCD9BF` | Small label on a note |
| `accent` | `#7A5A00` | `#E6C15A` | Gold highlights |
| `money-in` | `#12633B` | `#79D9A0` | + amounts |
| `money-out` | `#A3321F` | `#FF9B87` | − amounts |
| `warn` | `#714F00` | `#F2CF6B` | Warning text |
| `warn-bg` | `#F8E9B8` | `#3A2E0C` | Warning fill |
| `danger` | `#8F2716` | `#FFAA98` | Danger text |
| `danger-bg` | `#F8D9D2` | `#43190F` | Danger fill |
| `info` | `#1D4E7A` | `#9CC8F0` | Information text |
| `info-bg` | `#D8E7F4` | `#132C42` | Information fill |
| `ok-bg` | `#D3EBD2` | `#15402A` | Success fill |
| `focus` | `#0B4F9C` | `#8CC4FF` | Focus ring |

Components use token names only. A redesign edits `src/ui/tokens.css`.

## 3. Theme

```css
:root { /* light tokens */ color-scheme: light; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* dark tokens */ color-scheme: dark; }
}
:root[data-theme="dark"] { /* dark tokens */ color-scheme: dark; }
```
`data-theme` is absent for "follow phone". A saved choice is mirrored to a non-sensitive cookie so the first paint is correct.

## 4. Type

| Style | Font | Size / line | Weight |
|---|---|---|---|
| Hero amount | Noto Sans | 32–40 / 1.1 | 700, tabular numerals |
| Screen title | Roboto Slab | 22 / 28 | 700 |
| Card title | Roboto Slab | 17 / 24 | 600 |
| Amount in a row | Noto Sans | 16 / 22 | 600, tabular numerals |
| Body and inputs | Noto Sans | **16** / 24 | 400 |
| Label | Noto Sans | 14 / 20 | 500 |
| Smallest allowed | Noto Sans | 12 / 16 | 500, upper case |

Inputs at 16 px stop iPhones zooming. Both fonts are served from our site.

## 5. Space and shape

- Spacing: 4, 8, 12, 16, 24, 32, 48.
- Screen gutter 16.
- Corners: controls 8, cards 12, note card 6 with a double inner border.
- Shadow only for sheets and dialogs.
- Tap targets at least 44 × 44, with 8 between them.

## 6. Pattern

- Original SVG guilloché (interlaced curves) under 4 KB.
- Opacity at most 0.10, only in page headers, note cards and the intro.
- A solid area sits behind any label under 18 px.
- Hidden under `prefers-contrast: more` and in print.

## 7. Layout

| Width | Layout |
|---|---|
| Under 640 px | One column, bottom tab bar |
| 640–1023 | One wide column, bottom tab bar, two-column cards |
| 1024 and over | Side menu 240 px, content up to 1120 px |

```text
┌──────────────────────────────┐
│ ◆ WAR MACHINE      🔔  (A)   │  56 px top bar
├──────────────────────────────┤
│ ╔══════════════════════════╗ │
│ ║ TOTAL VALUE              ║ │  note card
│ ║ ₹1,67,100                ║ │
│ ║ Checked 5 Jun            ║ │
│ ╚══════════════════════════╝ │
│ Free cash          ₹1,14,900 │
│ IPO reserve ███████  15,000  │
│                              │
├──────────────────────────────┤
│ Home  Partners  (+) Loans Me │  64 px + safe area
└──────────────────────────────┘
```

Icons shown above as symbols are Lucide icons in the product, not emoji. The tab label is "Partnerships", shortened only if it doesn't fit.

## 8. Components

| Component | Rules |
|---|---|
| `NoteCard` | One per screen. Label, hero amount, one trust line |
| `Amount` | The only way money is displayed. Handles grouping, sign, colour and a screen-reader label |
| `AmountInput` | Text input with decimal keypad. Never `type=number`. Shows words below |
| `StatusChip` | Icon and word. Fixed set below |
| `MoneyRow` | Icon, sentence, meta, amount. Whole row taps |
| `PurposeBar` | Amount, target, shortfall in words. A bar, never a pie |
| `HoldingRow` | Value, "as of", profit, check state |
| `PersonRow` | Photo or initials, name, @username |
| `PreviewSheet` | Title, both sides, after balances, warnings, Confirm |
| `ApprovalPanel` | Each person's state, override date, fingerprint-bound buttons |
| `LoanTabs` | Scrollable tabs with borrower or lender and remaining |
| `ScheduleList` | Due, principal, interest, covered or overdue |
| `SettlementCard` | "Partner A pays Group X ₹64,000" with breakdown |
| `MethodCard` | Split method, plain explanation, result |
| `EmptyState` | Small original illustration, sentence, one button |
| `Avatar` | WebP photo, or initials on a colour derived from the id |
| `TabBar`, `SideNav`, `TopBar` | Same five destinations everywhere |
| `QuickActionSheet` | Add money, move, loan, payment, charge, value, assistant |

## 9. Status chips

| Chip | Colours | Icon |
|---|---|---|
| Verified | money-in on ok-bg | check |
| Checked | money-in on ok-bg | shield-check |
| Estimated | warn on warn-bg | circle-help |
| Not yet acknowledged | info on info-bg | eye |
| Draft | info on info-bg | pencil |
| Waiting for approval | info on info-bg | clock |
| Imported — unverified | warn on warn-bg | file-input |
| Missing | warn on warn-bg | circle-dashed |
| Disputed | danger on danger-bg | message-circle-warning |
| Overdue | danger on danger-bg | alarm-clock |
| Mismatch | danger on danger-bg | triangle-alert |
| Linked / Not linked | ink on surface2 | link / unlink |
| Archived, Reversed | muted on surface2 | archive, undo |

## 10. Numbers and dates

| Case | Display |
|---|---|
| Indian | ₹1,20,000 |
| Paise exist | ₹2,012.50 |
| Short, hero or chip only | ₹5.2 lakh, ₹1.3 crore, with the exact value one tap away |
| International preference | ₹120,000 |
| Signed | +₹500, −₹300 (real minus sign) |
| Unknown | "Not entered", never ₹0 |
| Date | 3 Nov, or 3 Nov 2025 for another year |
| Value date | "as of 12 Nov" |

Formatting uses `Intl.NumberFormat` from the exact string. A value is never converted to a float first.

## 11. Words

| Use | Never |
|---|---|
| Money added | Credit to capital |
| Moved | Journal transfer |
| Owed to us | Receivable |
| We owe | Liability |
| Money put in | Cost basis |
| Profit still inside | Unrealised P&L (allowed only as a secondary label) |
| Check against statement | Reconcile |
| Fix | Post a reversal |

## 12. Accessibility

- WCAG 2.2 AA, tested with axe and a screen reader.
- A visible 2 px focus ring.
- Sheets trap and return focus.
- Amounts read as "minus three hundred rupees".
- Works at 320 px and at 200% text size.
- Motion under 200 ms and off under `prefers-reduced-motion`.
- Errors are linked to their fields and announced.

## 13. Installable app

- Manifest: name "War Machine", `display: standalone`, theme colour per mode, maskable icons 192 and 512, Apple touch icon.
- The service worker handles push, notification taps and the offline page. It never caches API responses or signed-in pages.
- Show installation help after the first successful entry. On iPhone explain that notifications need "Add to Home Screen".
- Ask for notification permission only after a tap on "Turn on alerts".
