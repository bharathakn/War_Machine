"use client";
import { useState } from "react";
import { dueState, schedule, type Terms } from "@/domain/money/engine.mjs";
import { personalFile } from "./payment-methods";
import { api } from "./http";
import { SubmitForm } from "./forms";
import { displayMoney, toMinor } from "@/domain/money/format";
type LoanEvent = {
  id: string;
  kind: string;
  on: string;
  principal: string;
  interest: string;
  reverses: string | null;
};
type LoanTerms = {
  version: number;
  effectiveOn: string;
  basePrincipal: string;
  basis: string;
  ratePpm: number | null;
  fixedInterest: string | null;
  style: string;
  emiMethod: string | null;
  termMonths: number | null;
  dueOn: string | null;
};
export interface BorrowedLoan {
  today: string;
  terms: LoanTerms[];
  events: LoanEvent[];
  waivers: { dueOn: string; component: string }[];
  acknowledgements: {
    event: string | null;
    kind: string;
    balance: string | null;
  }[];
  payTo: {
    label: string;
    upiId: string | null;
    qrFileId: string | null;
  } | null;
  id: string;
  lender: { name: string; partnership?: string };
  principal: string;
  currency: string;
  status: string;
  disbursedOn: string;
  reports: { id: string; amount: string; status: string; on: string }[];
  agreements: { id: string; body: string; status: string; sha256: string }[];
}
export function AgreementPDF({ id }: { id: string }) {
  return (
    <SubmitForm
      button="Download accepted agreement"
      submit={async () => {
        const { file } = await api<{ file: string }>(
          "agreements/" + id + "/pdf",
          {},
        );
        location.assign("/api/v1/files/" + file);
      }}
    >
      <span />
    </SubmitForm>
  );
}
function BorrowerDetails({
  loan: l,
  done,
}: {
  loan: BorrowedLoan;
  done: () => void;
}) {
  const dec = l.currency === "JPY" ? 0 : 2,
    money = (v: string | bigint) => displayMoney(String(v), l.currency, dec);
  const active = ["active", "principal_only"].includes(l.status);
  const reversed = new Set(l.events.map((e) => e.reverses).filter(Boolean));
  const events = l.events.filter(
    (e) => !reversed.has(e.id) && e.kind !== "reversal",
  );
  const principal = events.reduce(
    (n, e) =>
      n +
      (["opening", "disbursed"].includes(e.kind)
        ? BigInt(e.principal)
        : ["payment", "write_off", "default"].includes(e.kind)
          ? -BigInt(e.principal)
          : 0n),
    0n,
  );
  const term = l.terms.at(-1)!;
  const terms: Terms = {
    principal: BigInt(term.basePrincipal),
    effectiveOn: term.effectiveOn,
    status: l.status,
    principalOnly: l.status === "principal_only",
    basis: term.basis,
    style: term.style,
    method: term.emiMethod ?? undefined,
    termMonths: term.termMonths ?? undefined,
    dueOn: term.dueOn ?? undefined,
    ratePpm: term.ratePpm ?? 0,
    fixed: BigInt(term.fixedInterest ?? 0),
  };
  const payments = events
    .filter((e) => e.kind === "payment" && e.on >= term.effectiveOn)
    .map((e) => ({
      on: e.on,
      principal: BigInt(e.principal),
      interest: BigInt(e.interest),
    }));
  const waivers = l.waivers.map((w) => ({
    on: w.dueOn,
    component: w.component,
  }));
  const state = dueState(terms, payments, waivers, l.today);
  const calendar = schedule(terms, payments, l.today);
  const target = "shared-loans/" + l.id;
  const [proof, setProof] = useState<File | null>(null),
    [proofId, setProofId] = useState<string>();
  return (
    <>
      <h3>Outstanding principal</h3>
      <p>{money(principal)}</p>
      {state.next && (
        <p>
          {state.overdue ? "Overdue since " : "Next payment due "}
          {state.next}
        </p>
      )}
      {calendar.length > 0 && (
        <details>
          <summary>Repayment schedule</summary>
          {calendar.map((r) => (
            <div className="row" key={r.on}>
              <span>{r.on}</span>
              <span>
                {money(r.principal)} principal · {money(r.interest)} interest
              </span>
            </div>
          ))}
        </details>
      )}
      <details>
        <summary>Payment history</summary>
        {l.events.map((e) => (
          <div key={e.id}>
            <p>
              {e.on} · {e.kind.replaceAll("_", " ")}
              {reversed.has(e.id) ? " · Reversed" : ""} · {money(e.principal)}{" "}
              principal · {money(e.interest)} interest
            </p>
            {events.includes(e) &&
            e.kind === "payment" &&
            !l.acknowledgements.some((a) => a.event === e.id) ? (
              <SubmitForm
                button="Send response"
                after={done}
                submit={(d) =>
                  api(target + "/respond", {
                    eventId: e.id,
                    kind: d.kind,
                    note: d.note,
                  })
                }
              >
                <label>
                  Response
                  <select name="kind">
                    <option value="acknowledged">Acknowledge repayment</option>
                    <option value="disputed">Dispute repayment</option>
                  </select>
                </label>
                <label>
                  Note
                  <input name="note" maxLength={500} />
                </label>
              </SubmitForm>
            ) : (
              l.acknowledgements
                .filter((a) => a.event === e.id)
                .map((a) => <small key={a.kind}>{a.kind}</small>)
            )}
          </div>
        ))}
      </details>
      <SubmitForm
        after={done}
        button="Confirm shown balance"
        submit={() =>
          api(target + "/respond", {
            kind: "balance_confirmed",
            balanceMinor: String(principal),
          })
        }
      >
        <span>
          {l.acknowledgements.some(
            (a) =>
              a.kind === "balance_confirmed" && a.balance === String(principal),
          )
            ? "You confirmed this balance."
            : "Confirm that this amount matches your records."}
        </span>
      </SubmitForm>
      {l.payTo && (
        <div>
          <h3>Pay using your banking app</h3>
          <p>{l.payTo.label}</p>
          {l.payTo.upiId && <p>UPI ID · {l.payTo.upiId}</p>}
          {l.payTo.qrFileId && (
            <a className="button" href={"/api/v1/files/" + l.payTo.qrFileId}>
              Open payment QR code
            </a>
          )}
        </div>
      )}
      {l.reports.map((r) => (
        <div className="row" key={r.id}>
          <span>
            {r.on} · {r.status}
          </span>
          <b>{money(r.amount)}</b>
          {r.status === "pending" && (
            <button
              onClick={async () => {
                await api(target + "/withdraw-report", { report: r.id });
                done();
              }}
            >
              Withdraw report
            </button>
          )}
        </div>
      ))}
      {active && (
        <SubmitForm
          button="Report a payment"
          after={done}
          submit={async (d) => {
            let fileId = proofId;
            if (proof && !fileId) {
              fileId = await personalFile("payment_proof", proof);
              setProofId(fileId);
            }
            return api(target + "/report", {
              paidOn: d.on,
              amountMinor: toMinor(d.amount, dec),
              principalMinor: d.principal
                ? toMinor(d.principal, dec)
                : undefined,
              interestMinor: d.interest ? toMinor(d.interest, dec) : undefined,
              note: d.note,
              proofId: fileId,
            });
          }}
        >
          <label>
            Payment date
            <input name="on" type="date" required />
          </label>
          <label>
            Amount paid
            <input name="amount" inputMode="decimal" required />
          </label>
          <label>
            Principal, if known
            <input name="principal" inputMode="decimal" />
          </label>
          <label>
            Interest, if known
            <input name="interest" inputMode="decimal" />
          </label>
          <label>
            Payment note
            <input name="note" maxLength={500} />
          </label>
          <label>
            Payment proof
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => {
                setProof(e.target.files?.[0] ?? null);
                setProofId(undefined);
              }}
            />
          </label>
        </SubmitForm>
      )}
    </>
  );
}
export function Borrower({
  loans,
  done,
}: {
  loans: BorrowedLoan[];
  done: () => void;
}) {
  return (
    <section className="panel">
      <h2>Loans shared with me</h2>
      {loans.length === 0 && (
        <p className="empty">No borrower invitations accepted.</p>
      )}
      {loans.map((l) => (
        <details key={l.id}>
          <summary>
            {l.lender.partnership ?? l.lender.name} ·{" "}
            {displayMoney(
              l.principal,
              l.currency,
              l.currency === "JPY" ? 0 : 2,
            )}
          </summary>
          <p>
            {l.status} · given {l.disbursedOn}
          </p>
          <BorrowerDetails loan={l} done={done} />
          {l.agreements.map((a) => (
            <details key={a.id}>
              <summary>Loan agreement · {a.status}</summary>
              <p className="wrapped">{a.body}</p>
              {a.status === "accepted" && <AgreementPDF id={a.id} />}
              {a.status === "sent" && (
                <>
                  <SubmitForm
                    submit={() => api("agreements/" + a.id + "/code", {})}
                    button="Email my confirmation code"
                  >
                    <span>Review the agreement before accepting.</span>
                  </SubmitForm>
                  <SubmitForm
                    after={done}
                    submit={async (d) => {
                      const r = await api<{ status: string }>(
                        "agreements/" + a.id + "/accept",
                        { code: d.code, sha256: a.sha256 },
                      );
                      if (r.status !== "accepted")
                        throw new Error(r.status.replaceAll("_", " "));
                    }}
                    button="Accept agreement"
                  >
                    <label>
                      Email code
                      <input
                        name="code"
                        pattern="[0-9]{6}"
                        autoComplete="one-time-code"
                        required
                      />
                    </label>
                  </SubmitForm>
                  <SubmitForm
                    submit={() => api("agreements/" + a.id + "/decline", {})}
                    after={done}
                    button="Decline agreement"
                  >
                    <span />
                  </SubmitForm>
                </>
              )}
            </details>
          ))}
        </details>
      ))}
    </section>
  );
}

export interface FundedLoan {
  id: string;
  funderId: string;
  currency: string;
  borrower: string;
  myPrincipal: string;
  stillLent: string;
  dueToMe: string;
  myInterestSharePpm: number;
}
export function Funded({ loans }: { loans: FundedLoan[] }) {
  if (!loans.length) return null;
  return (
    <section className="panel">
      <h2>Loans I co-funded</h2>
      {loans.map((l) => (
        <details key={l.funderId}>
          <summary>
            {l.borrower} ·{" "}
            {displayMoney(
              l.stillLent,
              l.currency,
              l.currency === "JPY" ? 0 : 2,
            )}{" "}
            at risk
          </summary>
          <p>
            Principal provided{" "}
            {displayMoney(
              l.myPrincipal,
              l.currency,
              l.currency === "JPY" ? 0 : 2,
            )}{" "}
            · {l.myInterestSharePpm / 10000}% interest share
          </p>
          <p>
            Due to you{" "}
            {displayMoney(l.dueToMe, l.currency, l.currency === "JPY" ? 0 : 2)}
          </p>
        </details>
      ))}
    </section>
  );
}
