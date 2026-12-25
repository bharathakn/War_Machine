export const SCALE:bigint;
export const MILLION:bigint;
export function sum(values:bigint[]):bigint;
export function roundDiv(a:bigint,b:bigint):bigint;
export function allocate(total:bigint,weights:bigint[]):bigint[];
export function addMonths(on:string,months:number):string;
export function dayNo(on:string):number;
export function dayStr(day:number):string;
export interface Terms {principal:bigint; effectiveOn:string; basis:string; style:string; ratePpm?:number; fixed?:bigint; method?:string; termMonths?:number; dueOn?:string; principalOnly?:boolean; status?:string}
export interface Payment {on:string; principal:bigint; interest:bigint}
export function schedule(t:Terms,payments?:Payment[],asOf?:string):Payment[];
export function dueState(t:Terms,payments:Payment[],waivers:{on:string,component:string}[],asOf:string):{overdue:boolean,next:string|null};
export function paymentStatus(t:Terms,payments:Payment[],waivers:{on:string,component:string}[],asOf:string):{arrears:bigint,overdue:boolean,next:string|null};
export function splitAmount(input:{realised:bigint,earlier?:bigint,includeEarlier?:boolean,unrealised:bigint,carried:bigint,basis:string}):{realisedPart:bigint,carriedAfter:bigint,amount:bigint};
export function shareByUnits(amount:bigint,gains:bigint[],units:bigint[]):bigint[];
export function timeWeights(members:string[],flows:{member:string,on:string,amount:bigint}[],from:string,to:string):bigint[];
type ReplayLine={account:string,amount:bigint,member:string,section:string,valueDelta:bigint};
export function replayUnits(input:{members:string[],classes:Map<string,string>,entries:{opening?:boolean,id:string,seq:number,on:string,reverses:string|null,lines:ReplayLine[]}[],values:{id:string,section:string,on:string,position:number,value:bigint|null,supersedes:string|null}[],to:string,checkpoint?:{to:string,seq:number,units:Map<string,bigint>}|null}):{pool:bigint,units:bigint[],capital:bigint[],equity:bigint[],gains:bigint[]};
export function checkpointAfter(input:{method:string,shares:bigint[],capital:bigint[],equity:bigint[],pool:bigint,weights:bigint[]}):bigint[]|null;
