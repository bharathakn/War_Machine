import {Pencil} from "lucide-react";
import {categoryNames,type CategoryId} from "@/contracts/categories";
import {SubmitForm} from "./forms";
import {api} from "./http";
import {Modal} from "./ledger-view";
import type {BookData} from "./types";

export function EditCategory({data,id,done}:{data:BookData;id:CategoryId;done:()=>void}){
 if(!data.book.writable)return null;
 return <div className="record-actions">
  <Modal label="Edit category" trigger={<><Pencil/>Edit</>}>{close=>
   <SubmitForm button="Save name" submit={fields=>api("books/"+data.book.id+"/category-name",{category:id,name:fields.name})} after={()=>{close();done();}}>
    <label>Category name<input name="name" defaultValue={data.categoryNames[id]} required maxLength={60}/></label>
    <small>This changes the name in {data.book.name} only. The default name is {categoryNames[id]}.</small>
   </SubmitForm>}
  </Modal>
 </div>;
}
