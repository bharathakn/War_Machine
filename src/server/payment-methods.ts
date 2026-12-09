import "server-only";
import { z } from "zod";
import type { Connection } from "./db";
import { HttpError } from "./http";
const payload = z
  .strictObject({
    label: z.string().trim().min(1).max(40),
    upiId: z
      .string()
      .regex(/^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$/)
      .optional(),
    qrFileId: z.uuid().optional(),
  })
  .refine((v) => !!(v.upiId || v.qrFileId));

export async function paymentMethods(db: Connection) {
  return (
    await db.query(
      "select id,label as name,upi_id,qr_file_id from app.payment_methods where user_id=app.current_user_id() and archived_at is null order by created_at,id",
    )
  ).rows;
}
export async function savePaymentMethod(db: Connection, raw: unknown) {
  const p = payload.parse(raw);
  if (
    p.qrFileId &&
    !(
      await db.query(
        "select id from app.files where id=$1 and owner_id=app.current_user_id() and book_id is null and purpose='payment_qr' and archived_at is null",
        [p.qrFileId],
      )
    ).rowCount
  )
    throw new HttpError(422, "INVALID_QR_FILE");
  return (
    await db.query(
      "insert into app.payment_methods(user_id,label,upi_id,qr_file_id) values(app.current_user_id(),$1,$2,$3) returning id",
      [p.label, p.upiId, p.qrFileId],
    )
  ).rows[0];
}
export async function payTo(db: Connection, method: string) {
  const {
    rows: [record],
  } = await db.query(
    'select label,upi_id as "upiId",qr_file_id as "qrFileId" from app.payment_methods where user_id=app.current_user_id() and id=$1 and archived_at is null',
    [method],
  );
  if (!record) throw new HttpError(422, "PAYMENT_METHOD_UNAVAILABLE");
  return record;
}
