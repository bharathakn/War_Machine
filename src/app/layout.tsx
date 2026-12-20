import type {Metadata,Viewport} from "next";
import "./style.css";
import "./design.css";
import "./overview.css";
import localFont from "next/font/local";
const geist=localFont({src:"../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",weight:"100 900",display:"swap"});
import {Pwa} from "@/ui/pwa";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:{default:"War Machine · Partnership ledger",template:"%s · War Machine"},description:"Track pooled investments, loans and contributions in a shared ledger.",robots:{index:false,follow:false},manifest:"/manifest.webmanifest",icons:{icon:"/icons/mark.svg?v=2",apple:"/icons/apple.png?v=2"}};
export const viewport:Viewport={width:"device-width",initialScale:1,themeColor:"#79c0f6"};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body className={geist.className}>{children}<Pwa/></body></html>}
