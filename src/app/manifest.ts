import type {MetadataRoute} from "next";
export default function manifest():MetadataRoute.Manifest{return {name:"War Machine",short_name:"War Machine",id:"/",start_url:"/workspace",display:"standalone",background_color:"#eef4e8",theme_color:"#124a34",icons:[192,512].map(n=>({src:`/icons/app-${n}.png`,sizes:`${n}x${n}`,type:"image/png"}))};}
