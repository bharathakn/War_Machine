import {z} from "zod";
import {commands,fields,type Field,type Payload} from "../../contracts/commands.ts";

export function parsePayload(type:string, raw:unknown):Payload {
  const spec=Object.hasOwn(commands,type) ? commands[type] : undefined;
  if (!spec) throw new Error("UNKNOWN_COMMAND");
  const required:Field[]=["occurredOn",...spec.required];
  const shape:Record<string,z.ZodType>={};
  for (const key of new Set<Field>([...required,...spec.optional??[],"note"])) {
    const [,kind]=fields[key];
    let validator:z.ZodType;
    if (kind==="date") validator=z.iso.date().min(10);
    else if(kind==="money" || kind==="zeroMoney") validator=z.string().regex(/^(0|[1-9][0-9]{0,15})$/).refine(s=>BigInt(s)<=1000000000000000n && (kind==="zeroMoney" || s!=="0"));
    else if(kind==="months") validator=z.string().regex(/^[1-9][0-9]{0,2}$/).refine(s=>Number(s)<=600);
    else if(kind==="percent") validator=z.string().regex(/^(0|[1-9]\d{0,6})$/).refine(s=>Number(s)<=1000000);
    else if(kind==="physicalQuantity")validator=z.string().regex(/^(?:0|[1-9]\d{0,15})(?:\.\d{1,8})?$/).refine(v=>/[1-9]/.test(v));
    else if(kind==="quantity")validator=z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,4})?$/).refine(v=>Number(v)>0);
    else if(kind==="funding"||kind==="dealFunding") validator=z.string().min(2).max(6000);
    else if(kind==="weights") validator=z.string().max(800).regex(/^\d+(,\d+)*$/);
    else if(kind==="text") validator=z.string().trim().min(1).max(500);
    else if(kind.includes("|")) validator=z.enum(kind.split("|"));
    else validator=z.uuid();
    shape[key]=required.includes(key)?validator:validator.optional();
  }
  if (!type.startsWith("loan.")&&!type.startsWith("deal.")&&
      (["bank","hold","asset","valuation"].some(k=>Object.hasOwn(shape,k))||type==="entry.amend"))
    shape.fx=z.string().min(2).max(1800).optional();
  if(type==="asset.deposit"||type==="asset.withdraw")shape.tradeCurrency=z.string().regex(/^[A-Z]{3}$/).optional();
  if(type==="money.transfer"){
    shape.differenceKind=z.enum(["gain","charge"]).optional();
    shape.differenceMinor=z.string().regex(/^[1-9]\d{0,15}$/).refine(s=>BigInt(s)<=1000000000000000n).optional();
  }
  const p=z.strictObject(shape).parse(raw) as Payload;
  if(type==="loan.give" || type==="setup.opening_loan"||type==="loan.change_terms"){
    if((p.basis.startsWith("percent")!==!!p.ratePpm)||(p.basis.startsWith("fixed")!==!!p.fixedMinor)||
      ((p.style==="emi")!==!!p.method)||(p.style==="emi"&&!p.months)||(p.dueOn && p.dueOn<p.occurredOn)||
      (p.method==="reducing" && p.basis.startsWith("fixed"))) throw new Error("INVALID_LOAN_TERMS");
  }
  return p;
}
