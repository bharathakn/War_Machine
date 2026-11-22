# Reference — Money Engine

Reference code for every formula in [06](../06-money-ledger.md), [07](../07-loans.md), [08](../08-joint-deals.md) and [09](../09-profit-and-units.md).

- It has no dependencies, no input or output, and uses exact integers only.
- 22 property and vector tests pass against it, and its totals matched SQL on 2,640 random operations.
- When building, port it to TypeScript in `src/domain/` split into `money`, `dates`, `loans`, `deals` and `profit`. If a change makes any reference test fail, it is a formula change and needs a new algorithm version.

What it deliberately does not do: validate user input, decide permissions or produce wording.

```js
// file: engine.mjs
// Reference implementation of the formulas in the technical plan. All money is BigInt minor units.
export const SCALE = 10n ** 12n, MILLION = 1000000n;
const abs = x => (x < 0n ? -x : x), max0 = x => (x > 0n ? x : 0n);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const sum = a => a.reduce((x, y) => x + y, 0n);

/** Round half away from zero. d > 0. */
export function roundDiv(n, d) {
  if (d <= 0n) throw new Error('BAD_DIVISOR');
  const q = (abs(n) * 2n + d) / (2n * d);
  return n < 0n ? -q : q;
}

/** Largest remainder. Ties go to the earlier position. Always adds up exactly. */
export function allocate(total, weights) {
  if (weights.some(w => w < 0n)) throw new Error('NEGATIVE_WEIGHT');
  const W = sum(weights);
  if (W === 0n) { if (total === 0n) return weights.map(() => 0n); throw new Error('NO_WEIGHTS'); }
  const T = abs(total);
  const r = weights.map((w, i) => ({ i, q: (T * w) / W, rem: (T * w) % W }));
  let left = T - sum(r.map(x => x.q));
  for (const x of [...r].sort((a, b) => cmp(b.rem, a.rem) || a.i - b.i)) { if (left === 0n) break; x.q++; left--; }
  return r.map(x => (total < 0n ? -x.q : x.q));
}

// ---------- dates (plain YYYY-MM-DD, no time zones)
const MS = 86400000;
export const dayNo = s => Math.round(Date.parse(s + 'T00:00:00Z') / MS);
export const dayStr = n => new Date(n * MS).toISOString().slice(0, 10);
export function addMonths(anchor, n) {
  const [y, m, d] = anchor.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}

// ---------- loans
const monthlyRate = t => t.basis === 'percent_month' ? [BigInt(t.ratePpm), MILLION]
  : t.basis === 'percent_year' ? [BigInt(t.ratePpm), 12n * MILLION] : [0n, 1n];

export function emiAmount(principal, [r, d], n) {
  if (r === 0n) return roundDiv(principal, BigInt(n));
  const grown = (d + r) ** BigInt(n);
  return roundDiv(principal * r * grown, d * (grown - d ** BigInt(n)));
}

/** Interest expected from `effectiveOn` up to `to`, using the principal owed at the start of each month. */
export function accrue(t, payments, to) {
  const out = [];
  const [r, d] = monthlyRate(t);
  for (let k = 1; ; k++) {
    const start = addMonths(t.effectiveOn, k - 1);
    if (start >= to) break;
    const full = addMonths(t.effectiveOn, k), end = full < to ? full : to;
    const owed = max0(t.principal - sum(payments.filter(p => p.on <= start).map(p => p.principal)));
    const days = BigInt(dayNo(end) - dayNo(start)), span = BigInt(dayNo(full) - dayNo(start));
    let interest = 0n;
    if (owed > 0n) {
      if (t.basis === 'fixed_month') interest = roundDiv(t.fixed * days, span);
      else if (t.basis !== 'fixed_total') interest = roundDiv(owed * r * days, d * span);
    }
    out.push({ on: end, interest });
  }
  return out;
}

export function schedule(t, payments = [], asOf = t.effectiveOn) {
  const item = (on, principal, interest) => ({ on, principal, interest });
  if (t.principalOnly) return t.dueOn ? [item(t.dueOn, t.principal, 0n)] : [];
  const n = t.termMonths;

  if (t.style === 'emi') {
    const N = BigInt(n), rows = [];
    if (t.method === 'flat') {
      const [r, d] = monthlyRate(t);
      const total = t.basis === 'fixed_total' ? t.fixed : t.basis === 'fixed_month' ? t.fixed * N : roundDiv(t.principal * r * N, d);
      let pLeft = t.principal, iLeft = total;
      for (let k = 1; k <= n; k++) {
        const p = k === n ? pLeft : t.principal / N, i = k === n ? iLeft : total / N;
        rows.push(item(addMonths(t.effectiveOn, k), p, i)); pLeft -= p; iLeft -= i;
      }
    } else {
      const rate = monthlyRate(t), emi = emiAmount(t.principal, rate, n);
      let left = t.principal;
      for (let k = 1; k <= n; k++) {
        const i = roundDiv(left * rate[0], rate[1]);
        const want = k === n ? left : max0(emi - i), p = want < left ? want : left;
        rows.push(item(addMonths(t.effectiveOn, k), p, i)); left -= p;
      }
    }
    return rows;
  }

  const end = t.dueOn ?? (n ? addMonths(t.effectiveOn, n) : null);
  if (t.style === 'monthly_interest') {
    const horizon = end ?? addMonths(asOf > t.effectiveOn ? asOf : t.effectiveOn, 1);
    let periods = accrue(t, payments, horizon);
    if (!end) periods = periods.filter((x, i) => x.on === addMonths(t.effectiveOn, i + 1));
    const rows = periods.map(x => item(x.on, 0n, x.interest));
    if (end) {
      if (!rows.length) rows.push(item(end, 0n, 0n));
      rows.at(-1).principal = t.principal;
      if (t.basis === 'fixed_total') rows.at(-1).interest += t.fixed;
    }
    return rows;
  }
  if (!end) return [];
  if (t.style === 'free_form') return [item(end, t.principal, 0n)];
  const interest = t.basis === 'fixed_total' ? t.fixed : sum(accrue(t, payments, end).map(x => x.interest));
  return [item(end, t.principal, interest)];
}

export function dueState(t, payments, waivers, asOf) {
  if (t.status === 'closed' || t.status === 'defaulted') return { overdue: false, next: null };
  let p = sum(payments.map(x => x.principal)), i = sum(payments.map(x => x.interest));
  const waived = (on, c) => waivers.some(w => w.on === on && w.component === c);
  let next = null, overdue = !!t.dueOn && t.dueOn < asOf;
  for (const row of schedule(t, payments, asOf)) {
    const pNeed = waived(row.on, 'principal_schedule') ? 0n : row.principal;
    const iNeed = waived(row.on, 'interest') ? 0n : row.interest;
    const ok = p >= pNeed && i >= iNeed;
    p = max0(p - pNeed); i = max0(i - iNeed);
    if (!ok) { next ??= row.on; if (row.on < asOf) overdue = true; }
  }
  return { overdue, next };
}

/** One payment shared among funders: principal by what each still has at risk, interest by the agreed share. */
export function sharePayment(funders, principal, interest) {
  if (principal > sum(funders.map(f => f.atRisk))) throw new Error('MORE_THAN_OWED');
  const p = allocate(principal, funders.map(f => f.atRisk)), i = allocate(interest, funders.map(f => BigInt(f.sharePpm)));
  return funders.map((f, k) => ({ id: f.id, principal: p[k], interest: i[k] }));
}

// ---------- joint deals
export function dealOutcome(sides) {
  const total = sum(sides.map(s => s.collected));
  const shares = allocate(total, sides.map(s => BigInt(s.sharePpm)));
  return sides.map((s, i) => ({ ...s, share: shares[i], balance: shares[i] - s.collected }));
}
export function whoPaysWhom(rows) {
  const pay = rows.filter(r => r.balance < 0n).map(r => ({ id: r.id, v: -r.balance }));
  const get = rows.filter(r => r.balance > 0n).map(r => ({ id: r.id, v: r.balance }));
  const out = [];
  for (let a = 0, b = 0; a < pay.length && b < get.length;) {
    const v = pay[a].v < get[b].v ? pay[a].v : get[b].v;
    out.push({ from: pay[a].id, to: get[b].id, amount: v });
    pay[a].v -= v; get[b].v -= v;
    if (!pay[a].v) a++;
    if (!get[b].v) b++;
  }
  return out;
}

// ---------- profit
export function splitAmount({ realised, earlier = 0n, includeEarlier = true, unrealised, carried, basis }) {
  const part = realised + (includeEarlier ? earlier : 0n);
  let after = unrealised;
  if (basis === 'realised') {
    const lo = unrealised < 0n ? unrealised : 0n, hi = max0(unrealised);
    after = carried < lo ? lo : carried > hi ? hi : carried;
  }
  return { realisedPart: part, carriedAfter: after, amount: part + after - carried };
}

export function shareByUnits(amount, gains, units) {
  if (amount === sum(gains)) return [...gains];
  if (amount === 0n) return gains.map(() => 0n);
  const side = gains.map(g => (amount > 0n ? max0(g) : max0(-g)));
  return allocate(amount, sum(side) > 0n ? side : units);
}

export function timeWeights(members, flows, from, to) {
  const a = dayNo(from), b = dayNo(to);
  return members.map(m => {
    const f = flows.filter(x => x.member === m).map(x => ({ d: Math.max(dayNo(x.on), a), v: x.amount })).sort((x, y) => x.d - y.d);
    let cur = 0n, at = a, w = 0n;
    for (const x of f) {
      if (x.d > b) break;
      w += max0(cur) * BigInt(x.d - at); at = x.d; cur += x.v;
    }
    return w + max0(cur) * BigInt(b + 1 - at);
  });
}

/**
 * Replays the book in (date, seq) order and returns units, gains and pool value at `to`.
 * members: every member who ever had a capital line, including former members.
 * entries: {id, seq, on, reverses, lines:[{account, amount, member, section, valueDelta}]}
 * values:  {id, section, on, position, value, supersedes}
 */
export function replayUnits({ members, classes, entries, values, to, checkpoint = null }) {
  const paired = new Set();
  const byId = new Map(entries.map(e => [e.id, e]));
  for (const e of entries) {
    const o = e.reverses && byId.get(e.reverses);
    if (o && (!checkpoint || (o.on > checkpoint.to && e.on > checkpoint.to))) { paired.add(o.id); paired.add(e.id); }
  }
  const replaced = new Set(values.map(v => v.supersedes).filter(Boolean));
  const late = e => checkpoint && e.on <= checkpoint.to && e.seq > checkpoint.seq;
  const ev = [
    ...entries.filter(e => e.on <= to && !paired.has(e.id)).map(e => ({ e, on: late(e) ? checkpoint.to : e.on, pos: e.seq, late: late(e) })),
    ...values.filter(v => v.on <= to && v.value !== null && !replaced.has(v.id)).map(v => ({ v, on: v.on, pos: v.position })),
  ].sort((a, b) => cmp(a.on, b.on) || cmp(a.pos, b.pos));

  const units = new Map(members.map(m => [m, checkpoint?.units.get(m) ?? 0n]));
  const capital = new Map(members.map(m => [m, 0n]));
  const sec = new Map();
  let net = 0n;
  const get = s => sec.get(s) ?? (sec.set(s, { cost: 0n, est: null, on: '', pos: -1 }), sec.get(s));
  const pool = () => net + sum([...sec.values()].map(s => (s.est === null ? 0n : max0(s.est) - s.cost)));

  for (const x of ev) {
    if (x.v) { Object.assign(get(x.v.section), { est: x.v.value, on: x.v.on, pos: x.v.position }); continue; }
    const inWindow = !checkpoint || x.on > checkpoint.to || x.late;
    const flows = x.e.lines.filter(l => ['capital_contribution', 'capital_withdrawal', 'capital_payout'].includes(l.account));
    if (inWindow && flows.length) {
      const U = sum([...units.values()]), N = pool();
      if (U > 0n && N <= 0n) throw new Error('UNITS_UNAVAILABLE');
      for (const l of flows) {
        const du = U === 0n ? -l.amount * SCALE : roundDiv(-l.amount * U, N);
        let next = units.get(l.member) + du;
        if (next < 0n && -next <= SCALE) next = 0n;                    // less than one paisa of rounding
        if (next < 0n) throw new Error('UNITS_UNAVAILABLE');
        units.set(l.member, next);
      }
    }
    for (const l of x.e.lines) {
      const c = classes.get(l.account);
      if (c === 'asset' || c === 'liability') net += l.amount;
      if (l.account === 'asset_cost') {
        const s = get(l.section), o = x.e.reverses && byId.get(x.e.reverses);
        const on = x.e.on, pos = o ? o.seq : x.e.seq;
        s.cost += l.amount;
        // Only movements that happened after the latest value change the estimate.
        if (s.est !== null && (on > s.on || (on === s.on && pos > s.pos))) s.est += l.valueDelta;
      }
      if (l.account.startsWith('capital')) capital.set(l.member, capital.get(l.member) - l.amount);
    }
  }
  const N = pool(), u = members.map(m => units.get(m));
  if (N < 0n || (sum(u) === 0n && N !== 0n)) throw new Error('UNITS_UNAVAILABLE');
  const equity = sum(u) === 0n ? u.map(() => 0n) : allocate(N, u);
  return { pool: N, units: u, equity, capital: members.map(m => capital.get(m)), gains: equity.map((e, i) => e - capital.get(members[i])) };
}

/** Units after a split: one unit = one minor unit of that member's economic stake. */
export function checkpointAfter({ method, shares, capital, equity, pool, weights }) {
  const capAfter = capital.map((c, i) => c + shares[i]);
  let stake = equity;
  if (method !== 'units') {
    const left = pool - sum(capAfter);
    if (left !== 0n && sum(weights) === 0n) return null;
    const rest = left === 0n ? capAfter.map(() => 0n) : allocate(left, weights);
    stake = capAfter.map((c, i) => c + rest[i]);
  }
  return stake.some(x => x < 0n) ? null : stake.map(x => x * SCALE);
}
```
