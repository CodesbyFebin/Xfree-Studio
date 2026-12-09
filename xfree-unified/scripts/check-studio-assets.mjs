import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'www-marketing/dist');
let checked=0; const errors=[];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(e.name.endsWith('.html')){const html=fs.readFileSync(f,'utf8');for(const m of html.matchAll(/<(?:script|link|img|source)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)){const raw=m[1];if(/^(?:data:|blob:|#)/i.test(raw))continue;const u=new URL(raw,'https://xfree.in/'+path.relative(root,f));if(u.origin!=='https://xfree.in')continue;const dest=path.resolve(root,'.'+decodeURIComponent(u.pathname));checked++;if(!dest.startsWith(root+path.sep)||!fs.existsSync(dest))errors.push(`${path.relative(root,f)}: ${raw}`);}}}}
walk(path.join(root,'studio'));console.log(JSON.stringify({checked,errors},null,2));if(errors.length||!checked)process.exitCode=1;
