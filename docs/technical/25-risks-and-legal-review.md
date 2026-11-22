# 25 — Risks and Legal Review

The legal section is **not legal advice**. It lists what research turned up so a qualified lawyer or CA can check it.

## 1. Highest risks

| # | Risk | Chance | Harm | Response |
|---|---|---|---|---|
| R1 | Free database compute runs out with public traffic, so the site is down until the month resets | High if public | High | Frozen size, no polling, 70% alert, capped beta, fallback plan |
| R2 | A bug records wrong money | Medium | High | Pure engine, database rules, differential tests, reversible history |
| R3 | One person reads another's records | Low | Very high | Two walls, projection functions, cross-user test on every endpoint |
| R4 | A provider changes or ends its free plan | Medium | High | Standard Postgres, S3 and Node. Adapters, daily off-provider backup |
| R5 | Backup private key lost | Low | Very high | Two offline copies, quarterly drill |
| R6 | Gmail throttles or suspends automated sending | Medium | Medium | Budget, priorities, in-site fallback, adapter |
| R7 | Regulatory duty triggered by a public lending tool | Medium | High | §3. Review before public launch |
| R8 | An operator or stolen owner credential reads data | Low | Very high | Two-step verification, logged tools, honest disclosure |
| R9 | Invitation goes to the wrong person, because phones are unverified | Medium | High | Username confirmation, confirmed links, unlink |
| R10 | Scope: this is a large product for a small team | High | Medium | Phases, forms before AI, personal use before public |
| R11 | Vercel Hobby's non-commercial rule | Low now | Medium | No ads, fees or payments on Hobby |
| R12 | AI invents or leaks | Low | Medium | Evidence rule, replacement, consent, confirmation |

## 2. Product risks to watch when you start using it

- Units are the fairest method and the hardest to explain. Compare all methods on your first real split before choosing.
- Investment profit is only as fresh as the last value entered.
- A phone search can show a name to someone who already knows that number.
- The admin override lets an admin finish a decision when someone is silent for 7 days. This is by your rule, so the other member must have working notifications.
- A contribution counts before acknowledgement, so members should act on those alerts.

## 3. Legal points for professional review

### Personal data: Digital Personal Data Protection Act and Rules
- The Rules were notified in November 2025. Most duties (notice, consent, safeguards, rights, breach reporting, children's data) apply from **13 May 2027**. Some sources say 14 May. No notified change shortening this was found.
- Needed before public launch: privacy notice, consent records, a way to exercise rights, a grievance contact, a breach procedure and a processor list.
- Data is stored in Singapore and AI text is processed in the United States. Confirm neither is restricted at launch.
- Users are 18 or over, which avoids parental-consent duties.
- Sources: [timeline](https://www.amsshardul.com/insight/enforcement-of-the-dpdp-act-and-notification-of-the-dpdp-rules/) · [proposed change](https://dpdprules.org/blog/dpdp-18-months-to-12-months-proposal)

### A public app for loans: RBI peer-to-peer lending rules
- RBI defines a P2P lending platform as an intermediary providing loan facilitation, and requires registration with ₹2 crore net owned funds.
- War Machine must stay a **record-keeper**: no matching lenders with borrowers, no listings, no credit scores, no handling money, no collection, no lending fee.
- Trust info is the feature closest to that line. Keep it self-recorded and opt-in, and have it reviewed.
- Source: [RBI directions](https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12934)

### Lending at interest: state law
- Karnataka's Money-Lenders Act requires a licence to carry on the **business** of money-lending. 2025 laws added rules on exorbitant interest and coercive recovery.
- "Hundreds of loans at interest" may count as a business. **This concerns the original partners personally, not just the software. Get advice.**
- Sources: [Act of 1962](https://prsindia.org/files/bills_acts/acts_states/karnataka/1962/Act%20No.%2012%20of%201962%20Karnataka.pdf) · [Act 15 of 2025](https://prsindia.org/files/bills_acts/acts_states/karnataka/2025/Act15of2025KA.pdf)

### IPO partnerships: SEBI and NPCI
- Applications paid through a **third party's** bank account or UPI ID are not valid for allotment. One application per PAN.
- Money sent to each account holder, who applies from their own bank, is a different case from applying out of one person's bank. Operating other people's Demat accounts also has broker and tax implications. **Get advice on the present method.**
- Sources: [SEBI FAQ](https://www.bseindia.com/downloads1/SEBI_FAQ_pertaining_to_use_of_UPI_in_ASBA.pdf) · [NPCI FAQ](https://npci.org.in/what-we-do/ipo/faqs)

### Pooling money
- The Banning of Unregulated Deposit Schemes Act exempts loans from relatives. Friends are less clear. A pool accepting money from many people could also raise collective-investment questions.
- War Machine must never advertise partnerships to strangers or promise returns.
- Source: [Act 21 of 2019](https://www.indiacode.nic.in/handle/123456789/11641)

### Agreements
- An emailed code records acknowledgement. It is not an Aadhaar eSign or a stamped document. The text must not promise enforceability.

### Tax
- Interest, capital gains, IPO profit, foreign investments (and the LRS reporting around them) and income between family accounts have tax effects. War Machine gives no tax advice. Exports are designed to be handed to a CA.

### Banknote artwork
- Use original patterns only. Reproducing Indian currency is regulated.

## 4. Must be done before strangers can sign up

- [ ] Lawyer's review of §3
- [ ] Privacy policy and terms published, versions recorded at consent
- [ ] Grievance contact published
- [ ] No feature introduces people for lending or pooling
- [ ] Security checklist in [12](12-security.md#13-before-public-launch)
- [ ] Beta size that fits the free limits in [03](03-free-services-and-limits.md)

## 5. Not verified in planning

| Item | When it gets verified |
|---|---|
| Roles and storage on real Neon. Pooling was tested on local PgBouncer | First setup |
| Vercel with AI co-authored commits | First preview |
| Google sign-in branding without a domain | First setup |
| Groq free limits and Zero Data Retention on your account | First setup |
| Gmail deliverability | First setup |
| Push on real Android and iPhone | Build |
| Performance from India to Singapore | First deploy |
| Build speed on this fuse-mounted drive | First build |
