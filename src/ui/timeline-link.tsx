import type {ReactNode} from "react";

export function TimelineLink({book,filters,children}:{book:string;filters:Record<string,string>;children:ReactNode}){
 return <a href={"/workspace?"+new URLSearchParams({book,tab:"timeline",...filters})}>{children}</a>;
}
