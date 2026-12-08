// Differential test: random histories, SQL totals must equal the TypeScript replay on every checked date.
import { fresh } from './migrate.mjs';
import { connect, uuid } from './driver.mjs';
import * as E from '../../src/domain/money/engine.mjs';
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
