import fc from 'fast-check';
import assert from 'node:assert/strict';
import * as E from '../../src/domain/money/engine.mjs';
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, String(e.message).slice(0, 700)); } };
const r = { numRuns: 50000 };
const big = (a, b) => fc.bigInt({ min: BigInt(a), max: BigInt(b) });

t('allocate: exact total, within 1 paisa of ideal', () => fc.assert(fc.property(big(-1e14, 1e14), fc.array(big(0, 1e9), { minLength: 1, maxLength: 9 }), (T, w) => {
  const W = E.sum(w); if (W === 0n) return true;
  const a = E.allocate(T, w);
  if (E.sum(a) !== T) return false;
  return a.every((x, i) => { const d = x * W - T * w[i]; return (d < 0n ? -d : d) < W; });
}), r));

t('addMonths clamps from the anchor', () => {
  assert.deepEqual([1, 2, 3, 4].map(n => E.addMonths('2026-01-31', n)), ['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  assert.equal(E.addMonths('2028-01-31', 1), '2028-02-29'); assert.equal(E.addMonths('2025-12-10', 6), '2026-06-10');
});

const base = { principal: 1000000n, effectiveOn: '2026-01-10', basis: 'percent_month', ratePpm: 20000, termMonths: 12 };
t('EMI always repays exactly', () => fc.assert(fc.property(big(100, 1e9), fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 1, max: 48 }), fc.constantFrom('flat', 'reducing'), (P, ppm, n, method) => {
  const s = E.schedule({ ...base, style: 'emi', method, principal: P, ratePpm: ppm, termMonths: n });
  return s.length === n && E.sum(s.map(x => x.principal)) === P && s.every(x => x.principal >= 0n && x.interest >= 0n);
}), { numRuns: 20000 }));
t('flat interest equals P*r*n', () => assert.equal(E.sum(E.schedule({ ...base, style: 'emi', method: 'flat' }).map(x => x.interest)), 240000n));
t('monthly interest: plan example', () => {
  const s = E.schedule({ ...base, style: 'monthly_interest', principal: 900000n, effectiveOn: '2025-12-10', termMonths: 6, dueOn: '2026-06-10' });
  assert.equal(s.length, 6); assert.ok(s.every(x => x.interest === 18000n)); assert.equal(s[5].principal, 900000n); assert.equal(s[4].principal, 0n);
});
t('partial principal lowers following months', () => {
  const s = E.schedule({ ...base, style: 'monthly_interest', termMonths: 3 }, [{ on: '2026-02-10', principal: 400000n, interest: 20000n }]);
  assert.deepEqual(s.map(x => x.interest), [20000n, 12000n, 12000n]);
});
t('open ended monthly keeps going', () => assert.equal(E.schedule({ ...base, style: 'monthly_interest', termMonths: null }, [], '2026-04-15').length, 4));
t('year rate is a twelfth', () => assert.equal(E.schedule({ ...base, basis: 'percent_year', ratePpm: 240000, style: 'monthly_interest' })[0].interest, 20000n));
t('lump sum part month', () => assert.equal(E.schedule({ ...base, style: 'lump_sum', dueOn: '2026-02-24', termMonths: null })[0].interest, 30000n));
t('overdue, waiver, closed', () => {
  const x = { ...base, style: 'monthly_interest', status: 'active' };
  assert.equal(E.paymentStatus(x, [{on:"2026-02-09",principal:0n,interest:5000n}], [], "2026-02-11").arrears,15000n);
  assert.equal(E.paymentStatus(x, [], [{on:"2026-02-10",component:"interest"}], "2026-02-11").arrears,0n);
  assert.deepEqual(E.dueState(x, [], [], '2026-02-11'), { overdue: true, next: '2026-02-10' });
  assert.equal(E.dueState(x, [], [{ on: '2026-02-10', component: 'interest' }], '2026-02-11').overdue, false);
  assert.equal(E.dueState(x, [], [], '2026-02-10').overdue, false);
  assert.equal(E.dueState({ ...x, status: 'closed' }, [], [], '2028-01-01').overdue, false);
});
t('free form overdue only at due date', () => {
  const x = { ...base, style: 'free_form', status: 'active', dueOn: '2026-06-10', termMonths: null };
  assert.equal(E.dueState(x, [], [], '2026-06-10').overdue, false); assert.equal(E.dueState(x, [], [], '2026-06-11').overdue, true);
});

t('co-funder principal ends at exactly zero', () => fc.assert(fc.property(fc.array(big(1, 1e7), { minLength: 2, maxLength: 5 }), fc.array(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 12 }), (ps, pct) => {
  let f = ps.map((p, i) => ({ id: i, atRisk: p, sharePpm: i ? 0 : 1000000 }));
  for (const q of [...pct, 100]) {
    const left = E.sum(f.map(x => x.atRisk)); if (!left) break;
    const pay = q === 100 ? left : (left * BigInt(q)) / 100n, out = E.sharePayment(f, pay, 12345n);
    if (E.sum(out.map(x => x.interest)) !== 12345n) return false;
    f = f.map((x, i) => ({ ...x, atRisk: x.atRisk - out[i].principal }));
    if (f.some(x => x.atRisk < 0n)) return false;
  }
  return f.every(x => x.atRisk === 0n);
}), r));

t('deal settlement clears every side', () => fc.assert(fc.property(fc.array(fc.tuple(big(-1e8, 1e8), fc.integer({ min: 1, max: 100000 })), { minLength: 2, maxLength: 6 }), xs => {
  const o = E.dealOutcome(xs.map(([collected, sharePpm], id) => ({ id, collected, sharePpm })));
  const b = o.map(x => x.balance);
  if (E.sum(b) !== 0n) return false;
  for (const m of E.whoPaysWhom(o)) { b[m.from] += m.amount; b[m.to] -= m.amount; if (m.amount <= 0n) return false; }
  return b.every(x => x === 0n);
}), r));

t('splits never double-share', () => fc.assert(fc.property(fc.array(fc.tuple(big(-1e8, 1e8), big(-1e8, 1e8), fc.boolean()), { minLength: 1, maxLength: 10 }), periods => {
  let R = 0n, done = 0n, carried = 0n, A = 0n;
  for (const [r, u, inc] of periods) {
    R += r;
    const o = E.splitAmount({ realised: r, earlier: R - r - done, unrealised: u, carried, basis: inc ? 'realised_unrealised' : 'realised' });
    done += o.realisedPart; A += o.amount; carried = o.carriedAfter;
    if (done !== R || A !== done + carried) return false;
    if (inc && A !== R + u) return false;
    if (!inc && (carried < (u < 0n ? u : 0n) || carried > (u > 0n ? u : 0n))) return false;
  }
  return true;
}), r));
t('realised after unrealised was shared adds nothing', () => assert.equal(E.splitAmount({ realised: 500n, unrealised: 0n, carried: 500n, basis: 'realised' }).amount, 0n));

t('units share always exact', () => fc.assert(fc.property(big(-1e9, 1e9), fc.array(fc.tuple(big(-1e8, 1e8), big(1, 1e8)), { minLength: 1, maxLength: 6 }), (T, xs) =>
  E.sum(E.shareByUnits(T, xs.map(x => x[0]), xs.map(x => x[1]))) === T), r));

const classes = new Map([['cash', 'asset'], ['capital_contribution', 'equity'], ['capital_withdrawal', 'equity'], ['asset_cost', 'asset'], ['other_income', 'income']]);
const put = (id, on, m, v) => ({ id: String(id), seq: id, on, lines: [{ account: 'cash', amount: v }, { account: 'capital_contribution', amount: -v, member: m }] });
const earn = (id, on, v) => ({ id: String(id), seq: id, on, lines: [{ account: 'cash', amount: v }, { account: 'other_income', amount: -v }] });
t('THE BUG IN THE OLD WORDING: late joiner must not get earlier profit', () => {
  const es = [put(1, '2026-01-01', 'A', 100000n), earn(2, '2026-02-01', 50000n), put(3, '2026-03-01', 'B', 150000n)];
  const o = E.replayUnits({ members: ['A', 'B'], classes, entries: es, values: [], to: '2026-03-31' });
  assert.deepEqual(o.gains, [50000n, 0n]);                       // correct
  assert.equal(o.units[0], o.units[1]);                          // "units / all units" alone would say 50:50
  assert.deepEqual(E.shareByUnits(50000n, o.gains, o.units), [50000n, 0n]);
});
t('reversed contribution leaves no trace', () => {
  const es = [put(1, '2026-01-01', 'A', 100000n), put(2, '2026-01-02', 'B', 70000n), earn(3, '2026-02-01', 9000n),
    { id: '4', seq: 4, on: '2026-01-02', reverses: '2', lines: [{ account: 'cash', amount: -70000n }, { account: 'capital_contribution', amount: 70000n, member: 'B' }] }];
  assert.deepEqual(E.replayUnits({ members: ['A', 'B'], classes, entries: es, values: [], to: '2026-03-01' }).gains, [9000n, 0n]);
});
t('replay conserves value', () => fc.assert(fc.property(fc.array(fc.tuple(fc.constantFrom('A', 'B', 'C', '+'), big(100, 1e7)), { minLength: 1, maxLength: 25 }), ops => {
  const es = [put(1, '2026-01-01', 'A', 100000n), ...ops.map(([k, v], i) => k === '+' ? earn(i + 2, '2026-02-01', v) : put(i + 2, '2026-02-01', k, v))];
  const o = E.replayUnits({ members: ['A', 'B', 'C'], classes, entries: es, values: [], to: '2026-03-01' });
  const R = E.sum(ops.filter(x => x[0] === '+').map(x => x[1]));
  return E.sum(o.equity) === o.pool && E.sum(o.gains) === R;
}), { numRuns: 10000 }));
t('time weighting', () => assert.deepEqual(E.timeWeights(['A', 'B'], [{ member: 'A', on: '2026-01-01', amount: 10n }, { member: 'B', on: '2026-01-11', amount: 10n }], '2026-01-01', '2026-01-20'), [200n, 100n]));
t('time weighting equals day by day', () => fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: -10, max: 45 }), big(-1000, 1000)), { maxLength: 8 }), fl => {
  const z = E.dayNo('2026-01-01'), flows = fl.map(([d, amount]) => ({ member: 'A', on: E.dayStr(z + d), amount }));
  let w = 0n;
  for (let d = 0; d < 30; d++) { const c = E.sum(flows.filter(f => E.dayNo(f.on) <= z + d).map(f => f.amount)); if (c > 0n) w += c; }
  return E.timeWeights(['A'], flows, '2026-01-01', '2026-01-30')[0] === w;
}), r));
t('checkpoint after another method keeps that split', () => {
  const u = E.checkpointAfter({ method: 'custom', shares: [800n, 200n], capital: [5000n, 5000n], equity: [5500n, 5500n], pool: 11000n, weights: [80n, 20n] });
  assert.deepEqual(u.map(x => x / E.SCALE), [5800n, 5200n]);
});
console.log(`engine: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
console.log('vectors: reducing EMI 10000.00 @2% x12 =', E.emiAmount(1000000n, [20000n, 1000000n], 12),
  E.schedule({ ...base, style: 'emi', method: 'reducing' }).filter((_, i) => i < 2 || i > 10).map(x => `${x.on} p=${x.principal} i=${x.interest}`));
console.log('total interest reducing =', E.sum(E.schedule({ ...base, style: 'emi', method: 'reducing' }).map(x => x.interest)));
console.log('flat row =', E.schedule({ ...base, style: 'emi', method: 'flat' }).filter((_, i) => i === 0 || i === 11));
