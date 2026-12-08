// Paths the attack suite does not walk: co-funding, moves, amendments, payouts, mirrors, jobs, full purge, full masking.
import { story } from './story.mjs';
import { uuid, sha, R } from './driver.mjs';
import * as E from '../../src/domain/money/engine.mjs';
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
  await owner.query(readFileSync(new URL('../../db/scripts/mask.sql', import.meta.url), 'utf8'));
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
