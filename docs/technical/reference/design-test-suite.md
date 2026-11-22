# Reference — Design Test Suite

The scripts that tested this design on 22 November 2026. Use them as the starting point for the real suite in `tests/`. They are planning tools, not application code.

To run them again:
1. Extract the SQL blocks from `database/` into `sql/`, and each block here, plus `engine.mjs` and `mask.sql`, into files of the same names.
2. Start a throwaway Postgres 18 on port 54329 with a `postgres` superuser. The passwords inside are for that throwaway server only. Never point these at real data: they drop databases and roles.
3. Change the import paths for `pg` and `fast-check`. The drill also needs `pg_dump` 18.
4. Run `engine.test.mjs`, `attack.test.mjs`, `paths.test.mjs`, `diff.test.mjs` and `drill.mjs`.

## `migrate.mjs`

Creates a fresh database as a non-superuser owner and applies the baseline.

```js
// file: migrate.mjs
import pg from '../stackcheck/node_modules/pg/lib/index.js';
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('./sql/', import.meta.url);
export const PW = { app: 'app-scratch', auth: 'auth-scratch', jobs: 'jobs-scratch', owner: 'owner-scratch' };
export const url = (user, pw, db) => `postgres://${user}:${pw}@127.0.0.1:54329/${db}`;
export async function fresh(db = 'wmtest') {
  const su = new pg.Client({ connectionString: url('postgres', 'scratch-only', 'postgres') });
  await su.connect();
  await su.query(`drop database if exists ${db} with (force)`);
  for (const r of ['wm_app', 'wm_auth', 'wm_jobs']) {
    if ((await su.query('select 1 from pg_roles where rolname=$1', [r])).rowCount) {
      for (const { datname } of (await su.query("select datname from pg_database where datname like 'wm%'")).rows)
        await su.query(`drop database if exists ${datname} with (force)`);
      await su.query(`drop role ${r}`);
    }
  }
  if (!(await su.query("select 1 from pg_roles where rolname='wm_owner'")).rowCount)
    await su.query(`create role wm_owner login createrole createdb bypassrls password '${PW.owner}'`);
  await su.query(`create database ${db} owner wm_owner`);
  await su.end();
  // Everything below runs as a NON-superuser owner, like a managed Postgres.
  const o = new pg.Client({ connectionString: url('wm_owner', PW.owner, db) });
  await o.connect();
  for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    let sql = readFileSync(new URL(f, dir), 'utf8');
    if (f.startsWith('00')) sql = sql.replace(":'app_password'", `'${PW.app}'`).replace(":'auth_password'", `'${PW.auth}'`).replace(":'jobs_password'", `'${PW.jobs}'`);
    try { await o.query('begin'); await o.query(sql); await o.query('commit'); }
    catch (e) {
      await o.query('rollback').catch(() => {});
      const line = e.position ? sql.slice(0, Number(e.position)).split('\n').length : '';
      throw new Error(`${f}:${line} ${e.message} ${e.where ?? ''} ${e.detail ?? ''}`);
    }
  }
  return o;
}
```

## `driver.mjs`

Connects as the restricted roles and posts commands like the server will.

```js
// file: driver.mjs
import pg from '../stackcheck/node_modules/pg/lib/index.js';
import { randomUUID, createHash } from 'node:crypto';
import { url, PW } from './migrate.mjs';
export const uuid = randomUUID, sha = s => createHash('sha256').update(s).digest();
export const R = n => BigInt(Math.round(n * 100));   // rupees in test source -> paise
export function connect(db = 'wmtest') {
  const mk = (u, p, max) => new pg.Pool({ connectionString: url(u, p, db), max });
  const app = mk('wm_app', PW.app, 24), auth = mk('wm_auth', PW.auth, 2), jobs = mk('wm_jobs', PW.jobs, 2);
  async function as(user, fn, reason) {
    const c = await app.connect();
    try {
      await c.query('begin');
      await c.query("select set_config('app.user_id', $1, true), set_config('app.reason', $2, true)", [user ?? '', reason ?? '']);
      const out = await fn(c);
      await c.query('commit'); return out;
    } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  }
  const one = async (user, sql, args = []) => as(user, async c => (await c.query(sql, args)).rows[0]);
  const all = async (user, sql, args = []) => as(user, async c => (await c.query(sql, args)).rows);

  async function ins(c, table, row) {
    const k = Object.keys(row).filter(x => row[x] !== undefined);
    await c.query(`insert into app.${table} (${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1))})`, k.map(x => (typeof row[x] === 'bigint' ? row[x].toString() : row[x])));
    return row.id;
  }
  async function draft(c, book, actor, type, payload = {}, id = uuid(), preview = payload) {
    const js = o => JSON.stringify(o, (_, v) => (typeof v === 'bigint' ? v.toString() : v));
    const p = js(payload);
    await ins(c, 'commands', { id, book_id: book, actor_id: actor, type, payload: p, source: 'form', preview: js(preview) });
    return id;
  }
  const MAP = { section: 'section_id', purpose: 'purpose_id', member: 'member_id', loan: 'loan_id', funder: 'funder_id', deal: 'deal_id', side: 'side_id', round: 'round_id', application: 'application_id', category: 'category_id', vd: 'value_delta' };
  async function writeEntry(c, o, cmd, approval) {
    const id = o.id ?? uuid();
    await ins(c, 'entries', { id, book_id: o.book, kind: o.kind, occurred_on: o.on, amount_minor: o.amount ?? o.lines.reduce((m, l) => m + (l.amount > 0n ? l.amount : 0n), 0n), command_id: cmd, approval_id: approval, reverses_entry_id: o.reverses, replaces_entry_id: o.replaces, reason: o.reason });
    let n = 0;
    for (const l of o.lines) {
      const row = { entry_id: id, line_no: ++n, book_id: o.book, account: l.account, amount_minor: l.amount };
      for (const [k, col] of Object.entries(MAP)) if (l[k] !== undefined) row[col] = l[k];
      await ins(c, 'entry_lines', row);
    }
    return id;
  }
  async function post(user, o) {
    return as(user, async c => {
      await c.query('select app.lock_book($1)', [o.book]);
      const payload = o.payload ?? { kind: o.kind, on: o.on, lines: o.lines };
      const preview = { values: o.values, effects: (o.approved ?? o.lines ?? []).map(l => ({ kind: o.kind, occurred_on: o.on, account: l.account, amount_minor: l.amount, value_delta: l.vd, section_id: l.section, purpose_id: l.purpose, member_id: l.member, loan_id: l.loan, funder_id: l.funder, deal_id: l.deal, side_id: l.side })) };
      const cmd = await draft(c, o.book, user, o.type ?? o.kind, payload, o.cmd, preview);
      if (o.action) {
        await c.query("update app.commands set status='needs_approval' where id=$1", [cmd]);
        await o.before?.(c, cmd);
        const a = (await c.query('select * from app.create_approval($1,$2,$3,$4)', [cmd, o.action, !!o.touches, o.reason ?? null])).rows[0];
        const pend = { ...o, cmd, approval: a.approval_id, status: a.status };
        if (a.status !== 'approved') return pend;
        return { ...pend, id: await finish(c, pend) };
      }
      await o.before?.(c, cmd);
      const id = o.lines ? await writeEntry(c, o, cmd, null) : null;
      await o.after?.(c, id, cmd);
      await c.query("update app.commands set status='posted' where id=$1", [cmd]);
      return { id, cmd };
    }, o.reason);
  }
  async function finish(c, p) {
    const id = p.lines ? await writeEntry(c, p, p.cmd, p.approval) : null;
    await p.after?.(c, id, p.cmd, p.approval);
    await c.query("update app.commands set status='posted' where id=$1", [p.cmd]);
    return id;
  }
  const execute = (user, p) => as(user, async c => { await c.query('select app.lock_book($1)', [p.book]); return finish(c, p); });
  const voteAndExecute = (user, p) => as(user, async c => {
    const h = (await c.query('select payload_hash from app.approvals where id=$1', [p.approval])).rows[0].payload_hash;
    const s = (await c.query("select app.cast_vote($1,$2,'approved',null) s", [p.approval, h])).rows[0].s;
    return s === 'approved' ? finish(c, p) : null;
  });
  async function person(handle, name) {
    const r = await auth.query('insert into auth.users (name,email,"emailVerified") values ($1,$2,true) returning id', [name, `${handle}@example.test`]);
    const id = r.rows[0].id;
    const book = (await one(id, "select app.complete_profile($1,$2,$3,'v1','v1','INR','Asia/Kolkata') b", [handle, name, '+9198' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0')])).b;
    return { id, book };
  }
  async function join(admin, book, user, kind, party) {
    const id = uuid();
    await as(admin, c => ins(c, 'invitations', { id, book_id: book, kind, party_id: party, invited_user_id: user }));
    return one(user, 'select app.accept_invitation($1,null) r', [id]);
  }
  return { app, auth, jobs, as, one, all, ins, draft, post, execute, voteAndExecute, person, join, writeEntry, end: () => Promise.all([app.end(), auth.end(), jobs.end()]) };
}
```

## `engine.test.mjs`

Formula properties and vectors.

```js
// file: engine.test.mjs
import fc from '../stackcheck/node_modules/fast-check/lib/fast-check.js';
import assert from 'node:assert/strict';
import * as E from './engine.mjs';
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
```

## `story.mjs`

The Product Plan's worked example.

```js
// file: story.mjs
import { fresh } from './migrate.mjs';
import { connect, uuid, sha, R } from './driver.mjs';
import * as E from './engine.mjs';
import assert from 'node:assert/strict';

export async function story({ print = true } = {}) {
  const owner = await fresh(), d = connect(), snap = [];
  const A = await d.person('partner_a', 'Partner A'), B = await d.person('partner_b', 'Partner B');
  const D = await d.person('borrower_d', 'Borrower D'), X = await d.person('group_x', 'Group X');

  const P = uuid();
  await d.one(A.id, "select app.create_partnership($1,'Partnership 1','INR','Asia/Kolkata')", [P]);
  for (const t of ['sections', 'headings', 'purposes', 'parties', 'spending_categories'])
    assert.equal((await d.all(A.id, `select 1 from app.${t} where book_id=$1`, [P])).length, 0, 'partnership must start empty');
  await d.join(A.id, P, B.id, 'member');
  const mem = Object.fromEntries((await d.all(A.id, 'select * from app.book_people($1)', [P])).map(r => [r.username, r.member_id]));
  const a = mem.partner_a, b = mem.partner_b;

  const s = {}, p = {};
  await d.as(A.id, async c => {
    const defs = { Stocks: [['broker3', 'investment', 'US Stocks — Broker 3']], Cash: [['bank1', 'bank', 'Bank 1'], ['bank2', 'bank', 'Bank 2']], Lending: [['loans', 'loans', 'Loans']], IPOs: [['deal', 'deal', 'IPO Deal with Group X']], Physical: [['silver', 'physical', 'Silver']] };
    for (const [h, list] of Object.entries(defs)) {
      const hid = await d.ins(c, 'headings', { id: uuid(), book_id: P, name: h });
      for (const [k, type, name] of list) s[k] = await d.ins(c, 'sections', { id: uuid(), book_id: P, heading_id: hid, type, name, currency: 'INR' });
    }
    p.ipo = await d.ins(c, 'purposes', { id: uuid(), book_id: P, name: 'IPO reserve', target_minor: R(15000) });
    await c.query("update app.books set start_date='2025-12-01' where id=$1", [P]);
  });

  const note = async step => {
    const t = await d.one(A.id, 'select * from app.book_totals($1)', [P]);
    snap.push({ step, ...t });
    return t;
  };

  await d.post(A.id, { book: P, kind: 'opening_balance', on: '2025-12-01', lines: [
    { account: 'cash', section: s.bank1, amount: R(80000) }, { account: 'cash', section: s.bank1, purpose: p.ipo, amount: R(15000) },
    { account: 'cash', section: s.bank2, amount: R(20000) },
    { account: 'asset_cost', section: s.broker3, amount: R(25000), vd: R(25000) }, { account: 'asset_cost', section: s.silver, amount: R(10000), vd: R(10000) },
    { account: 'opening_difference', amount: -R(150000) }] });
  await note('3a Starting balances');

  const oc = await d.post(A.id, { book: P, kind: 'opening_contributions', action: 'opening_contributions', on: '2025-12-01', lines: [
    { account: 'opening_difference', amount: R(150000) }, { account: 'capital_contribution', member: a, amount: -R(60000) }, { account: 'capital_contribution', member: b, amount: -R(90000) }] });
  assert.equal(oc.status, 'pending');
  await d.voteAndExecute(B.id, oc);
  await note('3b Both approve contributions');

  const contribution = await d.post(A.id, { book: P, kind: 'contribution', on: '2025-12-05', lines: [{ account: 'cash', section: s.bank1, amount: R(10000) }, { account: 'capital_contribution', member: a, amount: -R(10000) }] });
  await note('4 Partner A adds 10,000');

  const L = uuid(), pd = uuid(), self = uuid();
  const loanTerms = { principal: R(9000), effectiveOn: '2025-12-10', basis: 'percent_month', ratePpm: 20000, style: 'monthly_interest', termMonths: 6, dueOn: '2026-06-10' };
  await d.post(B.id, { book: P, kind: 'loan_disbursed', on: '2025-12-10',
    before: async c => {
      await d.ins(c, 'parties', { id: pd, book_id: P, display_name: 'Borrower D' });
      await d.ins(c, 'loans', { id: L, book_id: P, section_id: s.loans, borrower_party_id: pd, manager_member_id: b, principal_minor: R(9000), disbursed_on: '2025-12-10', private_note: 'LENDER-ONLY', pay_to: JSON.stringify({ label: 'UPI', upiId: 'partnerb@upi' }) });
      await d.ins(c, 'loan_terms', { loan_id: L, version: 1, book_id: P, effective_on: '2025-12-10', base_principal_minor: R(9000), interest_basis: 'percent_month', rate_ppm: 20000, style: 'monthly_interest', term_months: 6, due_on: '2026-06-10' });
      await d.ins(c, 'loan_funders', { id: self, book_id: P, loan_id: L, is_self: true, principal_minor: R(9000), interest_share_ppm: 1000000, position: 1 });
    },
    after: (c, entry_id) => d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: L, kind: 'disbursed', occurred_on: '2025-12-10', principal_minor: R(9000), entry_id }),
    lines: [{ account: 'loan_receivable', loan: L, amount: R(9000) }, { account: 'cash', section: s.bank1, purpose: p.ipo, amount: -R(9000) }] });
  await d.join(B.id, P, D.id, 'borrower', pd);
  const ag = uuid(), body = 'Loan agreement: 9,000 INR at 2% per month.';
  await d.as(B.id, c => d.ins(c, 'agreements', { id: ag, book_id: P, loan_id: L, terms_version: 1, template: 'loan-v1', body, body_sha256: sha(body) }));
  await d.one(D.id, 'select app.start_agreement_code($1,$2)', [ag, sha('123456')]);
  assert.equal((await d.one(D.id, 'select app.accept_agreement($1,$2,$3) r', [ag, sha(body), sha('000000')])).r, 'wrong_code');
  assert.equal((await d.one(D.id, 'select app.accept_agreement($1,$2,$3) r', [ag, sha(body), sha('123456')])).r, 'accepted');
  await note('5 Loan 9,000 from IPO reserve');

  const pay = (on, i, pr = 0n, rep, purpose) => d.post(B.id, { book: P, kind: 'loan_payment', on,
    lines: [...(i ? [{ account: 'cash', section: s.bank1, amount: i }, { account: 'interest_income', loan: L, amount: -i }] : []),
            ...(pr ? [{ account: 'cash', section: s.bank1, purpose, amount: pr }, { account: 'loan_receivable', loan: L, amount: -pr }] : [])],
    after: async (c, entry_id) => {
      await d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: L, kind: 'payment', occurred_on: on, principal_minor: pr, interest_minor: i, entry_id, report_id: rep });
      if (rep) await c.query("update app.loan_reports set status='confirmed' where id=$1", [rep]);
    } });

  const rep = uuid();
  await d.one(D.id, "select app.report_payment($1,$2,'2026-01-10',$3,0,$3,null,'Paid interest')", [rep, L, R(180).toString()]);
  await pay('2026-01-10', R(180), 0n, rep);
  await note('6 Borrower D reports 180 interest');

  await d.post(A.id, { book: P, kind: 'value_update', on: '2026-01-15',
    after: (c, _, command_id) => d.ins(c, 'valuations', { id: uuid(), book_id: P, section_id: s.broker3, as_of: '2026-01-15', value_minor: R(27500), command_id }) });
  await note('7 Broker 3 value 27,500');

  const DL = uuid(), px = uuid(), us = uuid(), them = uuid(), RD = uuid(), apps = [], dac = [];
  await d.as(A.id, async c => {
    await d.ins(c, 'parties', { id: px, book_id: P, display_name: 'Group X' });
    await d.ins(c, 'deals', { id: DL, book_id: P, section_id: s.deal, name: 'IPO Deal with Group X' });
    await d.ins(c, 'deal_sides', { id: us, book_id: P, deal_id: DL, is_self: true, name: 'Partnership 1', share_ppm: 500000, position: 1 });
    await d.ins(c, 'deal_sides', { id: them, book_id: P, deal_id: DL, is_self: false, name: 'Group X', party_id: px, share_ppm: 500000, position: 2 });
    p.held = await d.ins(c, 'purposes', { id: uuid(), book_id: P, kind: 'held', name: 'Held for Group X', held_key: `deal:${DL}:side:${them}` });
    p.pending = await d.ins(c, 'purposes', { id: uuid(), book_id: P, kind: 'held', name: 'IPO result to share', held_key: `deal:${DL}:pending` });
    await d.ins(c, 'deal_rounds', { id: RD, book_id: P, deal_id: DL, name: 'Example IPO', opened_on: '2026-01-20' });
    for (const side of [us, them]) await d.ins(c, 'deal_round_sides', { round_id: RD, side_id: side, book_id: P, deal_id: DL, share_ppm: 500000 });
    for (let i = 0; i < 8; i++) {
      const ac = await d.ins(c, 'application_accounts', { id: uuid(), book_id: P, label: `Demat ${i + 1}`, holder_name: `Holder ${i + 1}` });
      dac.push(await d.ins(c, 'deal_accounts', { id: uuid(), book_id: P, deal_id: DL, account_id: ac, responsible_side_id: us }));
      apps.push(uuid());
    }
  });
  await d.join(A.id, P, X.id, 'deal_side', px);

  await d.post(A.id, { book: P, kind: 'deal_transfer', on: '2026-01-20',
    lines: [{ account: 'cash', section: s.bank1, purpose: p.held, amount: R(60000) }, { account: 'held_for_side', deal: DL, side: them, amount: -R(60000) }],
    after: (c, entry_id) => d.ins(c, 'deal_transfers', { id: uuid(), book_id: P, deal_id: DL, round_id: RD, from_side_id: them, to_side_id: us, kind: 'hold', amount_minor: R(60000), moved_on: '2026-01-20', entry_id }) });
  await note('8a Group X sends 60,000');

  await d.post(A.id, { book: P, kind: 'deal_block', on: '2026-01-21',
    before: async c => { for (let i = 0; i < 8; i++) await d.ins(c, 'deal_applications', { id: apps[i], book_id: P, deal_id: DL, round_id: RD, deal_account_id: dac[i], applying_side_id: us, funded_by: JSON.stringify({ [i < 4 ? them : us]: String(R(15000)) }), amount_minor: R(15000), applied_on: '2026-01-21' }); },
    lines: [...apps.map(application => ({ account: 'ipo_blocked', deal: DL, round: RD, application, amount: R(15000) })),
      { account: 'cash', section: s.bank1, purpose: p.held, amount: -R(60000) }, { account: 'cash', section: s.bank1, amount: -R(60000) }] });
  await note('8b 120,000 blocked');

  await d.post(A.id, { book: P, kind: 'deal_allot', on: '2026-01-26',
    lines: [...apps.map(application => ({ account: 'ipo_blocked', deal: DL, round: RD, application, amount: -R(15000) })),
      { account: 'ipo_shares', deal: DL, round: RD, application: apps[0], amount: R(15000) },
      { account: 'cash', section: s.bank1, purpose: p.held, amount: R(45000) }, { account: 'cash', section: s.bank1, amount: R(60000) }],
    after: async (c, entry_id) => { for (let i = 0; i < 8; i++) await d.ins(c, 'deal_results', { id: uuid(), book_id: P, application_id: apps[i], outcome: i ? 'not_allotted' : 'allotted', shares: i ? undefined : '100', cost_minor: i ? 0n : R(15000), result_on: '2026-01-26', entry_id }); } });
  await note('8c One allotment, rest released');

  await d.post(A.id, { book: P, kind: 'deal_sale', on: '2026-01-28',
    lines: [{ account: 'cash', section: s.bank1, purpose: p.held, amount: R(15000) }, { account: 'cash', section: s.bank1, purpose: p.pending, amount: R(8000) },
      { account: 'ipo_shares', deal: DL, round: RD, application: apps[0], amount: -R(15000) }, { account: 'deal_pending', deal: DL, round: RD, amount: -R(8000) }],
    after: (c, entry_id) => d.ins(c, 'deal_proceeds', { id: uuid(), book_id: P, deal_id: DL, round_id: RD, application_id: apps[0], kind: 'sale', collected_by_side_id: us, occurred_on: '2026-01-28', shares: '100', proceeds_minor: R(23050), charges_minor: R(50), cost_minor: R(15000), entry_id }) });
  await note('8d Sold, 8,000 waiting to be shared');

  const out = E.dealOutcome([{ id: us, sharePpm: 500000, collected: R(8000) }, { id: them, sharePpm: 500000, collected: 0n }]);
  await d.post(A.id, { book: P, kind: 'deal_finalise', on: '2026-01-28',
    lines: [{ account: 'deal_pending', deal: DL, round: RD, amount: R(8000) }, { account: 'deal_profit', deal: DL, round: RD, amount: -out[0].share },
      { account: 'deal_settlement', deal: DL, side: them, amount: -out[1].balance },
      { account: 'cash', section: s.bank1, purpose: p.pending, amount: -R(8000) }, { account: 'cash', section: s.bank1, amount: R(4000) }, { account: 'cash', section: s.bank1, purpose: p.held, amount: R(4000) }],
    after: async (c, entry_id) => {
      for (const o of out) await d.ins(c, 'deal_outcomes', { round_id: RD, revision: 1, side_id: o.id, book_id: P, deal_id: DL, share_ppm: 500000, share_minor: o.share, collected_minor: o.collected, balance_minor: o.balance, entry_id });
      await c.query("update app.deal_rounds set status='finalised', finalised_on='2026-01-28' where id=$1", [RD]);
    } });
  const owe = await note('8e Result shared: owe Group X 64,000');
  assert.equal(BigInt(owe.owed_by_us), R(64000));

  await d.post(A.id, { book: P, kind: 'deal_settle', on: '2026-01-29',
    lines: [{ account: 'held_for_side', deal: DL, side: them, amount: R(60000) }, { account: 'deal_settlement', deal: DL, side: them, amount: R(4000) }, { account: 'cash', section: s.bank1, purpose: p.held, amount: -R(64000) }],
    after: async (c, entry_id) => {
      await d.ins(c, 'deal_transfers', { id: uuid(), book_id: P, deal_id: DL, round_id: RD, from_side_id: us, to_side_id: them, kind: 'return', amount_minor: R(60000), moved_on: '2026-01-29', entry_id });
      await d.ins(c, 'deal_transfers', { id: uuid(), book_id: P, deal_id: DL, round_id: RD, from_side_id: us, to_side_id: them, kind: 'settlement', amount_minor: R(4000), moved_on: '2026-01-29', entry_id });
      await c.query("update app.deal_rounds set status='settled' where id=$1", [RD]);
    } });
  await note('8f Group X paid 64,000');

  await pay('2026-02-10', R(180));
  await d.post(B.id, { book: P, kind: 'out_of_pocket', on: '2026-03-01', lines: [{ account: 'spending', amount: R(300) }, { account: 'member_payable', member: b, amount: -R(300) }] });
  await note('9 Partner B pays 300 charge');
  for (const on of ['2026-03-10', '2026-04-10', '2026-05-10']) await pay(on, R(180));
  await note('10a Interest to May');

  // The split is built from raw rows, exactly as the server would.
  const classes = new Map((await d.all(A.id, 'select code, class from app.account_codes')).map(r => [r.code, r.class]));
  const replayInput = async () => {
    const ls = await d.all(A.id, 'select * from app.entry_lines where book_id=$1', [P]);
    const es = await d.all(A.id, "select id, seq, to_char(occurred_on,'YYYY-MM-DD') d, reverses_entry_id from app.entries where book_id=$1", [P]);
    const vs = await d.all(A.id, "select id, section_id, to_char(as_of,'YYYY-MM-DD') d, position_seq, value_minor, supersedes_id from app.valuations where book_id=$1", [P]);
    return { classes,
      entries: es.map(e => ({ id: e.id, seq: Number(e.seq), on: e.d, reverses: e.reverses_entry_id, lines: ls.filter(l => l.entry_id === e.id).map(l => ({ account: l.account, amount: BigInt(l.amount_minor), member: l.member_id, section: l.section_id, valueDelta: BigInt(l.value_delta ?? 0) })) })),
      values: vs.map(v => ({ id: v.id, section: v.section_id, on: v.d, position: Number(v.position_seq), value: v.value_minor === null ? null : BigInt(v.value_minor), supersedes: v.supersedes_id })) };
  };
  const to = '2026-06-05';
  const u = E.replayUnits({ members: [a, b], ...(await replayInput()), to });
  const at = await d.one(A.id, 'select * from app.book_totals($1,$2)', [P, to]);
  assert.equal(u.pool, BigInt(at.total_value), 'TypeScript and SQL must give the same pool value');
  const amt = E.splitAmount({ realised: BigInt(at.realised), unrealised: BigInt(at.unrealised), carried: 0n, basis: 'realised' });
  const shares = E.shareByUnits(amt.amount, u.gains, u.units);
  const after = E.checkpointAfter({ method: 'units', shares, capital: u.capital, equity: u.equity, pool: u.pool, weights: u.units });
  const SP = uuid();
  const split = await d.post(A.id, { book: P, kind: 'profit_split', action: 'profit_split', on: to,
    before: async (c, command_id) => {
      await d.ins(c, 'profit_splits', { id: SP, book_id: P, command_id, from_on: '2025-12-01', to_on: to, basis: 'realised', method: 'units', as_of_seq: (await c.query('select ledger_seq from app.books where id=$1', [P])).rows[0].ledger_seq,
        realised_minor: amt.realisedPart, carried_before: 0n, carried_after: amt.carriedAfter, amount_minor: amt.amount, algorithm: 1, calculation: '{}' });
      for (const [i, m] of [a, b].entries()) await d.ins(c, 'profit_split_shares', { split_id: SP, member_id: m, book_id: P, weight: u.units[i].toString(), gain_minor: u.gains[i].toString(), amount_minor: shares[i], capital_after: u.capital[i] + shares[i], units_after: (after[i] / E.SCALE).toString() });
    },
    lines: [{ account: 'profit_allocated', amount: amt.amount }, { account: 'capital_allocation', member: a, amount: -shares[0] }, { account: 'capital_allocation', member: b, amount: -shares[1] }],
    after: (c, entry_id, _, approval) => c.query("update app.profit_splits set status='locked', approval_id=$2, entry_id=$3 where id=$1", [SP, approval, entry_id]) });
  assert.equal(split.status, 'pending');
  await note('10b Split proposed (nothing counted yet)');

  await pay('2026-06-10', 0n, R(9000), undefined, p.ipo);
  await d.as(B.id, async c => {
    await d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: L, kind: 'closed', occurred_on: '2026-06-10' });
    await c.query("update app.loans set status='closed', closed_on='2026-06-10' where id=$1", [L]);
  });
  await note('11 Loan closed without last interest');

  const hash = (await d.one(A.id, 'select payload_hash from app.approvals where id=$1', [split.approval])).payload_hash;
  await assert.rejects(d.one(A.id, 'select app.override_vote($1,$2,$3,null)', [split.approval, b, hash]), /WAITING_PERIOD/);
  await owner.query("update app.approvals set override_after = now() - interval '1 second' where id=$1", [split.approval]);
  await assert.rejects(d.one(B.id, 'select app.override_vote($1,$2,$3,null)', [split.approval, a, hash]), /NOT_ALLOWED/);
  await assert.rejects(d.one(A.id, 'select app.override_vote($1,$2,$3,null)', [split.approval, a, hash]), /USE_OWN_VOTE/);
  assert.equal((await d.one(A.id, "select app.override_vote($1,$2,$3,'no response') r", [split.approval, b, hash])).r, 'approved');
  await d.execute(A.id, split);
  await note('10c Approved after 7 days, locked');

  const caps = await d.all(A.id, 'select * from app.member_capital($1)', [P]);
  const values = await d.all(A.id, "select s.name, v.* from app.section_values($1) v join app.sections s on s.id=v.section_id", [P]);
  if (print) {
    console.table(snap.map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'step' ? v : Number(v) / 100]))));
    console.log('units', { pool: u.pool, units: u.units.map(x => x / E.SCALE), equity: u.equity, gains: u.gains, amount: amt, shares, checkpoint: after.map(x => x / E.SCALE) });
    console.table(caps.map(x => ({ who: x.member_id === a ? 'A' : 'B', capital: x.capital, allocated: x.allocated, contributed: x.contributed, owed: x.owed_to_member })));
    console.table(values.map(v => ({ name: v.name, cost: v.cost, est: v.est_value, deposited: v.deposited, withdrawn: v.withdrawn })));
  }
  return { owner, d, A, B, D, X, P, a, b, s, p, L, ag, DL, RD, SP, pd, contribution, snap, u, shares, loanTerms, to, replayInput };
}
```

## `attack.test.mjs`

Privacy, permanence, approvals, races and deletion.

```js
// file: attack.test.mjs
import { story } from './story.mjs';
import { uuid, sha, R } from './driver.mjs';
import assert from 'node:assert/strict';
const S = await story({ print: false });
const { owner, d, A, B, D, X, P, a, b, s, p, L, ag, DL, SP, pd, contribution } = S;
let pass = 0; const fails = [];
const ok = async (name, fn) => { try { await fn(); pass++; } catch (e) { fails.push(`${name} :: ${String(e.message).slice(0, 260)} ${e.detail ?? ''} ${e.where ? String(e.where).split('\n')[0] : ''}`); } };
const no = (name, pattern, fn) => ok(name, () => assert.rejects(fn, pattern));
const count = async (u, sql, args = []) => (await d.all(u, sql, args)).length;
const O = await d.person('outsider', 'Outsider'), V = await d.person('viewer', 'Viewer'), M = await d.person('newmember', 'New Member');
await d.join(A.id, P, V.id, 'viewer');
const mV = (await d.one(A.id, 'select id from app.book_members where book_id=$1 and user_id=$2', [P, V.id])).id;
const cashLines = (amt, pur) => [{ account: 'cash', section: s.bank1, purpose: pur, amount: amt }, { account: 'other_income', amount: -amt }];
const transfer = amt => [{ account: 'cash', section: s.bank1, amount: -amt }, { account: 'cash', section: s.bank2, amount: amt }];
const post = (u, o) => d.post(u, { book: P, on: '2026-06-15', ...o });

// ---- 1. privacy: every table with book_id, for every kind of outsider
const tables = (await owner.query("select table_name from information_schema.columns where table_schema='app' and column_name='book_id' and table_name <> 'timeline'")).rows.map(r => r.table_name);
for (const [who, u] of [['stranger', O], ['borrower', D], ['deal side', X], ['nobody', { id: null }]]) {
  for (const t of tables) await ok(`${who} sees no ${t} row of P1`, async () => {
    try { assert.equal(await count(u.id, `select 1 from app.${t} where book_id=$1`, [P]), 0); }
    catch (e) { if (!/permission denied/.test(e.message)) throw e; }
  });
  await ok(`${who} sees no book`, async () => assert.equal(await count(u.id, 'select 1 from app.books where id=$1', [P]), 0));
  await ok(`${who} sees no timeline`, async () => assert.equal(await count(u.id, 'select 1 from app.timeline where book_id=$1', [P]), 0));
  await ok(`${who} gets no totals`, async () => assert.equal(Number((await d.one(u.id, 'select * from app.book_totals($1)', [P])).bank), 0));
  await ok(`${who} gets no people`, async () => assert.equal(await count(u.id, 'select * from app.book_people($1)', [P]), 0));
  await ok(`${who} gets no audit`, async () => assert.equal(await count(u.id, 'select 1 from app.audit_events where chain_id=$1', [P]), 0));
}
await ok('borrower sees exactly one loan', async () => assert.equal(await count(D.id, 'select app.my_borrowed_loans()'), 1));
await ok('borrower never sees lender internals', async () => {
  const j = JSON.stringify(await d.all(D.id, 'select app.my_borrowed_loans()'));
  for (const bad of ['LENDER-ONLY', s.bank1, p.ipo, 'IPO reserve', 'Bank 1', 'sectionId']) assert.ok(!j.includes(bad), bad);
});
await ok('other side sees only deal', async () => { assert.equal(await count(X.id, 'select app.my_shared_deals()'), 1); assert.equal(await count(X.id, 'select app.my_borrowed_loans()'), 0); });
await ok('other side never sees bank or purposes', async () => { const j = JSON.stringify(await d.all(X.id, 'select app.my_shared_deals()')); assert.ok(!j.includes('Bank 1') && !j.includes('IPO reserve') && !j.includes(s.bank1)); });
await ok('partner cannot see other personal book', async () => assert.equal(await count(A.id, 'select 1 from app.books where id=$1', [B.book]), 0));
await ok('viewer reads partnership', async () => assert.ok(await count(V.id, 'select 1 from app.entries where book_id=$1', [P]) > 10));
await ok('phone default: connections only', async () => {
  assert.equal((await d.one(O.id, 'select app.public_profile($1) p', [A.id])).p.phone, undefined);
  assert.ok((await d.one(B.id, 'select app.public_profile($1) p', [A.id])).p.phone);
});
await ok('two borrowers/outsiders are not connected', async () => assert.equal((await d.one(X.id, 'select app.public_profile($1) p', [D.id])).p.email, undefined));
await ok('only_me email is not searchable', async () => {
  assert.equal(await count(O.id, "select * from app.find_people('partner_a@example.test','email')"), 1);
  await d.one(A.id, "update app.profiles set email_visibility='only_me' where user_id=$1", [A.id]);
  assert.equal(await count(O.id, "select * from app.find_people('partner_a@example.test','email')"), 0);
});
await ok('name search is opt-in', async () => assert.equal(await count(O.id, "select * from app.find_people('Partner','name')"), 0));
await ok('wildcards cannot browse', async () => assert.equal(await count(O.id, "select * from app.find_people('%%%','name')"), 0));
await ok('cannot read another profile row', async () => assert.equal(await count(B.id, 'select * from app.profiles where user_id=$1', [A.id]), 0));
await no('app cannot read passwords', /permission denied/, () => d.all(A.id, 'select * from auth.accounts'));
await no('auth cannot read money', /permission denied/, () => d.auth.query('select * from app.entries'));
await no('jobs cannot write money', /permission denied/, () => d.jobs.query("insert into app.entries(book_id,kind,occurred_on,amount_minor,command_id) values($1,'transfer','2026-01-01',1,$1)", [P]));
await no('jobs cannot read passwords', /permission denied/, () => d.jobs.query('select * from auth.sessions'));
await no('viewer cannot call owner functions', /permission denied/, () => d.one(V.id, 'select app.purge_personal_book($1)', [A.book]));
await no('app cannot finish a deletion', /permission denied/, () => d.one(A.id, 'select app.finish_deletion($1)', [B.id]));
await no('app cannot bump sequence', /permission denied/, () => d.one(A.id, 'select app.take_seq($1)', [P]));
await no('app cannot finish invite directly', /permission denied/, () => d.one(O.id, 'select app.finish_invitation($1,$2)', [uuid(), O.id]));
await no('app cannot settle approval directly', /permission denied/, () => d.one(A.id, 'select app.settle_approval($1)', [uuid()]));
await no('app cannot sync someone email', /permission denied/, () => d.one(A.id, 'select app.sync_verified_email($1)', [B.id]));
await no('app cannot create table', /permission denied/, () => d.one(A.id, 'create table app.evil(x int)'));
await no('app cannot disable rules', /permission denied|must be owner/, () => d.one(A.id, 'alter table app.entries disable trigger all'));
await no('app cannot skip triggers', /permission denied/, () => d.one(A.id, "set local session_replication_role = 'replica'"));

// ---- 2. permanence
for (const [t, set] of [['entries', "note='x'"], ['entry_lines', 'amount_minor=1'], ['valuations', 'value_minor=1'], ['loan_terms', 'rate_ppm=1'], ['loan_events', "public_note='x'"], ['audit_events', "reason='x'"], ['deal_outcomes', 'share_minor=1']]) {
  await no(`app cannot edit ${t}`, /permission denied/, () => d.one(A.id, `update app.${t} set ${set}`));
  await no(`app cannot delete ${t}`, /permission denied/, () => d.one(A.id, `delete from app.${t}`));
  await no(`even owner cannot edit ${t}`, /PERMANENT_RECORD/, () => owner.query(`update app.${t} set ${set}`));
  await no(`even owner cannot truncate ${t}`, /PERMANENT_RECORD|cannot truncate/, () => owner.query(`truncate app.${t} cascade`));
}
await no('faking purge setting does nothing', /permission denied/, () => d.as(A.id, async c => { await c.query("select set_config('app.purge_book',$1,true)", [P]); await c.query('delete from app.entries where book_id=$1', [P]); }));
await no('lines cannot be added later', /ENTRY_ALREADY_SAVED/, () => d.as(A.id, c => d.ins(c, 'entry_lines', { entry_id: contribution.id, line_no: 9, book_id: P, account: 'other_income', amount_minor: 100n })));
await no('agreement body frozen', /permission denied/, () => d.one(A.id, "update app.agreements set body='x' where id=$1", [ag]));
await no('split frozen', /PERMANENT_RECORD|permission denied/, () => d.one(A.id, "update app.profit_splits set status='cancelled' where id=$1", [SP]));
await no('share cannot be added after approval', /PERMANENT_RECORD/, () => d.as(A.id, c => d.ins(c, 'profit_split_shares', { split_id: SP, member_id: mV, book_id: P, weight: '1', amount_minor: 0n, capital_after: 0n })));

// ---- 3. ledger rules
await no('unbalanced', /ENTRY_NOT_BALANCED/, () => post(A.id, { kind: 'transfer', lines: [{ account: 'cash', section: s.bank1, amount: -R(5) }, { account: 'cash', section: s.bank2, amount: R(4) }] }));
await no('one sided', /ENTRY_NEEDS_TWO_SIDES/, () => post(A.id, { kind: 'transfer', amount: 5n, lines: [{ account: 'cash', section: s.bank1, amount: R(5) }] }));
await no('no lines', /ENTRY_NEEDS_TWO_SIDES/, () => post(A.id, { kind: 'transfer', amount: 5n, lines: [] }));
await no('future date', /FUTURE_DATE/, () => post(A.id, { kind: 'transfer', on: '2099-01-01', lines: transfer(R(5)) }));
await no('before start', /BEFORE_START_DATE/, () => post(A.id, { kind: 'transfer', on: '2020-01-01', lines: transfer(R(5)) }));
await no('locked period', /PERIOD_LOCKED/, () => post(A.id, { kind: 'transfer', on: '2026-06-05', lines: transfer(R(5)) }));
await no('locked value', /PERIOD_LOCKED/, () => post(A.id, { kind: 'value', after: (c, _, command_id) => d.ins(c, 'valuations', { id: uuid(), book_id: P, section_id: s.broker3, as_of: '2026-03-01', value_minor: 1n, command_id }) }));
await no('purpose below zero', /PURPOSE_INSUFFICIENT/, () => post(A.id, { kind: 'purpose_change', lines: [{ account: 'cash', section: s.bank1, purpose: p.ipo, amount: -R(99999) }, { account: 'cash', section: s.bank1, amount: R(99999) }] }));
await no('purpose in wrong bank', /PURPOSE_INSUFFICIENT/, () => post(A.id, { kind: 'transfer', lines: [{ account: 'cash', section: s.bank2, purpose: p.ipo, amount: -R(1) }, { account: 'cash', section: s.bank1, amount: R(1) }] }));
await no('cash in investment section', /WRONG_SECTION_TYPE/, () => post(A.id, { kind: 'transfer', lines: [{ account: 'cash', section: s.broker3, amount: R(1) }, { account: 'other_income', amount: -R(1) }] }));
await no('missing member', /LINE_MISSING_MEMBER_ID/, () => post(A.id, { kind: 'contribution', lines: [{ account: 'cash', section: s.bank1, amount: R(1) }, { account: 'capital_contribution', amount: -R(1) }] }));
await no('section of another book', /violates foreign key|WRONG_SECTION_TYPE/, async () => {
  const sid = uuid(); await d.as(A.id, c => d.ins(c, 'sections', { id: sid, book_id: A.book, type: 'bank', name: 'Personal bank', currency: 'INR' }));
  await post(A.id, { kind: 'transfer', lines: [{ account: 'cash', section: sid, amount: R(1) }, { account: 'cash', section: s.bank1, amount: -R(1) }] });
});
await no('viewer cannot post', /row-level security|NOT_ALLOWED/, () => post(V.id, { kind: 'transfer', lines: transfer(R(1)) }));
await no('stranger cannot post', /NOT_FOUND/, () => post(O.id, { kind: 'transfer', lines: transfer(R(1)) }));
await no('not confirmed', /NOT_CONFIRMED/, () => d.as(A.id, async c => {
  const cmd = await d.draft(c, P, A.id, 'transfer'); await d.writeEntry(c, { book: P, kind: 'transfer', on: '2026-06-15', lines: transfer(R(1)) }, cmd, null);
}));
await ok('recorder cannot be forged', async () => {
  const id = uuid();
  await d.as(B.id, async c => {
    const cmd = await d.draft(c, P, B.id, 'transfer');
    await d.ins(c, 'entries', { id, book_id: P, kind: 'transfer', occurred_on: '2026-06-16', amount_minor: R(1), command_id: cmd, recorded_by: A.id, member_id: a, seq: 1 });
    let n = 0; for (const l of transfer(R(1))) await d.ins(c, 'entry_lines', { entry_id: id, line_no: ++n, book_id: P, account: 'cash', amount_minor: l.amount, section_id: l.section });
    await c.query("update app.commands set status='posted' where id=$1", [cmd]);
  });
  const e = await d.one(A.id, 'select * from app.entries where id=$1', [id]);
  assert.equal(e.recorded_by, B.id); assert.equal(e.member_id, b); assert.ok(Number(e.seq) > 5);
});
await ok('created_by cannot be forged', async () => {
  const id = uuid(); await d.as(B.id, c => d.ins(c, 'sections', { id, book_id: P, type: 'bank', name: 'Bank 3', currency: 'INR', created_by: A.id }));
  assert.equal((await d.one(A.id, 'select created_by from app.sections where id=$1', [id])).created_by, B.id);
});

// ---- 4. approvals
await no('withdrawal needs approval', /APPROVAL_REQUIRED/, () => post(A.id, { kind: 'withdrawal', lines: [{ account: 'capital_withdrawal', member: a, amount: R(100) }, { account: 'cash', section: s.bank1, amount: -R(100) }] }));
await no('withdrawal disguised as transfer', /APPROVAL_REQUIRED|ACCOUNT_NOT_ALLOWED/, () => post(A.id, { kind: 'transfer', lines: [{ account: 'capital_withdrawal', member: a, amount: R(100) }, { account: 'cash', section: s.bank1, amount: -R(100) }] }));
await no('negative contribution disguised', /APPROVAL_REQUIRED|ACCOUNT_NOT_ALLOWED/, () => post(A.id, { kind: 'contribution', lines: [{ account: 'capital_contribution', member: b, amount: R(100) }, { account: 'capital_contribution', member: a, amount: -R(100) }] }));
await no('self allocation disguised', /APPROVAL_REQUIRED|ACCOUNT_NOT_ALLOWED/, () => post(A.id, { kind: 'transfer', lines: [{ account: 'profit_allocated', amount: R(100) }, { account: 'capital_allocation', member: a, amount: -R(100) }] }));
await no('prior profit disguised', /APPROVAL_REQUIRED|ACCOUNT_NOT_ALLOWED/, () => post(A.id, { kind: 'other_income', lines: [{ account: 'cash', section: s.bank1, amount: R(1) }, { account: 'prior_profit', amount: -R(1) }] }));
const negate = async id => (await d.all(A.id, 'select * from app.entry_lines where entry_id=$1 order by line_no', [id])).map(l => ({ account: l.account, amount: -BigInt(l.amount_minor), section: l.section_id ?? undefined, purpose: l.purpose_id ?? undefined, member: l.member_id ?? undefined, vd: l.value_delta === null ? undefined : -BigInt(l.value_delta) }));
const c2 = await post(B.id, { kind: 'contribution', lines: [{ account: 'cash', section: s.bank2, amount: R(2000) }, { account: 'capital_contribution', member: b, amount: -R(2000) }] });
await no('changing a contribution needs approval', /APPROVAL_REQUIRED/, async () => post(B.id, { kind: 'reversal', reverses: c2.id, reason: 'typed wrongly', lines: await negate(c2.id) }));
let pend;
await ok('changing a contribution works with all approvals', async () => {
  pend = await post(B.id, { kind: 'reversal', action: 'contribution_change', reverses: c2.id, reason: 'typed wrongly', lines: await negate(c2.id) });
  assert.equal(pend.status, 'pending');
  await assert.rejects(d.execute(B.id, pend), /APPROVAL_INVALID|APPROVAL_REQUIRED/);
  await assert.rejects(d.one(A.id, "select app.cast_vote($1,'wrong','approved',null)", [pend.approval]), /PREVIEW_CHANGED/);
  await assert.rejects(d.one(V.id, "select app.cast_vote($1,'wrong','approved',null)", [pend.approval]), /NOT_ALLOWED/);
  await d.voteAndExecute(A.id, pend);
});
await no('reverse twice', /duplicate key/, async () => { const x = await post(B.id, { kind: 'reversal', action: 'contribution_change', reverses: c2.id, reason: 'again', lines: await negate(c2.id) }); await d.voteAndExecute(A.id, x); });
await no('approval cannot be reused', /APPROVAL_INVALID/, () => post(A.id, { kind: 'withdrawal', after: undefined, before: async (c, cmd) => d.writeEntry(c, { book: P, kind: 'withdrawal', on: '2026-06-17', lines: transfer(R(1)) }, cmd, pend.approval), lines: transfer(R(1)) }));
await no('payload frozen once confirmed', /COMMAND_FROZEN/, () => d.one(B.id, "update app.commands set payload='{}' where id=$1", [pend.cmd]));
await ok('only author confirms', async () => {
  const id = await d.as(A.id, c => d.draft(c, P, A.id, 'transfer'));
  await assert.rejects(d.one(B.id, "update app.commands set status='posted' where id=$1", [id]), /ONLY_AUTHOR_CONFIRMS/);
  await assert.rejects(d.one(B.id, "update app.commands set payload='{\"x\":1}' where id=$1", [id]), /COMMAND_FROZEN/);
});
await ok('a decline can never be overridden', async () => {
  const w = await post(A.id, { kind: 'withdrawal', action: 'withdrawal', lines: [{ account: 'capital_withdrawal', member: a, amount: R(100) }, { account: 'cash', section: s.bank1, amount: -R(100) }] });
  const h = (await d.one(A.id, 'select payload_hash h from app.approvals where id=$1', [w.approval])).h;
  assert.equal((await d.one(B.id, "select app.cast_vote($1,$2,'declined',null) r", [w.approval, h])).r, 'rejected');
  await owner.query("update app.approvals set override_after = now() - interval '1 day' where id=$1", [w.approval]);
  await assert.rejects(d.one(A.id, 'select app.override_vote($1,$2,$3,null)', [w.approval, b, h]), /NOT_ALLOWED/);
  await d.one(A.id, "update app.commands set status='rejected' where id=$1", [w.cmd]);
});
await no('reversal must be exact', /REVERSAL_NOT_EXACT/, async () => { const t = await post(A.id, { kind: 'transfer', lines: transfer(R(7)) }); await post(A.id, { kind: 'reversal', reverses: t.id, reason: 'wrong', lines: transfer(-R(6)) }); });
await ok('normal reversal by author', async () => { const t = await post(A.id, { kind: 'transfer', lines: transfer(R(7)) }); await post(A.id, { kind: 'reversal', reverses: t.id, reason: 'wrong bank', lines: await negate(t.id) }); });
await ok('only author or admin accepts correction', async () => {
  const t = await post(A.id, { kind: 'transfer', lines: transfer(R(9)) }), id = uuid();
  await d.as(B.id, c => d.ins(c, 'corrections', { id, book_id: P, entry_id: t.id, action: 'archive', reason: 'duplicate' }));
  await assert.rejects(d.one(B.id, "update app.corrections set status='accepted' where id=$1", [id]), /ONLY_AUTHOR_OR_ADMIN/);
  await d.one(A.id, "update app.corrections set status='accepted' where id=$1", [id]);
});

await ok('approved withdrawal cannot be replayed', async () => {
  const w = await post(A.id, { kind: 'withdrawal', action: 'withdrawal', lines: [{ account: 'capital_withdrawal', member: a, amount: R(200) }, { account: 'cash', section: s.bank1, amount: -R(200) }] });
  await d.voteAndExecute(B.id, w);
  await assert.rejects(d.as(B.id, c => d.writeEntry(c, w, w.cmd, w.approval)), /COMMAND_CLOSED/);
});
await ok('cannot post something other than what was approved', async () => {
  const w = await post(A.id, { kind: 'withdrawal', action: 'withdrawal', lines: [{ account: 'capital_withdrawal', member: a, amount: R(10) }, { account: 'cash', section: s.bank1, amount: -R(10) }] });
  const h = (await d.one(B.id, 'select payload_hash h from app.approvals where id=$1', [w.approval])).h;
  await d.one(B.id, "select app.cast_vote($1,$2,'approved',null)", [w.approval, h]);
  for (const evil of [{ member: a, amount: R(9999) }, { member: b, amount: R(10) }])
    await assert.rejects(d.execute(B.id, { ...w, lines: [{ account: 'capital_withdrawal', ...evil }, { account: 'cash', section: s.bank1, amount: -evil.amount }] }), /NOT_WHAT_WAS_APPROVED/);
});
await no('a posted normal command cannot take more entries', /COMMAND_CLOSED/, async () => {
  const t = await post(A.id, { kind: 'transfer', lines: transfer(R(4)) });
  await d.as(A.id, c => d.writeEntry(c, { book: P, kind: 'transfer', on: '2026-06-15', lines: transfer(R(4)) }, t.cmd, null));
});
await no('opening balance cannot smuggle capital', /APPROVAL_REQUIRED|ACCOUNT_NOT_ALLOWED/, () => post(A.id, { kind: 'opening_balance', lines: [{ account: 'cash', section: s.bank1, amount: R(10) }, { account: 'capital_contribution', member: a, amount: -R(10) }] }));
await no('headline cannot exceed what moved', /HEADLINE_TOO_LARGE/, () => post(A.id, { kind: 'transfer', amount: R(999999), lines: transfer(R(1)) }));
await no('only lending partner writes off', /ONLY_LENDING_PARTNER/, () => post(A.id, { kind: 'loan_write_off', lines: [{ account: 'loan_writeoff', loan: L, amount: R(1) }, { account: 'loan_receivable', loan: L, amount: -R(1) }] }));
await no('reversal keeps its date', /REVERSAL_KEEPS_DATE/, async () => {
  const t = await post(A.id, { kind: 'transfer', lines: transfer(R(8)) });
  await post(A.id, { kind: 'reversal', on: '2026-06-17', reverses: t.id, reason: 'wrong', lines: await negate(t.id) });
});
await no('reversing a locked entry needs all', /PERIOD_LOCKED/, async () => {
  const e = (await d.all(A.id, "select id, to_char(occurred_on,'YYYY-MM-DD') d from app.entries where book_id=$1 and kind='out_of_pocket'", [P]))[0];
  await post(A.id, { kind: 'reversal', on: e.d, reverses: e.id, reason: 'wrong', lines: await negate(e.id) });
});
await no('superseding a locked value needs all', /PERIOD_LOCKED/, async () => {
  const v = (await d.all(A.id, 'select id from app.valuations where book_id=$1', [P]))[0];
  await post(A.id, { kind: 'value', after: (c, _, command_id) => d.ins(c, 'valuations', { id: uuid(), book_id: P, section_id: s.broker3, as_of: '2026-06-18', supersedes_id: v.id, value_minor: 1n, command_id }) });
});
await ok('split proposal goes stale when period changes', async () => {
  const sp = uuid();
  const pr = await post(A.id, { kind: 'profit_split', action: 'profit_split', on: '2026-06-14',
    before: async (c, command_id) => d.ins(c, 'profit_splits', { id: sp, book_id: P, command_id, from_on: '2026-06-06', to_on: '2026-06-14', basis: 'realised', method: 'equal', as_of_seq: (await c.query('select ledger_seq from app.books where id=$1', [P])).rows[0].ledger_seq, realised_minor: 0n, carried_before: 0n, carried_after: 0n, amount_minor: 0n, algorithm: 1, calculation: '{}' }),
    lines: undefined, after: (c, _, __, approval) => c.query("update app.profit_splits set status='locked', approval_id=$2 where id=$1", [sp, approval]) });
  await post(B.id, { kind: 'transfer', on: '2026-06-12', lines: transfer(R(5)) });
  await assert.rejects(d.voteAndExecute(B.id, pr), /SPLIT_STALE/);
  await d.one(A.id, "select app.cancel_approval($1,'stale')", [pr.approval]);
  await d.one(A.id, "update app.commands set status='cancelled' where id=$1", [pr.cmd]);
  await d.one(A.id, "update app.profit_splits set status='cancelled' where id=$1", [sp]);
});
await no('round ratio cannot be padded later', /RATIO_NOT_100_PERCENT/, () => d.as(A.id, async c => {
  const sd = uuid(), r = (await c.query('select id from app.deal_rounds where deal_id=$1', [DL])).rows[0].id, py = uuid();
  await d.ins(c, 'parties', { id: py, book_id: P, display_name: 'Y' });
  await d.ins(c, 'deal_sides', { id: sd, book_id: P, deal_id: DL, is_self: false, name: 'Y', party_id: py, share_ppm: 100000, position: 3 });
  await d.ins(c, 'deal_round_sides', { round_id: r, side_id: sd, book_id: P, deal_id: DL, share_ppm: 100000 });
}));
await ok('preview fingerprint is computed by the database', async () => {
  const id = await d.as(A.id, c => d.draft(c, P, A.id, 'transfer', { x: 1 }));
  const h0 = (await d.one(A.id, 'select preview_hash h from app.commands where id=$1', [id])).h;
  await d.one(A.id, "update app.commands set preview='{\"x\":2}', preview_hash=$2 where id=$1", [id, h0]);
  assert.notEqual((await d.one(A.id, 'select preview_hash h from app.commands where id=$1', [id])).h, h0);
});
await no('admin cannot archive the partnership away', /permission denied/, () => d.one(A.id, 'update app.books set archived_at=now() where id=$1', [P]));

// ---- 5. membership
await no('cannot add self', /permission denied/, () => d.one(O.id, "insert into app.book_members(book_id,user_id,role) values($1,$2,'admin')", [P, O.id]));
await no('viewer cannot self promote', /permission denied/, () => d.one(V.id, "update app.book_members set role='admin' where id=$1", [mV]));
await no('member cannot change roles', /NOT_ALLOWED/, () => d.one(B.id, "select app.set_member($1,'admin','active')", [mV]));
await no('stake: cannot remove', /MEMBER_HAS_STAKE/, () => d.one(A.id, "select app.set_member($1,'member','removed')", [b]));
await no('stake: cannot demote to viewer', /MEMBER_HAS_STAKE/, () => d.one(A.id, "select app.set_member($1,'viewer','active')", [b]));
await no('last admin stays', /LAST_ADMIN/, () => d.one(A.id, "select app.set_member($1,'member','active')", [a]));
await no('member cannot invite members', /row-level security/, () => d.as(B.id, c => d.ins(c, 'invitations', { id: uuid(), book_id: P, kind: 'member', invited_user_id: O.id })));
await no('personal book takes no members', /row-level security/, () => d.as(A.id, c => d.ins(c, 'invitations', { id: uuid(), book_id: A.book, kind: 'viewer', invited_user_id: O.id })));
await no('cannot link self as borrower', /permission denied/, () => d.one(B.id, 'update app.parties set linked_user_id=$1 where id=$2', [B.id, pd]));
await ok('open link needs inviter confirmation', async () => {
  const id = uuid(), h = sha('secret-token');
  await d.as(A.id, c => d.ins(c, 'invitations', { id, book_id: P, kind: 'member', token_hash: h }));
  assert.equal(await count(O.id, 'select 1 from app.invitations'), 0);
  assert.equal((await d.one(M.id, 'select app.accept_invitation(null,$1) r', [h])).r, 'claimed');
  assert.equal(await count(M.id, 'select 1 from app.books where id=$1', [P]), 0);
  await assert.rejects(d.one(M.id, "select app.decide_invitation($1,'confirm')", [id]), /NOT_ALLOWED/);
  await d.one(A.id, "select app.decide_invitation($1,'confirm')", [id]);
  assert.equal(await count(M.id, 'select 1 from app.books where id=$1', [P]), 1);
});
await ok('targeted invite works only for target', async () => {
  const id = uuid(); await d.as(A.id, c => d.ins(c, 'invitations', { id, book_id: P, kind: 'viewer', invited_user_id: D.id }));
  await assert.rejects(d.one(O.id, 'select app.accept_invitation($1,null)', [id]), /INVITE_INVALID/);
  await d.one(A.id, "select app.decide_invitation($1,'revoke')", [id]);
});
await ok('removing a member without stake works and cancels open approvals', async () => {
  const id = (await d.one(A.id, 'select id from app.book_members where book_id=$1 and user_id=$2', [P, M.id])).id;
  const w = await post(B.id, { kind: 'withdrawal', action: 'withdrawal', lines: [{ account: 'capital_withdrawal', member: b, amount: R(10) }, { account: 'cash', section: s.bank1, amount: -R(10) }] });
  await d.one(A.id, "select app.set_member($1,'member','removed')", [id]);
  assert.equal((await d.one(A.id, 'select status from app.approvals where id=$1', [w.approval])).status, 'cancelled');
  assert.equal(await count(M.id, 'select 1 from app.books where id=$1', [P]), 0);
});

// ---- 6. loans, disputes
await no('only lending partner declares default', /ONLY_LENDING_PARTNER/, () => d.as(A.id, c => d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: L, kind: 'default', occurred_on: '2026-06-15' })));
await no('stranger cannot report payment', /NOT_ALLOWED/, () => d.one(O.id, "select app.report_payment($1,$2,'2026-06-01',100,null,null,null,null)", [uuid(), L]));
await no('stranger cannot respond', /NOT_ALLOWED/, () => d.one(O.id, "select app.respond_to_loan($1,null,'disputed',null,null)", [L]));
await ok('stranger cannot accept agreement', async () => assert.equal((await d.one(O.id, "select app.accept_agreement($1,'\\x00','\\x00') r", [ag])).r, 'not_allowed'));
await no('funders must add up', /LOAN_INCOMPLETE/, () => d.as(B.id, async c => {
  const id = uuid();
  await d.ins(c, 'loans', { id, book_id: P, section_id: s.loans, borrower_party_id: pd, manager_member_id: b, principal_minor: 1000n, disbursed_on: '2026-06-15' });
  await d.ins(c, 'loan_funders', { id: uuid(), book_id: P, loan_id: id, is_self: true, principal_minor: 900n, interest_share_ppm: 1000000, position: 1 });
}));
await ok('disputed contribution blocks split; only raiser resolves', async () => {
  const c3 = await post(A.id, { kind: 'contribution', lines: [{ account: 'cash', section: s.bank1, amount: R(500) }, { account: 'capital_contribution', member: a, amount: -R(500) }] });
  const iss = uuid();
  await d.as(B.id, c => d.ins(c, 'issues', { id: iss, book_id: P, kind: 'disagreement', subject_kind: 'entry', subject_id: c3.id, title: 'Never arrived' }));
  assert.equal((await d.one(A.id, 'select blocks_split from app.issues where id=$1', [iss])).blocks_split, true);
  await assert.rejects(d.one(A.id, "update app.issues set status='resolved', resolution='fine' where id=$1", [iss]), /ONLY_RAISER_RESOLVES/);
  const sp = uuid();
  const pr = await post(A.id, { kind: 'profit_split', action: 'profit_split', on: '2026-06-18',
    before: async (c, command_id) => { await d.ins(c, 'profit_splits', { id: sp, book_id: P, command_id, from_on: '2026-06-06', to_on: '2026-06-18', basis: 'realised', method: 'equal', as_of_seq: (await c.query('select ledger_seq from app.books where id=$1', [P])).rows[0].ledger_seq, realised_minor: 0n, carried_before: 0n, carried_after: 0n, amount_minor: 0n, algorithm: 1, calculation: '{}' }); },
    lines: undefined, after: (c, _, __, approval) => c.query("update app.profit_splits set status='locked', approval_id=$2 where id=$1", [sp, approval]) });
  await assert.rejects(d.voteAndExecute(B.id, pr), /CONTRIBUTION_DISPUTED/);
  await d.one(B.id, "update app.issues set status='resolved', resolution='found it' where id=$1", [iss]);
  await d.voteAndExecute(B.id, pr);
  assert.equal((await d.one(A.id, 'select status from app.profit_splits where id=$1', [sp])).status, 'locked');
});
await ok('contribution acknowledgement', async () => {
  await d.as(B.id, c => d.ins(c, 'entry_acks', { book_id: P, entry_id: contribution.id, member_id: b }));
  await assert.rejects(d.as(A.id, c => d.ins(c, 'entry_acks', { book_id: P, entry_id: contribution.id, member_id: b })), /row-level security|duplicate/);
});
await no('history import cannot become a posting', /HISTORY_CANNOT_POST/, () => d.as(A.id, async c => {
  const i = uuid(); await d.ins(c, 'imports', { id: i, book_id: P, mode: 'history' });
  const cmd = await d.draft(c, P, A.id, 'transfer');
  await d.ins(c, 'import_rows', { id: uuid(), book_id: P, import_id: i, row_no: 1, raw: '{}', occurred_on: '2024-01-01', command_id: cmd });
}));
await no('notify strangers', /NOT_ALLOWED/, () => d.one(O.id, "select app.notify($1,$2,'x','{}','/x',null,'{email}',2::smallint)", [A.id, P]));
await no('notify open redirect', /check constraint/, () => d.one(A.id, "select app.notify($1,$2,'x','{}','//evil.example',null,'{}',2::smallint)", [B.id, P]));
await no('shared account balance cannot be stored', /check constraint/, () => d.as(A.id, c => d.ins(c, 'checks', { id: uuid(), book_id: P, section_id: s.bank1, method: 'whole_account', as_of: '2026-06-15', as_of_seq: 1, actual_minor: 4000000n, result: 'match' })));

// ---- 7. value ordering
await ok('correcting a value keeps a later deposit', async () => {
  const v1 = uuid(), val = (id, value, sup) => post(A.id, { kind: 'value', on: '2026-06-19', after: (c, _, command_id) => d.ins(c, 'valuations', { id, book_id: P, section_id: s.silver, as_of: '2026-06-19', value_minor: value, supersedes_id: sup, command_id }) });
  await val(v1, R(11000));
  await post(A.id, { kind: 'asset_deposit', on: '2026-06-19', lines: [{ account: 'asset_cost', section: s.silver, amount: R(5000), vd: R(5000) }, { account: 'cash', section: s.bank1, amount: -R(5000) }] });
  await val(uuid(), R(12000), v1);
  const v = (await d.all(A.id, 'select * from app.section_values($1) where section_id=$2', [P, s.silver]))[0];
  assert.equal(BigInt(v.est_value), R(17000)); assert.equal(BigInt(v.cost), R(15000)); assert.equal(BigInt(v.deposited), R(15000));
});

// ---- 8. context, concurrency, idempotency
await ok('no identity leaks through the pool', async () => {
  await d.as(A.id, c => c.query('select 1'));
  for (let i = 0; i < 30; i++) assert.equal((await d.app.query('select count(*) from app.books')).rows[0].count, '0');
});
await ok('40 racing spends: reserve never below zero', async () => {
  const bal = BigInt((await d.one(A.id, "select sum(amount_minor) v from app.entry_lines where purpose_id=$1", [p.ipo])).v);
  const each = R(1000), fit = Number(bal / each);
  const r = await Promise.allSettled(Array.from({ length: 40 }, (_, i) => post(i % 2 ? A.id : B.id, { kind: 'purpose_change', on: '2026-06-20', lines: [{ account: 'cash', section: s.bank1, purpose: p.ipo, amount: -each }, { account: 'cash', section: s.bank1, amount: each }] })));
  assert.equal(r.filter(x => x.status === 'fulfilled').length, fit);
  for (const x of r.filter(x => x.status === 'rejected')) assert.match(x.reason.message, /PURPOSE_INSUFFICIENT/);
});
await ok('mixed concurrent writes: no deadlock', async () => {
  const r = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => i % 3 === 0
    ? post(A.id, { kind: 'transfer', on: '2026-06-20', lines: transfer(R(1)) })
    : i % 3 === 1 ? d.one(A.id, 'update app.sections set sort_order=$1 where id=$2', [i, s.bank2])
      : post(B.id, { kind: 'other_income', on: '2026-06-20', lines: cashLines(R(2)) })));
  assert.deepEqual(r.filter(x => x.status === 'rejected').map(x => x.reason.message), []);
});
await ok('retry cannot post twice', async () => {
  const cmd = uuid(), go = () => post(A.id, { cmd, kind: 'transfer', on: '2026-06-20', lines: transfer(R(3)) });
  const r = await Promise.allSettled([go(), go(), go()]);
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
});
await ok('fingerprint at a watermark survives new writes', async () => {
  const w = (await owner.query('select ledger_seq from app.books where id=$1', [P])).rows[0].ledger_seq;
  const f = async () => (await owner.query('select app.ledger_fingerprint($1,$2) f', [P, w])).rows[0].f;
  const before = await f(); await post(A.id, { kind: 'transfer', on: '2026-06-21', lines: transfer(R(11)) });
  assert.equal(await f(), before);
});

// ---- 9. structural
await ok('every table has RLS', async () => assert.deepEqual((await owner.query("select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and not relrowsecurity")).rows, []));
await ok('every definer function pins search_path', async () => assert.deepEqual((await owner.query("select proname from pg_proc where pronamespace='app'::regnamespace and prosecdef and coalesce(array_to_string(proconfig,','),'') not like 'search_path=%'")).rows, []));
await ok('no function is public', async () => assert.deepEqual((await owner.query("select proname from pg_proc p where pronamespace='app'::regnamespace and (proacl is null or exists(select 1 from aclexplode(proacl) where grantee=0))")).rows, []));
await ok('roles cannot bypass RLS', async () => assert.deepEqual((await owner.query("select rolname from pg_roles where rolname in ('wm_app','wm_auth','wm_jobs') and (rolbypassrls or rolsuper)")).rows, []));
await ok('app has no delete on book records', async () => {
  const r = (await owner.query("select table_name from information_schema.role_table_grants where grantee='wm_app' and privilege_type='DELETE' order by 1")).rows.map(x => x.table_name);
  assert.deepEqual(r, ['ai_sessions', 'push_subscriptions']);
});
await ok('integrity clean', async () => assert.deepEqual((await owner.query('select * from app.integrity_problems()')).rows, []));
await ok('audit tampering detected', async () => {
  await owner.query('begin');
  await owner.query('alter table app.audit_events disable trigger a_permanent');
  await owner.query("update app.audit_events set reason='quietly changed' where id=(select min(id)+3 from app.audit_events)");
  assert.ok((await owner.query('select * from app.audit_broken()')).rows.length > 0);
  await owner.query('rollback');
});

// ---- 10. deletion
await no('last admin cannot delete account', /LAST_ADMIN/, () => d.one(A.id, 'select app.request_deletion()'));
await ok('account deletion keeps shared, removes personal', async () => {
  const bank = uuid(), loans = uuid(), party = uuid(), loan = uuid(), head = uuid();
  await d.as(D.id, async c => {
    await c.query("update app.books set start_date='2026-01-01' where id=$1", [D.book]);
    await d.ins(c, 'headings', { id: head, book_id: D.book, name: 'Mine' });
    await d.ins(c, 'sections', { id: bank, book_id: D.book, heading_id: head, type: 'bank', name: 'My bank', currency: 'INR' });
    await d.ins(c, 'sections', { id: loans, book_id: D.book, type: 'loans', name: 'My lending', currency: 'INR' });
    await d.ins(c, 'parties', { id: party, book_id: D.book, display_name: 'Outsider' });
  });
  const me = (await d.one(D.id, 'select id from app.book_members where book_id=$1', [D.book])).id;
  await d.post(D.id, { book: D.book, kind: 'contribution', on: '2026-02-01', lines: [{ account: 'cash', section: bank, amount: R(500) }, { account: 'capital_contribution', member: me, amount: -R(500) }] });
  await d.post(D.id, { book: D.book, kind: 'loan_disbursed', on: '2026-02-02',
    before: async c => {
      await d.ins(c, 'loans', { id: loan, book_id: D.book, section_id: loans, borrower_party_id: party, manager_member_id: me, principal_minor: R(100), disbursed_on: '2026-02-02' });
      await d.ins(c, 'loan_terms', { loan_id: loan, version: 1, book_id: D.book, effective_on: '2026-02-02', base_principal_minor: R(100), interest_basis: 'none', style: 'free_form' });
      await d.ins(c, 'loan_funders', { id: uuid(), book_id: D.book, loan_id: loan, is_self: true, principal_minor: R(100), interest_share_ppm: 1000000, position: 1 });
    },
    lines: [{ account: 'loan_receivable', loan, amount: R(100) }, { account: 'cash', section: bank, amount: -R(100) }],
    after: (c, entry_id) => d.ins(c, 'loan_events', { id: uuid(), book_id: D.book, loan_id: loan, kind: 'disbursed', occurred_on: '2026-02-02', principal_minor: R(100), entry_id }) });
  await d.join(D.id, D.book, O.id, 'borrower', party);
  const w = await d.post(D.id, { book: D.book, kind: 'withdrawal', action: 'withdrawal', on: '2026-02-03', lines: [{ account: 'capital_withdrawal', member: me, amount: R(50) }, { account: 'cash', section: bank, amount: -R(50) }] });
  assert.ok(w.id, 'sole owner approves immediately');
  await d.one(D.id, 'select app.request_deletion()');
  await owner.query("update app.profiles set delete_after = now() - interval '1 second' where user_id=$1", [D.id]);
  await d.jobs.query('select app.finish_deletion($1)', [D.id]);
  const n = async t => Number((await owner.query(`select count(*) from app.${t} where book_id=$1`, [D.book])).rows[0].count);
  assert.equal(await n('entries'), 1); assert.equal(await n('headings'), 0);
  const j = JSON.stringify(await d.all(O.id, 'select app.my_borrowed_loans()'));
  assert.ok(j.includes('Borrower D') && j.includes('10000'), 'other person keeps the loan and the name');
  const pr = (await owner.query('select * from app.profiles where user_id=$1', [D.id])).rows[0];
  assert.equal(pr.email, null); assert.equal(pr.phone_e164, null); assert.equal(pr.full_name, 'Borrower D');
  assert.equal((await owner.query('select * from auth.users where id=$1', [D.id])).rowCount, 0);
  assert.ok(await count(A.id, 'select 1 from app.loan_reports where book_id=$1', [P]) >= 1, 'partnership history intact');
  assert.deepEqual((await owner.query('select * from app.integrity_problems()')).rows, []);
});

await ok('expired open link cannot be confirmed', async () => {
  const id = uuid(), h = sha('another-token');
  await d.as(A.id, c => d.ins(c, 'invitations', { id, book_id: P, kind: 'viewer', token_hash: h }));
  await d.one(O.id, 'select app.accept_invitation(null,$1) r', [h]);
  await owner.query("update app.invitations set expires_at = now() - interval '1 second' where id=$1", [id]);
  await assert.rejects(d.one(A.id, "select app.decide_invitation($1,'confirm')", [id]), /INVITE_INVALID/);
});
await ok('account waiting for deletion is read-only, and can come back', async () => {
  await d.one(B.id, 'select app.request_deletion()');
  await assert.rejects(post(B.id, { kind: 'transfer', lines: transfer(R(2)) }), /NOT_ALLOWED|row-level security/);
  assert.ok(await count(B.id, 'select 1 from app.entries where book_id=$1', [P]) > 5);
  await d.one(B.id, 'select app.cancel_deletion()');
  await post(B.id, { kind: 'transfer', on: '2026-06-22', lines: transfer(R(2)) });
});
await ok('system issue can be auto-closed, a dispute cannot', async () => {
  const sys = uuid(), dis = uuid();
  await d.as(A.id, async c => {
    await d.ins(c, 'issues', { id: sys, book_id: P, kind: 'stale_value', title: 'Old value', dedupe_key: 'stale:x' });
    await d.ins(c, 'issues', { id: dis, book_id: P, kind: 'disagreement', title: 'No', dedupe_key: 'dispute:x' });
  });
  await d.jobs.query("update app.issues set status='resolved', resolution='auto' where id = any($1)", [[sys, dis]]);
  assert.equal((await d.one(A.id, 'select status from app.issues where id=$1', [sys])).status, 'resolved');
  assert.equal((await d.one(A.id, 'select status from app.issues where id=$1', [dis])).status, 'open');
});
await ok('daily tidy removes only abandoned sign-ups', async () => {
  const old = (await d.auth.query("insert into auth.users (name,email,\"emailVerified\",\"createdAt\") values ('x','old@example.test',false, now() - interval '2 days') returning id")).rows[0].id;
  const recent = (await d.auth.query("insert into auth.users (name,email,\"emailVerified\") values ('y','new@example.test',false) returning id")).rows[0].id;
  assert.equal((await d.jobs.query('select app.tidy_sign_in() n')).rows[0].n, 1);
  assert.equal((await owner.query('select 1 from auth.users where id = any($1)', [[old, recent, A.id]])).rowCount, 2);
});
await ok('a book with a chosen id cannot read a person\'s history', async () => {
  await d.as(B.id, c => d.ins(c, 'real_accounts', { id: uuid(), label: 'Private salary account', holder_name: 'Partner B', currency: 'INR' }));
  await d.one(O.id, "select app.create_partnership($1,'Trap','INR','Asia/Kolkata')", [B.id]);   // id = victim's user id
  const seen = await d.all(O.id, 'select table_name from app.audit_events where chain_id=$1', [B.id]);
  assert.deepEqual([...new Set(seen.map(r => r.table_name))], ['books', 'book_members'].filter(t => seen.some(r => r.table_name === t)));
  assert.ok(!seen.some(r => ['real_accounts', 'profiles', 'payment_methods'].includes(r.table_name)));
  assert.equal(await count(B.id, "select 1 from app.audit_events where table_name='books' and chain_id=$1", [B.id]), 0);
});
await no('transfer cannot create income', /ACCOUNT_NOT_ALLOWED/, () => post(A.id, { on: '2026-06-22', kind: 'transfer', lines: cashLines(R(50)) }));
await no('principal cannot become income as a transfer', /ACCOUNT_NOT_ALLOWED/, () => post(A.id, { on: '2026-06-22', kind: 'transfer', lines: [{ account: 'cash', section: s.bank1, amount: R(50) }, { account: 'interest_income', loan: L, amount: -R(50) }] }));
await no('profit cannot become my capital', /APPROVAL_REQUIRED|ACCOUNT_NOT_ALLOWED/, () => post(A.id, { on: '2026-06-22', kind: 'contribution', lines: [{ account: 'other_income', amount: R(50) }, { account: 'capital_contribution', member: a, amount: -R(50) }] }));
await no('held money cannot become my capital', /APPROVAL_REQUIRED/, async () => {
  const sd = (await d.all(A.id, 'select id from app.deal_sides where deal_id=$1 and not is_self', [DL]))[0].id;
  await post(A.id, { on: '2026-06-22', kind: 'deal_transfer', lines: [{ account: 'held_for_side', deal: DL, side: sd, amount: R(50) }, { account: 'capital_contribution', member: a, amount: -R(50) }] });
});
await no("another member's dues cannot become my capital", /APPROVAL_REQUIRED/, () => post(A.id, { on: '2026-06-22', kind: 'reimbursement', lines: [{ account: 'member_payable', member: b, amount: R(50) }, { account: 'capital_contribution', member: a, amount: -R(50) }] }));
await no('held money cannot be relabelled free', /HELD_MONEY/, async () => {
  const sd = (await d.all(A.id, 'select id from app.deal_sides where deal_id=$1 and not is_self', [DL]))[0].id;
  await post(A.id, { on: '2026-06-22', kind: 'deal_transfer', lines: [{ account: 'cash', section: s.bank1, purpose: p.held, amount: R(70) }, { account: 'held_for_side', deal: DL, side: sd, amount: -R(70) }] });
  await post(A.id, { on: '2026-06-22', kind: 'purpose_change', lines: [{ account: 'cash', section: s.bank1, purpose: p.held, amount: -R(70) }, { account: 'cash', section: s.bank1, amount: R(70) }] });
});
await no('replacement needs the original undone', /REPLACES_LIVE_ENTRY/, async () => {
  const t = await post(A.id, { on: '2026-06-22', kind: 'transfer', lines: transfer(R(3)) });
  await post(A.id, { on: '2026-06-22', kind: 'transfer', replaces: t.id, lines: transfer(R(4)) });
});
await ok('only the author cancels a draft', async () => {
  const id = await d.as(A.id, c => d.draft(c, P, A.id, 'transfer'));
  await assert.rejects(d.one(B.id, "update app.commands set status='cancelled' where id=$1", [id]), /ONLY_AUTHOR_CONFIRMS/);
});
await no('allocation without a locked split', /SPLIT_NOT_LOCKED/, async () => {
  const x = await post(A.id, { kind: 'profit_split', action: 'profit_split', on: '2026-06-22', lines: [{ account: 'profit_allocated', amount: R(10) }, { account: 'capital_allocation', member: a, amount: -R(10) }] });
  await d.voteAndExecute(B.id, x);
});
console.log(`database: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log(' x', f);
await d.end(); await owner.end();
if (fails.length) process.exitCode = 1;
```

## `paths.test.mjs`

Co-funding, moves, amendments, payouts, jobs, purge and masking.

```js
// file: paths.test.mjs
// Paths the attack suite does not walk: co-funding, moves, amendments, payouts, mirrors, jobs, full purge, full masking.
import { story } from './story.mjs';
import { uuid, sha, R } from './driver.mjs';
import * as E from './engine.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const S = await story({ print: false });
const { owner, d, A, B, D, X, P, a, b, s, p, L, DL, RD } = S;
let pass = 0; const fails = [];
const ok = async (name, fn) => { try { await fn(); pass++; } catch (e) { fails.push(`${name} :: ${String(e.message).slice(0, 240)} ${e.detail ?? ''}`); } };
const cash = (amount, purpose, section = s.bank1) => ({ account: 'cash', section, purpose, amount });
const post = (u, o) => d.post(u, { book: P, on: '2026-06-20', ...o });
const tot = () => d.one(A.id, 'select * from app.book_totals($1)', [P]);
const neg = async id => (await d.all(A.id, 'select * from app.entry_lines where entry_id=$1', [id])).map(l => ({ account: l.account, amount: -BigInt(l.amount_minor), section: l.section_id ?? undefined, purpose: l.purpose_id ?? undefined, member: l.member_id ?? undefined, loan: l.loan_id ?? undefined, vd: l.value_delta === null ? undefined : -BigInt(l.value_delta) }));
const F = await d.person('funder_f', 'Funder F');

await ok('co-funded loan: 6,000 + 4,000, 60:40, payment, pay funder, projection, linked draft', async () => {
  const pb = uuid(), pf = uuid(), loan = uuid(), self = uuid(), fun = uuid();
  let held;
  await d.as(A.id, async c => {
    await d.ins(c, 'parties', { id: pb, book_id: P, display_name: 'Borrower E' });
    await d.ins(c, 'parties', { id: pf, book_id: P, display_name: 'Funder F' });
    held = await d.ins(c, 'purposes', { id: uuid(), book_id: P, kind: 'held', name: 'Held for Funder F', held_key: `funder:${fun}` });
  });
  await post(A.id, { kind: 'loan_disbursed',
    before: async c => {
      await d.ins(c, 'loans', { id: loan, book_id: P, section_id: s.loans, borrower_party_id: pb, manager_member_id: a, principal_minor: R(10000), disbursed_on: '2026-06-20' });
      await d.ins(c, 'loan_terms', { loan_id: loan, version: 1, book_id: P, effective_on: '2026-06-20', base_principal_minor: R(10000), interest_basis: 'percent_month', rate_ppm: 20000, style: 'free_form' });
      await d.ins(c, 'loan_funders', { id: self, book_id: P, loan_id: loan, is_self: true, principal_minor: R(6000), interest_share_ppm: 600000, position: 1 });
      await d.ins(c, 'loan_funders', { id: fun, book_id: P, loan_id: loan, is_self: false, party_id: pf, principal_minor: R(4000), interest_share_ppm: 400000, position: 2 });
    },
    lines: [{ account: 'loan_receivable', loan, amount: R(10000) }, cash(R(4000)), cash(-R(10000)), { account: 'funder_at_risk', loan, funder: fun, amount: -R(4000) }],
    after: (c, entry_id) => d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: loan, kind: 'disbursed', occurred_on: '2026-06-20', principal_minor: R(10000), entry_id }) });
  const before = await tot();
  const [me, him] = E.sharePayment([{ id: self, atRisk: R(6000), sharePpm: 600000 }, { id: fun, atRisk: R(4000), sharePpm: 400000 }], R(1000), R(200));
  await post(A.id, { kind: 'loan_payment',
    lines: [cash(me.principal + me.interest), cash(him.principal + him.interest, held), { account: 'loan_receivable', loan, amount: -R(1000) }, { account: 'interest_income', loan, amount: -me.interest },
      { account: 'funder_payable', loan, funder: fun, amount: -(him.principal + him.interest) }, { account: 'funder_at_risk', loan, funder: fun, amount: him.principal }],
    after: (c, entry_id) => d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: loan, kind: 'payment', occurred_on: '2026-06-20', principal_minor: R(1000), interest_minor: R(200), entry_id }) });
  const t = await tot();
  assert.equal(BigInt(t.realised) - BigInt(before.realised), R(120)); assert.equal(BigInt(t.held_for_others), R(480));
  await d.join(A.id, P, F.id, 'co_investor', pf);
  const view = (await d.all(F.id, 'select app.my_shared_loans() j'))[0].j;
  assert.equal(view.stillLent, String(R(3600))); assert.equal(view.dueToMe, String(R(480)));
  await d.one(F.id, 'select app.connect_party_book($1,$2)', [pf, F.book]);
  const cid = uuid();
  assert.equal((await d.one(A.id, "select app.offer_linked_draft($1,$2,'linked.loan_share','{\"amountMinor\":\"48000\"}','pay1') r", [pf, cid])).r, true);
  assert.equal((await d.one(F.id, 'select status from app.commands where id=$1', [cid])).status, 'draft');
  await post(A.id, { kind: 'loan_funder_paid', lines: [{ account: 'funder_payable', loan, funder: fun, amount: R(480) }, cash(-R(480), held)] });
  await d.as(A.id, async c => { await d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: loan, kind: 'funder_paid', occurred_on: '2026-06-20', principal_minor: R(480) }); });
  await post(A.id, { kind: 'loan_write_off', lines: [{ account: 'loan_writeoff', loan, amount: R(600) }, { account: 'funder_at_risk', loan, funder: fun, amount: R(400) }, { account: 'loan_receivable', loan, amount: -R(1000) }],
    after: (c, entry_id) => d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: loan, kind: 'write_off', occurred_on: '2026-06-20', principal_minor: R(1000), entry_id }) });
  await post(A.id, { kind: 'loan_recovery', lines: [cash(R(300)), cash(R(200), held), { account: 'loan_writeoff', loan, amount: -R(300) }, { account: 'funder_payable', loan, funder: fun, amount: -R(200) }],
    after: (c, entry_id) => d.ins(c, 'loan_events', { id: uuid(), book_id: P, loan_id: loan, kind: 'recovery', occurred_on: '2026-06-20', principal_minor: R(500), entry_id }) });
});

await ok('section move between two books after approval', async () => {
  const src = uuid(), dst = uuid();
  const me = (await d.one(A.id, 'select id from app.book_members where book_id=$1', [A.book])).id;
  await d.as(A.id, async c => {
    await c.query("update app.books set start_date='2026-01-01' where id=$1", [A.book]);
    await d.ins(c, 'sections', { id: src, book_id: A.book, type: 'investment', name: 'Crypto — Exchange 1', currency: 'INR' });
    await d.ins(c, 'sections', { id: dst, book_id: P, type: 'investment', name: 'Crypto — Exchange 1', currency: 'INR' });
  });
  await d.post(A.id, { book: A.book, kind: 'contribution', on: '2026-02-01', lines: [{ account: 'asset_cost', section: src, amount: R(1000), vd: R(1000) }, { account: 'capital_contribution', member: me, amount: -R(1000) }] });
  const inP = await post(A.id, { kind: 'section_move', action: 'section_move', lines: [{ account: 'asset_cost', section: dst, amount: R(1300), vd: R(1300) }, { account: 'capital_contribution', member: a, amount: -R(1300) }] });
  const h = (await d.one(B.id, 'select payload_hash h from app.approvals where id=$1', [inP.approval])).h;
  await d.one(B.id, "select app.cast_vote($1,$2,'approved',null)", [inP.approval, h]);
  await d.execute(A.id, inP);
  const out = await d.post(A.id, { book: A.book, kind: 'section_move', action: 'section_move', on: '2026-06-20', lines: [{ account: 'capital_withdrawal', member: me, amount: R(1300) }, { account: 'asset_cost', section: src, amount: -R(1000), vd: -R(1300) }, { account: 'investment_gain', section: src, amount: -R(300) }] });
  assert.ok(out.id);
  assert.equal(BigInt((await d.one(A.id, 'select * from app.book_totals($1)', [A.book])).total_value), 0n);
});

await ok('amend a withdrawal in one approved command', async () => {
  const w = await post(A.id, { kind: 'withdrawal', action: 'withdrawal', lines: [{ account: 'capital_withdrawal', member: a, amount: R(500) }, cash(-R(500))] });
  const wid = await d.voteAndExecute(B.id, w);
  const back = await neg(wid), fixed = [{ account: 'capital_withdrawal', member: a, amount: R(450) }, cash(-R(450))];
  const eff = (kind, ls) => ls.map(l => ({ kind, occurred_on: '2026-06-20', account: l.account, amount_minor: l.amount, section_id: l.section, purpose_id: l.purpose, member_id: l.member }));
  const pend = await d.as(A.id, async c => {
    await c.query('select app.lock_book($1)', [P]);
    const cmd = await d.draft(c, P, A.id, 'entry.amend', {}, uuid(), { effects: [...eff('reversal', back), ...eff('withdrawal', fixed)] });
    await c.query("update app.commands set status='needs_approval' where id=$1", [cmd]);
    return { cmd, approval: (await c.query("select * from app.create_approval($1,'contribution_change',false,'typo')", [cmd])).rows[0].approval_id };
  });
  const h = (await d.one(B.id, 'select payload_hash h from app.approvals where id=$1', [pend.approval])).h;
  await d.one(B.id, "select app.cast_vote($1,$2,'approved',null)", [pend.approval, h]);
  await d.as(B.id, async c => {
    await c.query('select app.lock_book($1)', [P]);
    await d.writeEntry(c, { book: P, kind: 'reversal', on: '2026-06-20', reverses: wid, reason: 'typo', lines: back }, pend.cmd, pend.approval);
    await d.writeEntry(c, { book: P, kind: 'withdrawal', on: '2026-06-20', replaces: wid, lines: fixed }, pend.cmd, pend.approval);
    await c.query("update app.commands set status='posted' where id=$1", [pend.cmd]);
  });
});

await ok('an approved command cannot be closed without posting its effects', async () => {
  const w = await post(A.id, { kind: 'withdrawal', action: 'withdrawal', lines: [{ account: 'capital_withdrawal', member: a, amount: R(10) }, cash(-R(10))] });
  const h = (await d.one(B.id, 'select payload_hash h from app.approvals where id=$1', [w.approval])).h;
  await d.one(B.id, "select app.cast_vote($1,$2,'approved',null)", [w.approval, h]);
  await assert.rejects(d.one(B.id, "update app.commands set status='posted' where id=$1", [w.cmd]), /NOT_WHAT_WAS_APPROVED/);
  await assert.rejects(d.as(B.id, async c => { await d.writeEntry(c, { book: P, kind: 'transfer', on: '2026-06-20', lines: [cash(-R(1)), cash(R(1), undefined, s.bank2)] }, w.cmd, null); await c.query("update app.commands set status='posted' where id=$1", [w.cmd]); }), /NOT_WHAT_WAS_APPROVED/);
});

await ok('approved effects bind value changes too', async () => {
  const dst = uuid(); await d.as(A.id, c => d.ins(c, 'sections', { id: dst, book_id: P, type: 'other', name: 'Other', currency: 'INR' }));
  const good = [{ account: 'asset_cost', section: dst, amount: R(100), vd: R(100) }, { account: 'capital_contribution', member: a, amount: -R(100) }];
  const m = await post(A.id, { kind: 'section_move', action: 'section_move', lines: good });
  const h = (await d.one(B.id, 'select payload_hash h from app.approvals where id=$1', [m.approval])).h;
  await d.one(B.id, "select app.cast_vote($1,$2,'approved',null)", [m.approval, h]);
  await assert.rejects(d.execute(B.id, { ...m, lines: [{ ...good[0], vd: R(999999) }, good[1]] }), /NOT_WHAT_WAS_APPROVED/);
});

await ok('payout and reimbursement', async () => {
  const r = await post(A.id, { kind: 'payout', action: 'payout', lines: [{ account: 'capital_payout', member: b, amount: R(1000) }, cash(-R(1000))] });
  await d.voteAndExecute(B.id, r);
  await post(A.id, { kind: 'reimbursement', lines: [{ account: 'member_payable', member: b, amount: R(300) }, cash(-R(300))] });
  const c = (await d.all(A.id, 'select * from app.member_capital($1)', [P])).find(x => x.member_id === b);
  assert.equal(BigInt(c.owed_to_member), 0n); assert.equal(BigInt(c.paid_out), R(1000));
});

await ok('second split from the units checkpoint: late joiner money excluded', async () => {
  await post(B.id, { kind: 'other_income', on: '2026-06-08', lines: [cash(R(1600)), { account: 'other_income', amount: -R(1600) }] });
  const sh = await d.all(A.id, 'select member_id, units_after from app.profit_split_shares where split_id=$1', [S.SP]);
  const lockSeq = Number((await d.one(A.id, "select seq from app.entries where book_id=$1 and kind='profit_split'", [P])).seq);
  const units = new Map(sh.map(x => [x.member_id, BigInt(x.units_after.split('.')[0]) * E.SCALE]));
  const u = E.replayUnits({ members: [a, b], ...(await S.replayInput()), to: '2026-06-08', checkpoint: { to: S.to, seq: lockSeq, units } });
  const t = await d.one(A.id, "select * from app.book_totals($1,'2026-06-08')", [P]);
  assert.equal(u.pool, BigInt(t.total_value));
  assert.ok(u.gains[0] > R(1093.75) && u.gains[1] > R(1406.25));
  assert.equal(E.sum(u.gains), u.pool - E.sum(u.capital));
});

await ok('deal loss in a second round', async () => {
  const r = uuid(), app = uuid();
  const [us, them] = (await d.all(A.id, 'select id from app.deal_sides where deal_id=$1 order by position', [DL])).map(x => x.id);
  const acct = (await d.all(A.id, 'select id from app.deal_accounts where deal_id=$1 limit 1', [DL]))[0].id;
  await d.as(A.id, async c => {
    await d.ins(c, 'deal_rounds', { id: r, book_id: P, deal_id: DL, name: 'Losing IPO', opened_on: '2026-06-20' });
    for (const side of [us, them]) await d.ins(c, 'deal_round_sides', { round_id: r, side_id: side, book_id: P, deal_id: DL, share_ppm: 500000 });
  });
  await post(A.id, { kind: 'deal_block', before: c => d.ins(c, 'deal_applications', { id: app, book_id: P, deal_id: DL, round_id: r, deal_account_id: acct, applying_side_id: us, funded_by: '{}', amount_minor: R(15000), applied_on: '2026-06-20' }),
    lines: [{ account: 'ipo_blocked', deal: DL, round: r, application: app, amount: R(15000) }, cash(-R(15000))] });
  await post(A.id, { kind: 'deal_allot', lines: [{ account: 'ipo_shares', deal: DL, round: r, application: app, amount: R(15000) }, { account: 'ipo_blocked', deal: DL, round: r, application: app, amount: -R(15000) }] });
  await post(A.id, { kind: 'deal_sale', lines: [cash(R(14000)), { account: 'ipo_shares', deal: DL, round: r, application: app, amount: -R(15000) }, { account: 'deal_pending', deal: DL, round: r, amount: R(1000) }] });
  const o = E.dealOutcome([{ id: us, sharePpm: 500000, collected: -R(1000) }, { id: them, sharePpm: 500000, collected: 0n }]);
  const before = await tot();
  await post(A.id, { kind: 'deal_finalise', lines: [{ account: 'deal_pending', deal: DL, round: r, amount: -R(1000) }, { account: 'deal_profit', deal: DL, round: r, amount: -o[0].share }, { account: 'deal_settlement', deal: DL, side: them, amount: -o[1].balance }] });
  const t = await tot();
  assert.equal(BigInt(t.realised) - BigInt(before.realised), -R(500));
  assert.equal(BigInt(t.owed_to_us), R(500));
});

await ok('deal response by the other side', async () => { await d.one(X.id, "select app.respond_to_deal($1,$2,'disputed','check the charges')", [DL, RD]); });
await ok('borrower response, report rejection and withdrawal', async () => {
  await d.one(D.id, "select app.respond_to_loan($1,null,'balance_confirmed',0,null)", [L]);
  const r1 = uuid(), r2 = uuid();
  for (const r of [r1, r2]) await d.one(D.id, "select app.report_payment($1,$2,'2026-06-20',100,null,null,null,null)", [r, L]);
  await d.one(A.id, "update app.loan_reports set status='rejected', decision_note='not received' where id=$1", [r1]);
  await d.one(D.id, 'select app.withdraw_report($1)', [r2]);
});
await ok('files: proof, avatar, agreement PDF', async () => {
  const f = { proof: uuid(), av: uuid(), pdf: uuid() };
  const row = (id, purpose, mime = 'image/webp') => ({ id, purpose, object_key: 'k/' + id, mime, bytes: 10, sha256: sha(id) });
  await d.as(D.id, async c => { await d.ins(c, 'files', { ...row(f.proof, 'payment_proof'), owner_id: D.id }); await d.ins(c, 'files', { ...row(f.pdf, 'agreement', 'application/pdf'), owner_id: D.id }); });
  await d.as(B.id, async c => { await d.ins(c, 'files', { ...row(f.av, 'avatar'), owner_id: B.id }); await c.query('update app.profiles set avatar_file_id=$1 where user_id=$2', [f.av, B.id]); });
  await d.one(D.id, "select app.report_payment($1,$2,'2026-06-20',100,null,null,$3,null)", [uuid(), L, f.proof]);
  await d.one(D.id, 'select app.attach_agreement_pdf($1,$2)', [S.ag, f.pdf]);
  const can = async (u, id) => (await d.all(u, 'select * from app.file_for_reader($1)', [id])).length;
  assert.deepEqual([await can(A.id, f.proof), await can(X.id, f.proof), await can(B.id, f.pdf), await can(D.id, f.pdf), await can(X.id, f.pdf), await can(X.id, f.av)], [1, 0, 1, 1, 0, 1]);
});
await ok('trust info', async () => {
  await d.one(D.id, 'update app.profiles set trust_visible=true where user_id=$1', [D.id]);
  const t = (await d.one(A.id, 'select app.public_profile($1) p', [D.id])).p.trust;
  assert.equal(Number(t.dueLoans), 1); assert.equal(Number(t.onTimeLoans), 1);
});
await ok('split choice', async () => { await d.one(B.id, "select app.set_split_choice($1,'withdraw')", [S.SP]); });
await ok('username "deleted_" is reserved', async () => { await assert.rejects(d.one(B.id, "update app.profiles set username='deleted_abc' where user_id=$1", [B.id]), /check constraint/); });

await ok('every job write works', async () => {
  const j = d.jobs;
  const run = (await j.query("insert into app.job_runs(job) values('morning') returning id")).rows[0].id;
  await j.query("update app.loans set next_due_on='2026-07-01' where id=$1", [L]);
  await j.query('update app.approval_votes set last_reminded_at=now() where decision=$1', ['pending']);
  await j.query("update app.invitations set status='expired' where status in ('pending','claimed') and expires_at<=now()");
  await j.query("insert into app.issues(book_id,kind,title,dedupe_key) values($1,'stale_value','Old','stale:t') on conflict do nothing", [P]);
  await j.query("select app.notify($1,$2,'loan.due_soon','{}','/loans','k1','{email,push}',2::smallint)", [D.id, P]);
  const got = await j.query("update app.outbox set status='sending', locked_until=now()+interval '2 minutes' where id in (select id from app.outbox where status='pending' for update skip locked) returning id");
  assert.equal(got.rowCount, 2);
  assert.equal((await j.query("select app.use_quota('email','all',1,450) r")).rows[0].r, true);
  assert.ok(Array.isArray((await j.query('select * from app.balances($1)', [P])).rows) && (await j.query('select * from app.balances($1)', [P])).rowCount > 0);
  assert.equal((await j.query('select * from app.integrity_problems()')).rowCount, 0);
  await j.query("update app.job_runs set status='ok', finished_at=now() where id=$1", [run]);
  await j.query("delete from app.rate_counters where window_start < now()");
});
await ok('auth rate-limit keys (IP addresses) are tidied', async () => {
  await d.auth.query("insert into auth.rate_limits(key,count,\"lastRequest\") values('203.0.113.5|/sign-in',1,1)");
  await d.jobs.query('select app.tidy_sign_in()');
  assert.equal((await d.auth.query('select 1 from auth.rate_limits')).rowCount, 0);
});

await ok('masking removes a marker planted in every kind of free text', async () => {
  const M = 'SECRETMARK', bank = uuid();
  await d.as(A.id, async c => {
    const h = await d.ins(c, 'headings', { id: uuid(), book_id: P, name: M + 'h' });
    await d.ins(c, 'sections', { id: bank, book_id: P, heading_id: h, type: 'bank', name: M + 's', currency: 'INR', institution: M, holder_name: M, operator_name: M, notes: M });
    await d.ins(c, 'spending_categories', { id: uuid(), book_id: P, name: M });
    await d.ins(c, 'purposes', { id: uuid(), book_id: P, name: M });
    await d.ins(c, 'application_accounts', { id: uuid(), book_id: P, label: M, holder_name: M, institution: M, operator_name: M });
    await d.ins(c, 'issues', { id: uuid(), book_id: P, kind: 'other', title: M, details: M });
    await d.ins(c, 'real_accounts', { id: uuid(), label: M, holder_name: M, institution: M, currency: 'INR' });
    await d.ins(c, 'checks', { id: uuid(), book_id: P, section_id: bank, method: 'exact', as_of: '2026-06-20', as_of_seq: 1, expected_minor: 0n, actual_minor: 0n, result: 'match', note: M });
    const e = (await c.query("select id from app.entries where book_id=$1 and kind='contribution' limit 1", [P])).rows[0].id;
    await d.ins(c, 'corrections', { id: uuid(), book_id: P, entry_id: e, action: 'amend', reason: M + ' reason', replacement: JSON.stringify({ note: M }) });
    await c.query('update app.books set name=$2 where id=$1', [P, M]);
    await c.query('update app.profiles set bio=$2, city=$2, full_name=$2 where user_id=$1', [A.id, M]);
    await d.draft(c, P, A.id, 'money.transfer', { note: M });
  });
  await owner.query('begin');
  await owner.query("select set_config('app.this_is_a_test_copy','yes',true)");
  await owner.query(readFileSync('mask.sql', 'utf8'));
  const left = [];
  for (const { t } of (await owner.query("select relname t from pg_class where relnamespace='app'::regnamespace and relkind='r'")).rows)
    if (Number((await owner.query(`select count(*) n from app.${t} x where x::text like '%SECRETMARK%'`)).rows[0].n)) left.push(t);
  await owner.query('rollback');
  assert.deepEqual(left, []);
});

await ok('purge of a busy personal book', async () => {
  const U = await d.person('busy_user', 'Busy User');
  const K = U.book, me = (await d.one(U.id, 'select id from app.book_members where book_id=$1', [K])).id;
  const bk = uuid(), inv = uuid(), ln = uuid(), dls = uuid(), par = uuid(), ac = uuid(), head = uuid();
  await d.as(U.id, async c => {
    await c.query("update app.books set start_date='2026-01-01' where id=$1", [K]);
    await d.ins(c, 'headings', { id: head, book_id: K, name: 'H' });
    await d.ins(c, 'real_accounts', { id: ac, label: 'Bank', holder_name: 'Busy User', currency: 'INR' });
    await d.ins(c, 'sections', { id: bk, book_id: K, heading_id: head, type: 'bank', name: 'Bank', currency: 'INR', real_account_id: ac });
    await d.ins(c, 'sections', { id: inv, book_id: K, type: 'investment', name: 'App', currency: 'INR' });
    await d.ins(c, 'sections', { id: ln, book_id: K, type: 'loans', name: 'Loans', currency: 'INR' });
    await d.ins(c, 'sections', { id: dls, book_id: K, type: 'deal', name: 'Deals', currency: 'INR' });
    await d.ins(c, 'parties', { id: par, book_id: K, display_name: 'Someone' });
    const f = await d.ins(c, 'files', { id: uuid(), purpose: 'payment_qr', object_key: 'qr/' + uuid(), mime: 'image/webp', bytes: 5, sha256: sha('q'), owner_id: U.id });
    await d.ins(c, 'payment_methods', { id: uuid(), user_id: U.id, label: 'UPI', qr_file_id: f });
    const im = await d.ins(c, 'imports', { id: uuid(), book_id: K, mode: 'history' });
    await d.ins(c, 'import_rows', { id: uuid(), book_id: K, import_id: im, row_no: 1, raw: '{}' });
    await d.ins(c, 'checks', { id: uuid(), book_id: K, section_id: bk, method: 'exact', as_of: '2026-03-01', as_of_seq: 0, result: 'match' });
  });
  const on = '2026-03-01', dl = uuid(), sd = uuid(), other = uuid(), rd = uuid(), dac = uuid(), appid = uuid(), loan = uuid();
  const c0 = await d.post(U.id, { book: K, kind: 'contribution', on, lines: [cash(R(9000), undefined, bk), { account: 'capital_contribution', member: me, amount: -R(9000) }] });
  await d.post(U.id, { book: K, kind: 'asset_deposit', on, lines: [{ account: 'asset_cost', section: inv, amount: R(1000), vd: R(1000) }, cash(-R(1000), undefined, bk)],
    after: (c, _, command_id) => d.ins(c, 'valuations', { id: uuid(), book_id: K, section_id: inv, as_of: on, value_minor: R(1100), command_id }) });
  await d.post(U.id, { book: K, kind: 'loan_disbursed', on,
    before: async c => {
      await d.ins(c, 'loans', { id: loan, book_id: K, section_id: ln, borrower_party_id: par, manager_member_id: me, principal_minor: R(500), disbursed_on: on });
      await d.ins(c, 'loan_terms', { loan_id: loan, version: 1, book_id: K, effective_on: on, base_principal_minor: R(500), interest_basis: 'none', style: 'free_form' });
      await d.ins(c, 'loan_funders', { id: uuid(), book_id: K, loan_id: loan, is_self: true, principal_minor: R(500), interest_share_ppm: 1000000, position: 1 });
    },
    lines: [{ account: 'loan_receivable', loan, amount: R(500) }, cash(-R(500), undefined, bk)],
    after: (c, entry_id) => d.ins(c, 'loan_events', { id: uuid(), book_id: K, loan_id: loan, kind: 'disbursed', occurred_on: on, principal_minor: R(500), entry_id }) });
  await d.post(U.id, { book: K, kind: 'deal_block', on,
    before: async c => {
      await d.ins(c, 'deals', { id: dl, book_id: K, section_id: dls, name: 'D' });
      await d.ins(c, 'deal_sides', { id: sd, book_id: K, deal_id: dl, is_self: true, name: 'Me', share_ppm: 500000, position: 1 });
      await d.ins(c, 'deal_sides', { id: other, book_id: K, deal_id: dl, is_self: false, party_id: par, name: 'Them', share_ppm: 500000, position: 2 });
      const aa = await d.ins(c, 'application_accounts', { id: uuid(), book_id: K, label: 'Demat', holder_name: 'Busy' });
      await d.ins(c, 'deal_accounts', { id: dac, book_id: K, deal_id: dl, account_id: aa, responsible_side_id: sd });
      await d.ins(c, 'deal_rounds', { id: rd, book_id: K, deal_id: dl, name: 'IPO', opened_on: on });
      for (const x of [sd, other]) await d.ins(c, 'deal_round_sides', { round_id: rd, side_id: x, book_id: K, deal_id: dl, share_ppm: 500000 });
      await d.ins(c, 'deal_applications', { id: appid, book_id: K, deal_id: dl, round_id: rd, deal_account_id: dac, applying_side_id: sd, funded_by: '{}', amount_minor: R(1500), applied_on: on });
    },
    lines: [{ account: 'ipo_blocked', deal: dl, round: rd, application: appid, amount: R(1500) }, cash(-R(1500), undefined, bk)],
    after: async (c, entry_id) => d.ins(c, 'deal_results', { id: uuid(), book_id: K, application_id: appid, outcome: 'not_allotted', result_on: on, entry_id }) });
  await d.post(U.id, { book: K, kind: 'withdrawal', action: 'withdrawal', on, lines: [{ account: 'capital_withdrawal', member: me, amount: R(50) }, cash(-R(50), undefined, bk)] });
  await d.as(U.id, c => d.ins(c, 'entry_acks', { book_id: K, entry_id: c0.id, member_id: me }));
  await d.one(U.id, 'select app.request_deletion()');
  await owner.query("update app.profiles set delete_after=now()-interval '1 second' where user_id=$1", [U.id]);
  const keys = (await d.jobs.query('select app.finish_deletion($1) k', [U.id])).rows[0].k;
  assert.equal(keys.length, 1);
  for (const t of ['entries', 'entry_lines', 'loans', 'deals', 'parties', 'sections', 'valuations', 'commands', 'approvals', 'imports', 'checks', 'headings'])
    assert.equal(Number((await owner.query(`select count(*) n from app.${t} where book_id=$1`, [K])).rows[0].n), 0, t);
});

await ok('joining member cancels a pending split', async () => {
  const N = await d.person('joiner', 'Joiner'), sp = uuid();
  const pr = await post(A.id, { kind: 'profit_split', action: 'profit_split', on: '2026-06-20',
    before: async (c, command_id) => d.ins(c, 'profit_splits', { id: sp, book_id: P, command_id, from_on: '2026-06-06', to_on: '2026-06-20', basis: 'realised', method: 'equal', as_of_seq: (await c.query('select ledger_seq s from app.books where id=$1', [P])).rows[0].s, realised_minor: 0n, carried_before: 0n, carried_after: 0n, amount_minor: 0n, algorithm: 1, calculation: '{}' }),
    lines: undefined });
  await d.join(A.id, P, N.id, 'member');
  assert.equal((await d.one(A.id, 'select status from app.profit_splits where id=$1', [sp])).status, 'cancelled');
  assert.equal((await d.one(A.id, 'select status from app.commands where id=$1', [pr.cmd])).status, 'cancelled');
});

await ok('integrity still clean', async () => assert.deepEqual((await owner.query('select * from app.integrity_problems()')).rows, []));
console.log(`paths: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log(' x', f);
await d.end(); await owner.end();
if (fails.length) process.exitCode = 1;
```

## `diff.test.mjs`

Random histories: SQL against the engine.

```js
// file: diff.test.mjs
// Differential test: random histories, SQL totals must equal the TypeScript replay on every checked date.
import { fresh } from './migrate.mjs';
import { connect, uuid } from './driver.mjs';
import * as E from './engine.mjs';
const owner = await fresh(), d = connect(), U = await d.person('fuzzer', 'Fuzzer');
const classes = new Map((await d.all(U.id, 'select code, class from app.account_codes')).map(r => [r.code, r.class]));
let seed = 42; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const day = n => E.dayStr(E.dayNo('2026-01-01') + n);
let checked = 0, bad = [], ops = 0;
for (let h = 0; h < 120; h++) {
  const P = uuid(), bank = uuid(), inv = [uuid(), uuid()];
  await d.one(U.id, "select app.create_partnership($1,'Fuzz','INR','Asia/Kolkata')", [P]);
  const m = (await d.one(U.id, 'select id from app.book_members where book_id=$1', [P])).id;
  await d.as(U.id, async c => {
    await c.query("update app.books set start_date='2026-01-01' where id=$1", [P]);
    await d.ins(c, 'sections', { id: bank, book_id: P, type: 'bank', name: 'Bank', currency: 'INR' });
    for (const [i, id] of inv.entries()) await d.ins(c, 'sections', { id, book_id: P, type: 'investment', name: 'App ' + i, currency: 'INR' });
  });
  const made = [], vals = [];
  const add = async (on, kind, lines, extra = {}) => { const r = await d.post(U.id, { book: P, kind, on, lines, ...extra }); made.push({ id: r.id, on, lines }); };
  await add(day(0), 'contribution', [{ account: 'cash', section: bank, amount: 100000000n }, { account: 'capital_contribution', member: m, amount: -100000000n }]);
  for (let k = 0; k < 22; k++) {
    ops++;
    const on = day(Math.floor(rnd() * 8)), s = inv[rnd() < 0.6 ? 0 : 1], v = BigInt(1000 + Math.floor(rnd() * 900000)), x = rnd();
    if (x < 0.25) await add(on, 'asset_deposit', [{ account: 'asset_cost', section: s, amount: v, vd: v }, { account: 'cash', section: bank, amount: -v }]);
    else if (x < 0.37) { const r = v - v / 4n; await add(on, 'asset_withdrawal', [{ account: 'cash', section: bank, amount: v }, { account: 'asset_cost', section: s, amount: -r, vd: -v }, { account: 'investment_gain', section: s, amount: r - v }]); }
    else if (x < 0.44) await add(on, 'charge', [{ account: 'spending', amount: v / 50n + 1n }, { account: 'asset_cost', section: s, amount: -(v / 50n + 1n), vd: -(v / 50n + 1n) }]);
    else if (x < 0.64) {
      const id = uuid();
      await d.post(U.id, { book: P, kind: 'value', after: (c, _, command_id) => d.ins(c, 'valuations', { id, book_id: P, section_id: s, as_of: on, value_minor: v * 2n, command_id }) });
      vals.push({ id, s, on });
    } else if (x < 0.72 && vals.length) {
      const i = Math.floor(rnd() * vals.length), o = vals.splice(i, 1)[0], id = uuid(), voided = rnd() < 0.3, newOn = rnd() < 0.7 ? o.on : on;
      await d.post(U.id, { book: P, kind: 'value', after: (c, _, command_id) => d.ins(c, 'valuations', { id, book_id: P, section_id: o.s, as_of: newOn, value_minor: voided ? null : v, supersedes_id: o.id, command_id }) });
      if (!voided) vals.push({ id, s: o.s, on: newOn });
    } else if (x < 0.86 && made.length > 1) {
      const o = made.splice(1 + Math.floor(rnd() * (made.length - 1)), 1)[0];
      const lines = o.lines.map(l => ({ ...l, amount: -l.amount, vd: l.vd === undefined ? undefined : -l.vd }));
      const cap = o.lines.some(l => l.account.startsWith('capital'));
      await d.post(U.id, { book: P, kind: 'reversal', on: o.on, reverses: o.id, reason: 'fuzz fix', lines, action: cap ? 'contribution_change' : undefined });
    } else await add(on, 'contribution', [{ account: 'cash', section: bank, amount: v }, { account: 'capital_contribution', member: m, amount: -v }]);
  }
  const ls = await d.all(U.id, 'select * from app.entry_lines where book_id=$1', [P]);
  const es = await d.all(U.id, "select id, seq, to_char(occurred_on,'YYYY-MM-DD') d, reverses_entry_id r from app.entries where book_id=$1", [P]);
  const vs = await d.all(U.id, "select id, section_id, to_char(as_of,'YYYY-MM-DD') d, position_seq, value_minor, supersedes_id from app.valuations where book_id=$1", [P]);
  const input = { classes, members: [m],
    entries: es.map(e => ({ id: e.id, seq: Number(e.seq), on: e.d, reverses: e.r, lines: ls.filter(l => l.entry_id === e.id).map(l => ({ account: l.account, amount: BigInt(l.amount_minor), member: l.member_id, section: l.section_id, valueDelta: BigInt(l.value_delta ?? 0) })) })),
    values: vs.map(v => ({ id: v.id, section: v.section_id, on: v.d, position: Number(v.position_seq), value: v.value_minor === null ? null : BigInt(v.value_minor), supersedes: v.supersedes_id })) };
  for (const n of [0, 2, 4, 7]) {
    const to = day(n), t = await d.one(U.id, 'select * from app.book_totals($1,$2)', [P, to]);
    try {
      const u = E.replayUnits({ ...input, to }); checked++;
      if (u.pool !== BigInt(t.total_value) || u.capital[0] !== BigInt(t.capital)) bad.push({ h, to, ts: u.pool, sql: t.total_value });
    } catch (e) { if (e.message !== 'UNITS_UNAVAILABLE') bad.push({ h, to, e: e.message }); }
  }
}
console.log(`differential: ${ops} random operations, ${checked} dates compared, ${bad.length} mismatches`);
console.log(bad.slice(0, 6));
const integ = (await owner.query('select * from app.integrity_problems()')).rows;
console.log('integrity problems:', integ.length, integ.slice(0, 3));
await d.end(); await owner.end();
if (bad.length || integ.length) process.exitCode = 1;
```

## `drill.mjs`

Backup, restore, masking and an additive update.

```js
// file: drill.mjs
import { story } from './story.mjs';
import { PW, url } from './migrate.mjs';
import pg from '../stackcheck/node_modules/pg/lib/index.js';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
const BIN = new URL('../pgclient/root/usr/lib/postgresql/18/bin/', import.meta.url).pathname;
const { owner, d, P } = await story({ print: false });
await d.end();
const seq = (await owner.query('select ledger_seq from app.books where id=$1', [P])).rows[0].ledger_seq;
const fp = async c => (await c.query('select app.ledger_fingerprint($1,$2) f', [P, seq])).rows[0].f;
const before = await fp(owner);
execFileSync(BIN + 'pg_dump', ['--format=custom', '--exclude-table-data=auth.sessions', '--exclude-table-data=auth.verifications', '--exclude-table-data=auth.rate_limits', '--file=drill.dump', url('wm_owner', PW.owner, 'wmtest')], { stdio: 'pipe' });
console.log('dump ok', statSync('drill.dump').size, 'bytes');
const su = new pg.Client({ connectionString: url('postgres', 'scratch-only', 'postgres') });
await su.connect();
await su.query('drop database if exists wmrestore with (force)');
await su.query('create database wmrestore owner wm_owner');
await su.end();
execFileSync(BIN + 'pg_restore', ['--exit-on-error', '--dbname=' + url('wm_owner', PW.owner, 'wmrestore'), 'drill.dump'], { stdio: 'pipe' });
const r = new pg.Client({ connectionString: url('wm_owner', PW.owner, 'wmrestore') });
await r.connect();
console.log('restore fingerprint equal:', (await fp(r)) === before, '| integrity problems:', (await r.query('select * from app.integrity_problems()')).rowCount,
  '| policies:', (await r.query("select count(*) from pg_policies where schemaname='app'")).rows[0].count);
const mask = readFileSync('mask.sql', 'utf8');
try { await r.query(mask); console.log('MASK RAN WITHOUT GUARD'); } catch (e) { console.log('mask guard:', e.message); }
await r.query('begin'); await r.query("select set_config('app.this_is_a_test_copy','yes',true)"); await r.query(mask); await r.query('commit');
console.log('masked fingerprint equal:', (await fp(r)) === before);
console.log('masked integrity (audit chain excepted):', (await r.query("select * from app.integrity_problems() where problem <> 'audit_chain_broken'")).rowCount, 'problems');
await r.query('begin');
await r.query('alter table app.entries add column future_field text');
await r.query("alter table app.books add column future_setting boolean not null default false");
await r.query("insert into app.section_types values ('startup','Startup fund')");
await r.query('commit');
console.log('additive migration fingerprint equal:', (await fp(r)) === before);
const text = execFileSync(BIN + 'pg_dump', ['--data-only', url('wm_owner', PW.owner, 'wmrestore')], { maxBuffer: 1 << 28 }).toString();
const leaks = ['Partner A', 'Partner B', 'Borrower D', 'Group X', 'partner_a', '@example.test', '+9198', 'partnerb@upi', 'LENDER-ONLY', 'Broker 3', 'Bank 1', 'IPO reserve', 'Holder 1', 'Example IPO', 'Paid interest', 'Loan agreement:'].filter(x => text.includes(x));
console.log('personal text left after masking:', leaks);
const ap = new pg.Client({ connectionString: url('wm_app', PW.app, 'wmrestore') });
await ap.connect();
console.log('restored privacy: anonymous sees', (await ap.query('select count(*) from app.entries')).rows[0].count, 'entries');
await ap.end(); await r.end(); await owner.end();
```
