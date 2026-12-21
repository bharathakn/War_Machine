"use client";
import {EditCategory} from "./category-name";
import {Rearrange} from "./list-order";
import {Pencil,Trash2,Undo2,Unlink} from "lucide-react";
import {decimalAmount} from "@/domain/money/format";
import {Entry} from "./entry";
import {SubmitForm} from "./forms";
import {api} from "./http";
import {Modal,day,money} from "./ledger-view";
import type {BookData,Option} from "./types";

const nouns={sections:"account",headings:"category",banks:"registered bank",parties:"contact",
 purposes:"goal",deals:"IPO partnership",rounds:"deal",accounts:"application account",loans:"loan",methods:"payment method"};
export type RecordKind=keyof typeof nouns;
type Props={data:BookData;done:()=>void};
type ItemProps=Props & {kind:RecordKind;item:Option;restore?:boolean;back?:string;balance?:string};
const warnings:Partial<Record<RecordKind,string>>={
 sections:"The account must be empty and unlinked. Its transaction history stays in Timeline.",
 headings:"Move accounts to another heading in Holdings first.",
 banks:"Unlink this bank in every book first. This only removes the registration in War Machine.",
 methods:"Loans already using these payment details keep them.",
 purposes:"Release any money reserved for this purpose first.",
 parties:"Remove linked loans, IPO partnerships and invitations first. Linked users cannot be deleted here.",
 deals:"Delete the deals inside this partnership first. Shared book accounts remain available in other IPO partnerships.",
 loans:"Only closed loans can be removed. The payment history stays in Timeline."
};

export function RecordActions({data,done,kind,item,restore,back,balance}:ItemProps){
 const {book}=data;
 if(!book.writable||item.mirror||item.can_manage===false)return null;
 const market=kind==="headings"&&!restore&&data.headings.find(h=>h.id===item.id)?.market;
 if(market)return <EditCategory data={data} id={market} done={done}/>;
 const noun=nouns[kind],path="books/"+book.id+"/records/"+kind+"/"+item.id;
 const linked=kind==="sections"&&item.real_account_id;
 const action=restore?"restore":"archive",verb=restore?"Restore":"Delete";
 const funded=kind==="sections"&&balance!==undefined&&BigInt(balance)!==0n;
 const canMove=funded&&item.type==="bank"&&BigInt(balance)>0n&&data.sections.some(s=>s.type==="bank"&&s.id!==item.id);
 function finish(close:()=>void,redirect=false){
  close();
  if(redirect&&back)location.assign(back);
  else done();
 }
 return <div className="record-actions">
  {!restore&&kind!=="loans"&&<Modal label={"Edit "+noun} trigger={<><Pencil/>Edit{kind==="parties"?" name":""}</>}>{close=>
   <SubmitForm button="Save name" submit={fields=>api(path,{action:"rename",name:fields.name,holder:fields.holder?.trim()||undefined})} after={()=>finish(close)}>
    <label>Name<input name="name" defaultValue={item.name} required maxLength={kind==="methods"?40:kind==="headings"?60:80}/></label>
    {(kind==="accounts"||kind==="sections"&&item.type==="bank")&&<label>Account holder<input name="holder" defaultValue={item.holder_name??""} maxLength={80} required={kind==="accounts"||!!item.holder_name}/><small>Use the same full name on the IPO application and bank account.</small></label>}
    {kind==="accounts"&&<small>This name changes everywhere this application account is used in this book.</small>}
    {kind==="parties"&&<small>This changes the contact’s name across this book, including loans and IPOs.</small>}
   </SubmitForm>}</Modal>}
  {linked&&!restore&&<Modal label="Unlink bank" trigger={<><Unlink/>Unlink</>}>{close=>
   <SubmitForm button="Unlink bank" submit={()=>api(path,{action:"unlink"})} after={()=>finish(close)}>
    <p>Disconnect {item.name} from the shared bank registration? Balances and transactions stay in this book.</p>
    <button type="button" onClick={close}>Cancel</button>
   </SubmitForm>}</Modal>}
  {kind!=="accounts"&&kind!=="rounds"&&<Modal label={verb+" "+noun} trigger={<>{restore?<Undo2/>:<Trash2/>}{verb}{kind==="parties"||kind==="loans"?" "+noun:""}</>}>{close=>
   <><strong>{item.name}</strong>
    {!restore&&funded?<><p>This account holds <b>{money(book,balance)}</b>. Bring the balance to zero before deleting it.</p>
     {item.type==="bank"&&<p>{canMove?"Transfer the money below.":"Move the funds to another account. Add a second bank first if needed."} For a mistaken entry, choose Delete on the transaction and review its reversal.</p>}
     {canMove&&<Entry data={data} locked initial="money.transfer" preset={{bank:item.id,amountMinor:decimalAmount(balance,book.decimals)}} done={()=>finish(close)}/>}
     <button onClick={close}>Close</button></>:
    <SubmitForm button={verb+" "+noun} submit={()=>api(path,{action})} after={()=>finish(close,!restore)}>
     <p>{restore?"Return this item to the active list?":warnings[kind]}</p>
     {!restore&&<small>Restore it from Setup → Manage records → Deleted items.</small>}
     <button type="button" onClick={close}>Cancel</button>
    </SubmitForm>}
   </>}</Modal>}
 </div>;
}

export function RecordManager({data,done}:Props){
 const groups:[RecordKind,string,Option[]][]=[
  ["sections","Accounts and sections",data.sections],["headings","Categories",data.headings],
  ["banks","My registered banks",data.realAccounts],["purposes","Savings goals",data.purposes],
  ["parties","Contacts and borrowers",data.parties],["methods","My payment methods",data.paymentMethods],
  ["deals","IPO partnerships",data.deals.filter(d=>!d.mirror)],["loans","Loans",data.loans]
 ];
 return <details className="records"><summary>Manage records</summary>
  <details><summary>Deleted items ({data.deletedRecords.length})</summary>
   {data.deletedRecords.map(item=><div className="record-row" key={item.kind+item.id}>
    <span>{item.name}<small>{nouns[item.kind]} {item.detail}</small></span>
    <RecordActions data={data} done={done} kind={item.kind} item={item} restore/>
   </div>)}
   <p>Restore individual IPO deals and application accounts inside their IPO partnership. Restore reversed entries in Timeline.</p>
  </details>
  {data.pendingInvitations.length>0&&<details><summary>Pending invitations ({data.pendingInvitations.length})</summary>
   {data.pendingInvitations.map(invite=><div key={invite.id} className="record-row">
    <span>{invite.name}<small>{invite.kind.replaceAll("_"," ")} · {invite.status} · {new Date(invite.created_at).toLocaleString("en-GB")}</small></span>
    <div className="record-actions"><Modal label="Delete invitation" trigger={<><Trash2/>Delete</>}>{close=>
     <SubmitForm button="Revoke invitation" submit={()=>api("invitations/decide",{id:invite.id,action:"revoke"})} after={()=>{close();done();}}>
      <p>Revoke the {invite.kind.replaceAll("_"," ")} invitation for {invite.name}? To change the recipient or role, create a new invitation after revoking this one.</p>
      <button type="button" onClick={close}>Cancel</button>
     </SubmitForm>}</Modal></div>
   </div>)}
  </details>}
  {groups.map(([kind,title,items])=>items.length>0&&<details key={kind}><summary>{title} ({items.length})</summary>
   <Rearrange title={title} list={kind==="banks"||kind==="methods"?kind:data.book.id+":"+kind} items={items}/>
   {items.map(item=><div className="record-row" key={item.id}>
    <span>{kind==="deals"?<a href={"/workspace?book="+data.book.id+"&tab=deals&ipo="+item.id}>{item.name}</a>:item.name}
     <small>{item.type==="physical"?data.categoryNames.commodities:item.type??item.status}</small></span>
    <RecordActions data={data} done={done} kind={kind} item={item}/>
   </div>)}
  </details>)}
 </details>;
}

type Transaction={id:string;item:string;happened_on:string;amount_minor:string|null;is_reversed:boolean;correctable?:boolean;editable?:boolean};
export function TransactionActions({data,done,row}:Props&{row:Transaction}){
 const valuation=row.item==="valuation";
 if(!data.book.writable||(valuation?!data.valuations.some(v=>v.id===row.id):!row.correctable))return null;
 function control(verb:"Edit"|"Delete"|"Restore"){
  const edit=verb==="Edit";
  const preset:Record<string,string>={occurredOn:row.happened_on};
  if(valuation){
   preset.valuation=row.id;
   preset.valueAction=edit?"replace":"void";
  }else preset.entry=row.id;
  if(edit&&row.amount_minor!==null)preset[valuation?"valueMinor":"amountMinor"]=decimalAmount(row.amount_minor,data.book.decimals);
  return <Modal label={verb+(valuation?" valuation":" transaction")} trigger={<>{edit?<Pencil/>:verb==="Restore"?<Undo2/>:<Trash2/>}{verb}</>}>
   {close=><><p>{day(row.happened_on)} · {row.amount_minor!==null?money(data.book,row.amount_minor):"Voided"}</p>
    <p>{verb==="Delete"?"This reverses the effect on balances. ":""}Review the changes before confirming. The original stays in Timeline.</p>
    <Entry data={data} locked initial={valuation?"asset.correct_value":edit?"entry.amend":verb==="Restore"?"entry.restore":"entry.archive"}
     preset={preset} done={()=>{close();done();}}/></>}
  </Modal>;
 }
 return <div className="record-actions compact">
  {valuation?<>{control("Edit")}{row.amount_minor!==null&&control("Delete")}</>:row.is_reversed?control("Restore"):<>{row.editable&&control("Edit")}{control("Delete")}</>}
 </div>;
}
