import "server-only";
import type { Payload } from "@/contracts/commands";
import type { Line } from "@/domain/commands/recipes";
import type { Connection } from "./db";
import { HttpError } from "./http";

type Posting = {
  kind: "reversal" | "loan_payment";
  on: string;
  original: string;
  event: string;
  lines: Line[];
  principal: string;
  interest: string;
};
export type ReopenPlan = {
  postings: Posting[];
  closing: string;
  closingDate: string;
};

async function factLines(
  db: Connection,
  book: string,
  entry: string,
): Promise<Line[]> {
  const { rows } = await db.query(
    "select account,amount_minor,section_id,purpose_id,loan_id,funder_id from app.entry_lines where book_id=$1 and entry_id=$2 order by line_no",
    [book, entry],
  );
  return rows.map((r) =>
    Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)),
  ) as Line[];
}
export async function reopenPlan(
  db: Connection,
  book: string,
  p: Payload,
): Promise<ReopenPlan> {
  if (p.note.trim().length < 3) throw new HttpError(422, "REASON_REQUIRED");
  const {
    rows: [loan],
  } = await db.query(
    "select status from app.loans where id=$1 and book_id=$2",
    [p.loan, book],
  );
  if (!loan || loan.status === "active")
    throw new HttpError(422, "LOAN_ALREADY_OPEN");
  const {
    rows: [closing],
  } = await db.query(
    `select ev.id,ev.kind,ev.entry_id,ev.occurred_on::text as on,ev.principal_minor,ev.interest_minor
 from app.loan_events ev left join app.entries e on e.id=ev.entry_id left join app.commands c on c.id=e.command_id
 where ev.book_id=$1 and ev.loan_id=$2 and (ev.kind in ('still_owed','closed','default','write_off') or ev.kind='payment' and c.payload->>'settlement'='yes')
 and not exists (select 1 from app.loan_events r where r.reverses_id=ev.id)
 order by ev.recorded_at desc,ev.id desc limit 1`,
    [book, p.loan],
  );
  if (!closing || p.occurredOn < closing.on)
    throw new HttpError(422, "INVALID_REOPEN_DATE");
  const result: ReopenPlan = {
    postings: [],
    closing: closing.id,
    closingDate: closing.on,
  };
  const reversePayment = p.closingPayment === "reverse_payment";
  if (reversePayment && closing.kind !== "payment")
    throw new HttpError(422, "NO_CLOSING_PAYMENT");
  if (!closing.entry_id || (closing.kind === "payment" && !reversePayment))
    return result;
  if (!["write_off", "default", "payment"].includes(closing.kind))
    return result;
  const { rows: recoveries } = await db.query(
    `select r.id,r.entry_id,r.occurred_on::text as on,r.principal_minor,r.interest_minor
 from app.loan_events r join app.loan_events c on c.id=$3 where r.book_id=$1 and r.loan_id=$2 and r.kind='recovery'
 and (r.recorded_at,r.id)>(c.recorded_at,c.id) and not exists(select 1 from app.loan_events rev where rev.reverses_id=r.id)
 order by r.occurred_on,r.recorded_at,r.id`,
    [book, p.loan, closing.id],
  );
  for (const event of [closing, ...recoveries]) {
    if (!event.entry_id || event.on > p.occurredOn)
      throw new HttpError(422, "LATER_LOAN_ACTIVITY");
    const lines = await factLines(db, book, event.entry_id);
    const fact = {
      on: event.on,
      original: event.entry_id,
      event: event.id,
      principal: event.principal_minor,
      interest: event.interest_minor,
    };
    result.postings.push({
      ...fact,
      kind: "reversal",
      lines: lines.map((l) => ({
        ...l,
        amount_minor: String(-BigInt(l.amount_minor)),
      })),
    });
    if (event === closing) continue;
    // Preserve the recorded destination and co-funder payable when a recovery becomes a repayment.
    const payment = lines.filter(
      (l) => l.account === "cash" || l.account === "funder_payable",
    );
    for (const l of lines.filter((l) => l.account === "funder_payable"))
      payment.push({
        ...l,
        account: "funder_at_risk",
        amount_minor: String(-BigInt(l.amount_minor)),
      });
    payment.push({
      account: "loan_receivable",
      loan_id: p.loan,
      amount_minor: String(-BigInt(event.principal_minor)),
    });
    result.postings.push({ ...fact, kind: "loan_payment", lines: payment });
  }
  return result;
}
export async function postReopen(
  db: Connection,
  book: string,
  id: string,
  p: Payload,
  plan: ReopenPlan,
  approval: string | null,
) {
  let last: string | null = null;
  for (const posting of plan.postings) {
    const reverse = posting.kind === "reversal";
    const {
      rows: [e],
    } = await db.query(
      `insert into app.entries(book_id,kind,occurred_on,amount_minor,command_id,approval_id,note,reason,reverses_entry_id,replaces_entry_id)
  values($1,$2,$3,$4,$5,$6,$7,$7,$8,$9) returning id`,
      [
        book,
        posting.kind,
        posting.on,
        String(BigInt(posting.principal) + BigInt(posting.interest)),
        id,
        approval,
        p.note,
        reverse ? posting.original : null,
        reverse ? null : posting.original,
      ],
    );
    for (const [i, l] of posting.lines.entries())
      await db.query(
        "insert into app.entry_lines(book_id,entry_id,line_no,account,amount_minor,section_id,purpose_id,loan_id,funder_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [
          book,
          e.id,
          i + 1,
          l.account,
          l.amount_minor,
          l.section_id,
          l.purpose_id,
          l.loan_id,
          l.funder_id,
        ],
      );
    await db.query(
      "insert into app.loan_events(book_id,loan_id,kind,occurred_on,principal_minor,interest_minor,entry_id,reverses_id) values($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        book,
        p.loan,
        reverse ? "reversal" : "payment",
        posting.on,
        reverse ? "0" : posting.principal,
        reverse ? "0" : posting.interest,
        e.id,
        reverse ? posting.event : null,
      ],
    );
    last = e.id;
  }
  await db.query(
    "update app.loans set status='active',closed_on=null,next_due_on=null where id=$1",
    [p.loan],
  );
  await db.query(
    "insert into app.loan_events(book_id,loan_id,kind,occurred_on) values($1,$2,'reopened',$3)",
    [book, p.loan, p.occurredOn],
  );
  return last;
}
