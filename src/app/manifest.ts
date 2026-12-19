import type {MetadataRoute} from "next";
export default function manifest():MetadataRoute.Manifest{return {name:"War Machine",short_name:"War Machine",id:"/",start_url:"/workspace",display:"standalone",background_color:"#f8fbff",theme_color:"#79c0f6",icons:[192,512].map(n=>({src:`/icons/app-${n}.png?v=2`,sizes:`${n}x${n}`,type:"image/png"}))};}
