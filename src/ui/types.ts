export interface Option {id:string;name:string;type?:string;role?:string;status?:string}
export interface Book extends Option {currency:string;start_date:string|null;kind:string;time_zone:string;writable:boolean;member_id:string;decimals:number}
export interface BookData {book:Book;totals:Record<string,string>;sections:Option[];members:Option[];purposes:Option[];parties:Option[];loans:Option[]}
export interface Profile {name:string;username:string;status:string;city:string|null;bio:string|null;name_searchable:boolean;trust_visible:boolean}
export interface Invitation {id:string;bookName?:string;kind:string;inviter?:string}
export interface HomeData {books:Book[];invites:Invitation[];shared:import("./shared-loans").BorrowedLoan[]}
export interface Preview {title:string;details:Record<string,string>;effects:{account:string,amount_minor:string,section_id?:string,member_id?:string}[];values:{section_id:string,value_minor:string}[];after:{section:string,balance:string}[];split?:{members:{id:string,amount:string}[]};approval:string|null}
