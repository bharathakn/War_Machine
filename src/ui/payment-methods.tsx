"use client";
import {Rearrange} from "./list-order";
import {RecordActions} from "./record-actions";
import { useState } from "react";
import { api } from "./http";
import { SubmitForm } from "./forms";
import type { BookData } from "./types";

export async function personalFile(
  purpose: "payment_qr" | "payment_proof",
  file: File,
) {
  const form = new FormData();
  form.set("purpose", purpose);
  form.set("file", file);
  const res = await fetch("/api/v1/files", { method: "POST", body: form });
  const result = await res.json();
  if (!res.ok)
    throw new Error(
      (result.error?.code ?? "Upload failed")
        .replaceAll("_", " ")
        .toLowerCase(),
    );
  return result.id as string;
}
export function PaymentMethods({
  data,
  done,
}: {
  data: BookData;
  done: () => void;
}) {
  const [file, setFile] = useState<File | null>(null),
    [saved, setSaved] = useState<string | null>(null);
  return (
    <details>
      <summary>Payment methods</summary>
      <Rearrange title="payment methods" list="methods" items={data.paymentMethods}/>
      {data.paymentMethods.map((m) => (
        <details key={m.id}>
          <summary>{m.name}</summary>
          {data.book.writable?<RecordActions kind="methods" item={m} data={data} done={done}/>:<SubmitForm
            button="Archive method"
            after={done}
            submit={() =>
              api("me/payment-methods/" + m.id, undefined, "DELETE")
            }
          >
            <small>
              Loans already using this method retain their payment details.
            </small>
          </SubmitForm>}
        </details>
      ))}
      <SubmitForm
        button="Save payment method"
        after={done}
        submit={async (d) => {
          let qr = saved;
          if (file && !qr) {
            qr = await personalFile("payment_qr", file);
            setSaved(qr);
          }
          await api("me/payment-methods", {
            label: d.label,
            upiId: d.upiId || undefined,
            qrFileId: qr || undefined,
          });
        }}
      >
        <label>
          Name
          <input name="label" required maxLength={40} />
        </label>
        <label>
          UPI ID
          <input name="upiId" required={!file} />
        </label>
        <label>
          Payment QR image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setSaved(null);
            }}
          />
        </label>
      </SubmitForm>
    </details>
  );
}
