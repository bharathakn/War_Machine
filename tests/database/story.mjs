import { fresh } from './migrate.mjs';
import { connect, uuid, sha, R } from './driver.mjs';
import * as E from '../../src/domain/money/engine.mjs';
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
