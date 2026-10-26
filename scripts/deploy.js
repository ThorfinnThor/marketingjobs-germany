import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const origin=process.env.SITE_URL;
if(!origin||!origin.startsWith('https://')||new URL(origin).pathname!=='/')throw new Error('SITE_URL mit tatsächlicher HTTPS-Worker-Origin setzen');
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
if(!html.includes(`href="${origin.replace(/\/$/,'')}/"`))throw new Error('Build-Canonical stimmt nicht mit SITE_URL überein; neu bauen');
const result=spawnSync('npx',['--no-install','wrangler','deploy'],{stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
process.exit(result.status??1);
