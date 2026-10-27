import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,readdir,mkdtemp,mkdir,copyFile,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build } from '../scripts/build.js';
const root=fileURLToPath(new URL('../',import.meta.url));
async function listFiles(dir){const out=[];for(const d of await readdir(dir,{withFileTypes:true})){const path=join(dir,d.name);out.push(...(d.isDirectory()?await listFiles(path):[path]));}return out;}
test('real snapshot builds readable atlas, search, real detail, companies, and an actual 404 document',async()=>{
  const result=await build({siteUrl:'https://atlas.example'});
  const jobs=JSON.parse(await readFile(join(root,'data/jobs.json'))).filter(j=>j.status==='active'&&j.classification.decision==='publish');
  assert.ok(jobs.length>0,'At least one genuine current job is required for acceptance');
  const homepage=await readFile(join(root,'dist/index.html'),'utf8');
  const search=await readFile(join(root,'dist/jobs/index.html'),'utf8');
  assert.ok(homepage.includes(`${result.active_jobs} einzigartige Stellen`));
  assert.ok(search.includes(`${result.active_jobs} offene Stellen`));
  const version=search.match(/search\.js\?v=([a-f0-9]{12})/)?.[1];assert.ok(version,'versioned browser entry point');
  for(const name of ['search.js','filter.js'])assert.ok((await readFile(join(root,'dist/assets',name),'utf8')).includes(`skills.js?v=${version}`),'module graph shares the asset version');
  const job=jobs[0];const detail=await readFile(join(root,'dist/jobs',job.slug,'index.html'),'utf8');
  assert.ok(detail.includes(job.apply_url.replace(/&/g,'&amp;')));assert.ok(detail.includes('Zuletzt bestätigt'));
  assert.ok(!detail.includes('application/ld+json'),'Metadata-only summaries do not qualify for JobPosting');
  const company=JSON.parse(await readFile(join(root,'data/companies.json'))).find(c=>c.id===job.company_id);
  assert.ok((await readFile(join(root,'dist/companies',company.slug,'index.html'),'utf8')).includes(job.slug));
  const missing=await readFile(join(root,'dist/404.html'),'utf8');assert.ok(missing.includes('404 /'));assert.ok(missing.includes('noindex,follow'));
  const index=JSON.parse(await readFile(join(root,'dist/data/search-index.json')));assert.equal(index.length,result.active_jobs);assert.ok(index.every(j=>!('description' in j)&&!('description_or_summary' in j)));
  const files=await listFiles(join(root,'dist'));
  assert.ok(files.every(f=>!/(?:node_modules|\.github|company-backlog|source-state|operator\.json|review\.json|\.env|\.git|\.map$)/.test(f)));
  for(const file of files) {
    const text=await readFile(file,'utf8');
    // Supabase is also a genuine employer in the source registry. Reject old
    // backend/deployment configuration, rather than legitimate company names.
    assert.ok(!/biojob|biotech|supabase\.co\b|@supabase\/|supabase-js|SUPABASE_(?:URL|ANON|SERVICE)|vercel\.app|VERCEL_(?:URL|ENV|TOKEN)|\/api\//i.test(text),file);
    assert.ok(!/fixture-|example\.com\/job|ghp_[A-Za-z0-9]|gho_[A-Za-z0-9]|CLOUDFLARE_API_TOKEN=\S/.test(text),file);
  }
  assert.ok((await readFile(join(root,'dist/sitemap.xml'),'utf8')).includes('https://atlas.example/jobs/'));
});
test('public build is deterministic and excludes internal attempt timestamps and missing counters',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'atlas-build-'));
  try{
    for(const dir of ['data','public/assets','src/lib'])await mkdir(join(temp,dir),{recursive:true});
    for(const file of await listFiles(join(root,'data')))await copyFile(file,join(temp,'data',file.split('/').at(-1)));
    for(const file of await listFiles(join(root,'public')))await copyFile(file,join(temp,'public',file.slice(join(root,'public').length+1)));
    await copyFile(join(root,'src/lib/search.js'),join(temp,'src/lib/search.js'));
    await copyFile(join(root,'src/lib/skills.js'),join(temp,'src/lib/skills.js'));
    const before=await build({rootDir:temp,siteUrl:'https://atlas.example',now:'2026-10-26T12:00:00Z'});
    const states=JSON.parse(await readFile(join(temp,'data/source-state.json')));
    for(const state of Object.values(states)) {state.last_attempt='2026-10-26T23:59:59Z';state.etag='internal-new-etag';}
    await writeFile(join(temp,'data/source-state.json'),JSON.stringify(states));
    const jobs=JSON.parse(await readFile(join(temp,'data/jobs.json')));for(const j of jobs)j.missing_count=1;
    await writeFile(join(temp,'data/jobs.json'),JSON.stringify(jobs));
    const after=await build({rootDir:temp,siteUrl:'https://atlas.example',now:'2026-10-26T12:00:00Z'});
    assert.equal(before.public_hash,after.public_hash);
  }finally{await rm(temp,{recursive:true,force:true});}
});
