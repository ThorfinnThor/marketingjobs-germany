import { readFile,readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const base=new URL('../dist/',import.meta.url);
const scripts=(await readdir(new URL('assets/',base))).filter(f=>f.endsWith('.js'));
const ownJs=(await Promise.all(scripts.map(f=>readFile(new URL(`assets/${f}`,base))))).reduce((n,b)=>n+gzipSync(b).length,0);
const index=gzipSync(await readFile(new URL('data/search-index.json',base))).length;
const css=gzipSync(await readFile(new URL('assets/styles.css',base))).length;
if(ownJs>80000||index>500000)throw new Error(`Budget überschritten: JS ${ownJs}, Index ${index}`);
console.log(JSON.stringify({initial_js_gzip_bytes:ownJs,search_index_gzip_bytes:index,css_gzip_bytes:css,js_limit_bytes:80000,index_limit_bytes:500000}));
