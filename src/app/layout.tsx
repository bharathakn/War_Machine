import type {Metadata,Viewport} from "next";
import "./style.css";
import "./design.css";
import {Pwa} from "@/ui/pwa";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:{default:"War Machine · Partnership ledger",template:"%s · War Machine"},description:"Track pooled investments, loans and contributions in a shared ledger.",robots:{index:false,follow:false},manifest:"/manifest.webmanifest",icons:{icon:"/icons/mark.svg",apple:"/icons/apple.png"}};
export const viewport:Viewport={width:"device-width",initialScale:1,themeColor:"#fafbfc"};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}<Pwa/></body></html>}
