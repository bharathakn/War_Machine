export const categoryNames={
 ipo:"IPOs",india:"Indian Stock Market",us:"US Stock Market",commodities:"Commodities",
 loans:"Loans",cash:"Cash & Bank",other:"Other investments",hold:"Money on hold"
};
export type CategoryId=keyof typeof categoryNames;
export function marketId(name:string){
 return (["india","us"] as const).find(id=>categoryNames[id].toLowerCase()===name.toLowerCase());
}
