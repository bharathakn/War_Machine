import type {Payload} from "../../contracts/commands.ts";
type Native={native_minor?:string,native_currency?:string,fx_rate?:string};
export type Line=Native & {movement_native_abs?:string,movement_fx_rate?:string,account:string,amount_minor:string,quantity?:string,section_id?:string,purpose_id?:string,member_id?:string,loan_id?:string,funder_id?:string,deal_id?:string,side_id?:string,round_id?:string,application_id?:string,value_delta?:string};
export type Valuation=Native & {section_id:string,as_of:string,value_minor:string|null,quantity?:string,supersedes_id?:string};
export type Recipe={kind:string,lines:Line[],values?:Valuation[],approval?:string};
export function derive(type:string,p:Payload,commandId:string,outstanding=0n):Recipe {
  const amount=BigInt(p.amountMinor??0);
  const line=(account:string,n:bigint,dimensions:Omit<Line,"account"|"amount_minor">={}):Line=>({account,amount_minor:String(n),...dimensions});
  const cash=(n:bigint,section_id=p.bank,purpose_id=p.purpose)=>line("cash",n,{section_id,purpose_id});
  const stake=(account:string,n:bigint)=>line(account,n,{member_id:p.member});
  const asset=(n:bigint,delta=n)=>line("asset_cost",n,{section_id:p.asset,value_delta:String(delta)});
  const hold=(n:bigint)=>line("on_hold",n,{section_id:p.hold});
  const loan=(n:bigint)=>line("loan_receivable",n,{loan_id:p.loan??commandId});
  const opening=(n:bigint)=>line("opening_difference",n);
  const val={section_id:p.asset,as_of:p.occurredOn,value_minor:p.valueMinor};
  const recipe=(kind:string,lines:Line[],approval?:string):Recipe=>({kind,lines:lines.filter(l=>BigInt(l.amount_minor)!==0n||BigInt(l.value_delta??0)!==0n),approval});
  switch(type){
    case "setup.opening_cash":return recipe("opening_balance",[cash(amount),opening(-amount)]);
    case "setup.opening_hold":return recipe("opening_balance",[hold(amount),opening(-amount)]);
    case "setup.opening_asset":{const cost=BigInt(p.costMinor);return {...recipe("opening_balance",[asset(cost),opening(-cost)]),values:[val]};}
    case "setup.opening_payable":return recipe("opening_balance",[opening(amount),stake("member_payable",-amount)]);
    case "setup.opening_capital":return recipe("opening_contributions",[opening(amount),stake("capital_contribution",-amount)],"opening_contributions");
    case "setup.classify_difference":{const signed=p.direction==="profit"?amount:-amount;return recipe("opening_classify",[opening(signed),line("prior_profit",-signed)],"opening_classify");}
    case "member.contribute":return recipe("contribution",[cash(amount),stake("capital_contribution",-amount)]);
    case "member.withdraw":return recipe("withdrawal",[stake("capital_withdrawal",amount),cash(-amount)],"withdrawal");
    case "member.payout":return recipe("payout",[stake("capital_payout",amount),cash(-amount)],"payout");
    case "member.out_of_pocket":return recipe("out_of_pocket",[line("spending",amount),stake(p.treatment==="owed_back"?"member_payable":"capital_contribution",-amount)]);
    case "member.reimburse":return recipe("reimbursement",[stake("member_payable",amount),cash(-amount)]);
    case "member.owed_to_contribution":return recipe("reimbursement",[stake("member_payable",amount),stake("capital_contribution",-amount)]);
    case "debt.draw":return recipe("debt_draw",[cash(amount),line("external_debt",-amount,{section_id:p.debt})]);
    case "debt.repay":{
      const interest=BigInt(p.interestMinor??0);
      return recipe("debt_repay",[cash(-amount-interest),line("external_debt",amount,{section_id:p.debt}),line("spending",interest)]);
    }
    case "claim.collect":return recipe("claim_collect",[cash(amount),line("opening_claim",-amount,{section_id:p.claim})]);
    case "ipo.collect":{
      const proceeds=BigInt(p.proceedsMinor);
      return recipe("ipo_collect",[cash(proceeds),line("opening_ipo",-amount,{section_id:p.ipoCarry}),line(proceeds>=amount?"other_income":"spending",amount-proceeds)]);
    }
    case "money.transfer":case "money.change_purpose":{
      const target=type==="money.transfer"?p.otherBank:p.bank;
      if(target===p.bank && p.otherPurpose===p.purpose)throw new Error("SAME_DESTINATION");
      return recipe(type==="money.transfer"?"transfer":"purpose_change",[cash(-amount),line("cash",amount,{section_id:target,purpose_id:p.otherPurpose})]);
    }
    case "money.charge":return recipe("charge",[line("spending",amount),cash(-amount)]);
    case "money.income":return recipe("other_income",[cash(amount),line("other_income",-amount)]);
    case "hold.place":return recipe("hold_place",[hold(amount),cash(-amount)]);
    case "hold.release":return recipe("hold_release",[cash(amount),hold(-amount)]);
    case "hold.forfeit":return recipe("hold_forfeit",[line("spending",amount),hold(-amount)]);
    case "asset.deposit":{
      const fee=BigInt(p.feeMinor??0);
      return recipe("asset_deposit",[asset(amount),cash(-amount-fee),...(fee?[line("spending",fee)]:[])]);
    }
    case "asset.withdraw":{const cost=BigInt(p.principalMinor);return recipe("asset_withdrawal",[cash(amount),asset(-cost,-amount),line("investment_gain",cost-amount,{section_id:p.asset})]);}
    case "asset.update_value":return {...recipe("valuation",[]),values:[val]};
    case "loan.give":return recipe("loan_disbursed",[loan(amount),cash(-amount)]);
    case "setup.opening_loan":return recipe("opening_balance",[loan(amount),opening(-amount)]);
    case "loan.record_payment":{
      const principal=BigInt(p.principalMinor),interest=BigInt(p.interestMinor);
      if(principal>outstanding||!(principal+interest))throw new Error("INVALID_PAYMENT");
      return recipe("loan_payment",[cash(principal+interest),loan(-principal),line("interest_income",-interest,{loan_id:p.loan})]);
    }
    case "loan.close":case "loan.declare_default":{
      const writeOff=type==="loan.declare_default"||p.closeMode==="write_off";
      return recipe("loan_write_off",writeOff?[line("loan_writeoff",outstanding,{loan_id:p.loan}),loan(-outstanding)]:[]);
    }
    default:throw new Error("UNKNOWN_COMMAND");
  }
}
