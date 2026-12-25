// The ledger stores debits as positive and credits as negative. A review
// describes the change in a particular balance, or the impact on profit.
const accounts:Record<string,[string,1|-1]>={
 cash:["Bank or cash balance",1],
 asset_cost:["Investment at cost",1],
 external_debt:["Borrowed principal outstanding",-1],
 opening_claim:["Amount still receivable",1],
 opening_ipo:["Opening IPO balance",1],
 on_hold:["Money on hold",1],
 ipo_blocked:["Money blocked for the IPO",1],
 ipo_shares:["Cost of unsold IPO shares",1],
 loan_receivable:["Principal still owed by borrower",1],
 deal_sent:["Our funds held by partner",1],
 deal_settlement:["Amount due from partner",1],
 member_payable:["Reimbursement owed to member",-1],
 held_for_side:["Principal held for partner",-1],
 deal_pending:["IPO result awaiting split",-1],
 funder_at_risk:["Co-funder principal on loan",-1],
 funder_payable:["Amount owed to co-funder",-1],
 capital_contribution:["Member capital",-1],
 capital_withdrawal:["Capital withdrawn",-1],
 capital_payout:["Profit paid out",-1],
 capital_allocation:["Member’s share of the result",-1],
 profit_allocated:["Profit left to allocate",-1],
 opening_difference:["Unassigned opening balance",-1],
 interest_income:["Interest income",-1],
 investment_gain:["Realised investment gain or loss",-1],
 deal_profit:["Our share of the IPO result",-1],
 other_income:["Other income",-1],
 prior_profit:["Profit or loss brought forward",-1],
 spending:["Expenses and charges",-1],
 loan_writeoff:["Loan write-off",-1]
};

export function balanceEffect(code:string,amount:string,kind?:string){
 const [label,direction]=accounts[code]??["Balance change",1];
 const value=BigInt(amount)*BigInt(direction);
 if(code==="ipo_shares"&&kind==="deal_allot")return {label:"Total allotment cost",value};
 if(code==="deal_settlement"){
  if(kind==="deal_settle")return {label:value>0n?"Settlement paid":"Settlement received",value:-value};
  if(kind==="deal_finalise")return {label:value<0n?"Amount we owe":"Amount owed to us",value:value<0n?-value:value};
  return {label:"Change in net amount receivable",value};
 }
 return {label,value};
}

export function bankChanges(lines:{account:string;amount_minor:string;section_id?:string}[]){
 const changes=new Map<string,bigint>();
 for(const line of lines){
  if(line.account!=="cash"||!line.section_id)continue;
  changes.set(line.section_id,(changes.get(line.section_id)??0n)+BigInt(line.amount_minor));
 }
 return changes;
}

export function netResult(outcome:{share:string}[]){
 return outcome.reduce((sum,side)=>sum+BigInt(side.share),0n);
}
