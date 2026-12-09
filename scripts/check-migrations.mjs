import {readFile,readdir} from "node:fs/promises";
const root=new URL("../db/migrations/",import.meta.url);
for(const name of await readdir(root)){
 if(!/^\d+_\w+\.sql$/.test(name)||parseInt(name,10)<=18)continue;
 const source=await readFile(new URL(name,root),"utf8");
 // Migrations may define functions whose normal operation changes data.
 const statements=source.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g," ").replace(/--[^\n]*|\/\*[\s\S]*?\*\//g," ").replace(/'(?:''|[^'])*'/g," ");
 if(/\b(?:drop|truncate|rename)\b|\bdelete\s+from\b|\bupdate\s+app\.|\balter\s+column\b[^;]*\btype\b|\bdisable\s+(?:trigger|row\s+level\s+security)\b/i.test(statements)&&!/^-- Reviewed contract step: .{12,}$/m.test(source))throw new Error("Non-additive migration needs a reviewed contract step: "+name);
}
console.log("Additive migration checks passed.");
