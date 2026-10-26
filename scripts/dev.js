import { createServer } from 'node:http';
import { readFile,stat } from 'node:fs/promises';
import { join,resolve,sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.PORT||4174);
await build({siteUrl:process.env.SITE_URL||`http://localhost:${port}`});
const dist=resolve(root,'dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.xml':'application/xml','.txt':'text/plain; charset=utf-8'};
export async function serve(request,response){
  let path;try{path=decodeURIComponent(new URL(request.url,'http://localhost').pathname);}catch{response.writeHead(400).end();return;}
  const filename=resolve(dist,'.'+path);
  if(!filename.startsWith(dist+sep)&&filename!==dist){response.writeHead(403).end();return;}
  try{
    const info=await stat(filename);
    if(info.isDirectory()&&!path.endsWith('/')){response.writeHead(308,{location:path+'/'}).end();return;}
    const target=info.isDirectory()?join(filename,'index.html'):filename;
    const extension=target.slice(target.lastIndexOf('.'));
    const bytes=await readFile(target);
    response.writeHead(200,{'content-type':types[extension]||'application/octet-stream','x-content-type-options':'nosniff'});
    response.end(request.method==='HEAD'?undefined:bytes);
  }catch{response.writeHead(404,{'content-type':'text/html; charset=utf-8'});response.end(await readFile(join(dist,'404.html')));}
}
createServer(serve).listen(port,'127.0.0.1',()=>console.log(`Local: http://localhost:${port}`));
