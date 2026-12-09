import "server-only";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(readonly status: number, code: string) {super(code);}
}
export function reply(body:unknown, status=200) {
  return Response.json(body,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}});
}
export function failure(error:unknown) {
  if(error instanceof HttpError) return reply({error:{code:error.message}},error.status);
  if(error instanceof ZodError || error instanceof SyntaxError) return reply({error:{code:"INVALID_INPUT"}},400);
  const e=error as {message?:string,code?:string};
  if(!e.code&&["INVALID_LOAN_TERMS","SAME_DESTINATION","INVALID_PAYMENT","UNKNOWN_COMMAND","NO_WEIGHTS","BAD_WEIGHTS","INVALID_HEADER_OR_ROW_COUNT","MORE_THAN_OWED","SHEET_TOO_LARGE"].includes(e.message??""))return reply({error:{code:e.message}},422);
  if(e.code==="23505") return reply({error:{code:"ALREADY_EXISTS"}},409);
  if(e.code==="42501") return reply({error:{code:"NOT_ALLOWED"}},403);
  if(e.code==="23503" || e.code==="23514" || e.code?.startsWith("22")) return reply({error:{code:"INVALID_INPUT"}},422);
  if(e.code==="P0001" && /^[A-Z_]+$/.test(e.message??"")) return reply({error:{code:e.message}},422);
  return reply({error:{code:"SERVICE_UNAVAILABLE"}},503);
}
