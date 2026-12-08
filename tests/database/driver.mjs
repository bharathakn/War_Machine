import pg from 'pg';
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
