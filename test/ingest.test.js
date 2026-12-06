import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parsePersonio } from '../src/ingest/adapters/personio.js';
import { parseAshby } from '../src/ingest/adapters/ashby.js';
import { fetchBoard } from '../src/ingest/adapters/index.js';
import { parsePersonioBoard,parsePersonioDetail } from '../src/ingest/adapters/personio-html.js';
import { HttpClient,publicAddress,allowedUrl,robotsAllowed,PartialError } from '../src/ingest/http.js';
import { normalizeJob } from '../src/lib/normalize.js';
import { ingest } from '../src/ingest/run.js';
const xml=await readFile(new URL('./fixtures/personio.xml',import.meta.url),'utf8');
const ashby=JSON.parse(await readFile(new URL('./fixtures/ashby.json',import.meta.url)));
const source={id:'fixture-personio',company_id:'fixture',board_url:'https://example.com',endpoint:'https://example.com/xml',allowed_hosts:['example.com'],ats:'personio',enabled:true,approval:'metadata-only-approved',official_link_verified:true,endpoint_verified_at:'2026-10-26',terms_reviewed_at:'2026-10-26'};

test('daily empty-employer watch discovers new roles without waiting for weekly rediscovery',async()=>{
 const root=await mkdtemp(join(tmpdir(),'atlas-empty-daily-'));await mkdir(join(root,'data'));
 const watched={...source,check_empty_daily:true},values={sources:[watched],companies:[{id:'fixture',name:'Fixture',slug:'fixture'}],jobs:[],review:[],'source-state':{[source.id]:{status:'complete',complete_snapshot:true,raw_count:1,accepted_count:0,last_success:'2026-12-05T16:00:00Z'}}};
 for(const[n,v]of Object.entries(values))await writeFile(join(root,`data/${n}.json`),JSON.stringify(v));let requests=0;
 const client={get:async u=>{requests++;return{status:200,body:u.endsWith('robots.txt')?'User-agent: *\nAllow: /':xml,headers:{}};},metrics:()=>({requests})};
 try{const r=await ingest({rootDir:root,client,now:'2026-12-06T00:00:00Z'});assert.equal(r.attempted,1);assert.equal(r.successful,1);const jobs=JSON.parse(await readFile(join(root,'data/jobs.json')));assert.ok(jobs.some(j=>j.source_id===source.id));}finally{await rm(root,{recursive:true,force:true});}
});

test('bounded daily ingestion reaches an overdue empty employer before recently refreshed open boards',async()=>{
  const root=await mkdtemp(join(tmpdir(),'atlas-fair-refresh-'));await mkdir(join(root,'data'));
  const overdue={...source,id:'old-empty',endpoint:'https://example.com/old.xml'},recent={...source,id:'recent-open',endpoint:'https://example.com/recent.xml'};
  const j=normalizeJob(parsePersonio(xml,recent)[0],recent,'2026-12-01T00:00:00Z');
  const values={sources:[recent,overdue],companies:[{id:'fixture',name:'Fixture',slug:'fixture'}],jobs:[j],review:[],'source-state':{'old-empty':{status:'complete',complete_snapshot:true,accepted_count:0,raw_count:1,last_success:'2026-10-28T00:00:00Z'},'recent-open':{status:'complete',complete_snapshot:true,accepted_count:1,raw_count:1,last_success:'2026-12-01T00:00:00Z'}}};
  for(const [name,data] of Object.entries(values))await writeFile(join(root,`data/${name}.json`),JSON.stringify(data));
  let boards=0;const calls=[];
  const client={get:async url=>{if(url.endsWith('robots.txt'))return{status:200,body:'User-agent: *\nAllow: /',headers:{}};calls.push(url);if(++boards>1)throw new PartialError('Request-/Laufzeitbudget erreicht');return{status:200,body:xml,headers:{}};},metrics:()=>({requests:boards+1,duration_ms:1})};
  try{
    await ingest({rootDir:root,client,now:'2026-12-02T00:00:00Z'});
    const state=JSON.parse(await readFile(join(root,'data/source-state.json'))),jobs=JSON.parse(await readFile(join(root,'data/jobs.json')));
    assert.equal(calls[0],overdue.endpoint);assert.equal(state['old-empty'].status,'complete');assert.ok(state['old-empty'].accepted_count>0);
    assert.equal(state['recent-open'].status,'partial');assert.ok(jobs.some(row=>row.id===j.id),'recent open snapshot survives bounded failure');
  }finally{await rm(root,{recursive:true,force:true});}
});

test('Personio fixture preserves multi-location and avoids createdAt as datePosted',()=>{
  const rows=parsePersonio(xml,source);assert.equal(rows.length,1);assert.equal(rows[0].date_posted,null);assert.equal(rows[0].locations.length,2);
  assert.ok(rows[0].description.includes('Google Ads'));assert.equal(rows[0].employment_type,'Vollzeit');
});
test('Personio rejects HTML, truncation, malformed XML and entities',()=>{
  for(const body of ['<html>not a feed</html>',xml.slice(0,-20),xml.replace('</name>','</bad>'),'<!DOCTYPE foo [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+xml])assert.throws(()=>parsePersonio(body,source));
});
test('observed Personio HTML template requires complete counted board and matching structured detail',()=>{
  const html='<span class="page_jobsGroupCount__abc">1</span><a class="page_job__a job-box" href="/job/42"><h3>Junior Performance Marketing Manager</h3></a>';
  const rows=parsePersonioBoard(html,source);assert.equal(rows.length,1);
  assert.throws(()=>parsePersonioBoard(html.replace('>1</span>','>2</span>'),source),/unvollständig/);
  const detail='<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',title:rows[0].title,description:'Your responsibilities: Google Ads campaigns.',datePosted:'2026-10-01',jobLocation:{address:{addressLocality:'Berlin',addressCountry:'DE'}}})+'</script>';
  assert.equal(parsePersonioDetail(detail,rows[0]).locations[0].city,'Berlin');
  assert.throws(()=>parsePersonioDetail(detail,{...rows[0],title:'Different role'}),/Titelkonflikt/);
});
test('Ashby fixture preserves locations and explicit DE eligibility without foreign leakage',()=>{
  const rows=parseAshby(ashby);assert.equal(rows.length,1);
  const job=normalizeJob(rows[0],{...source,ats:'ashby'},'2026-10-26T00:00:00Z');assert.deepEqual(job.locations.map(l=>l.city),['Berlin']);assert.deepEqual(job.eligible_countries,['DE']);
});
test('incomplete Ashby pagination is never successful empty',()=>{
  assert.throws(()=>parseAshby({jobs:[],moreDataAvailable:true}),/Unvollständig/);
  assert.throws(()=>parseAshby({error:'blocked'}));
});
test('conditional board request only accepts 304 with complete persisted data',async()=>{
  const client={get:async()=>({status:304,headers:{},body:''})};
  await assert.rejects(fetchBoard(source,client,{}),/304/);
  assert.equal((await fetchBoard(source,client,{complete_snapshot:true,etag:'etag'})).status,'not_modified');
});
test('SSRF blocks private IPs, credentials, unapproved redirects and non-HTTPS crawls',()=>{
  for(const ip of ['127.0.0.1','10.0.0.1','192.168.1.1','169.254.169.254','172.16.0.1','100.64.0.1','::1','::ffff:127.0.0.1','fe80::1','fc00::1','2001:db8::1'])assert.equal(publicAddress(ip),false,ip);
  assert.equal(publicAddress('1.1.1.1'),true);
  for(const url of ['http://example.com','https://localhost','https://user:pass@example.com','https://127.0.0.1','https://example.com:8080'])assert.throws(()=>allowedUrl(url,['example.com']));
});
test('DNS is validated and malicious redirect targets are checked before another request',async()=>{
  const client=new HttpClient({spacing:0,resolve:async()=>[{address:'1.1.1.1',family:4}],transport:async()=>({status:302,headers:{location:'https://localhost/private'},body:''})});
  await assert.rejects(client.get(source.endpoint,{hosts:['example.com']}),/nicht freigegeben/);assert.equal(client.requests,1);
  const privateClient=new HttpClient({spacing:0,resolve:async()=>[{address:'127.0.0.1',family:4}],transport:async()=>assert.fail('should not connect')});
  await assert.rejects(privateClient.get(source.endpoint,{hosts:['example.com']}),/DNS-Adresse/);
});
test('global and per-host request concurrency are bounded',async()=>{
  let active=0,max=0;const hosts=new Map();let hostMax=0;
  const client=new HttpClient({spacing:0,resolve:async()=>[{address:'1.1.1.1',family:4}],transport:async u=>{active++;max=Math.max(max,active);hosts.set(u.hostname,(hosts.get(u.hostname)||0)+1);hostMax=Math.max(hostMax,hosts.get(u.hostname));await new Promise(r=>setTimeout(r,5));active--;hosts.set(u.hostname,hosts.get(u.hostname)-1);return {status:200,headers:{},body:''};}});
  await Promise.all(Array.from({length:10},(_,i)=>client.get(`https://${i%4}.example.com/`,{hosts:Array.from({length:4},(_,n)=>`${n}.example.com`)})));
  assert.ok(max<=3);assert.equal(hostMax,1);
});
test('bounded retries respect Retry-After and total request budget',async()=>{
  const waits=[];const client=new HttpClient({spacing:0,sleep:async ms=>waits.push(ms),resolve:async()=>[{address:'1.1.1.1',family:4}],transport:async()=>({status:429,headers:{'retry-after':'2'},body:''})});
  await assert.rejects(client.get(source.endpoint,{hosts:['example.com']}),/HTTP 429/);assert.equal(client.requests,3);assert.deepEqual(waits,[2000,2000]);
  const budget=new HttpClient({maxRequests:0});await assert.rejects(budget.get(source.endpoint,{hosts:['example.com']}),PartialError);
});
test('robots combines groups and chooses longest matching rule',()=>{
  assert.equal(robotsAllowed('User-agent: *\nDisallow: /\nAllow: /xml','/xml'),true);
  assert.equal(robotsAllowed('User-agent: *\nDisallow: /xml','/xml'),false);
  assert.equal(robotsAllowed('User-agent: *\nDisallow: /\nUser-agent: MarketingJobAtlas\nAllow: /','/xml'),true);
});
test('end-to-end ingestion retains data on errors and quarantines first suspicious empty feed',async()=>{
  const root=await mkdtemp(join(tmpdir(),'atlas-test-'));await mkdir(join(root,'data'));
  const j=normalizeJob(parsePersonio(xml,source)[0],source,'2026-10-26T00:00:00Z');
  const values={sources:[source],companies:[{id:'fixture',name:'Fixture',slug:'fixture'}],jobs:[j],review:[],'source-state':{[source.id]:{complete_snapshot:true,raw_count:1,status:'complete'}}};
  for(const [name,data] of Object.entries(values))await writeFile(join(root,`data/${name}.json`),JSON.stringify(data));
  const client={get:async url=>{if(url.endsWith('robots.txt'))return {status:200,body:'User-agent: *\nAllow: /',headers:{}};throw new Error('HTTP 503');},metrics:()=>({requests:2,duration_ms:1})};
  try{
    await ingest({rootDir:root,client,now:'2026-10-26T12:00:00Z'});
    assert.deepEqual(JSON.parse(await readFile(join(root,'data/jobs.json'))),[j]);
    client.get=async url=>({status:200,body:url.endsWith('robots.txt')?'User-agent: *\nAllow: /':'<workzag-jobs></workzag-jobs>',headers:{}});
    await ingest({rootDir:root,client,now:'2026-10-26T13:00:00Z'});
    const state=JSON.parse(await readFile(join(root,'data/source-state.json')));assert.equal(state[source.id].status,'review');
    assert.deepEqual(JSON.parse(await readFile(join(root,'data/jobs.json'))),[j]);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('source-specific review changes invalidate conditional feeds before reconfirming stored jobs',async()=>{
  const root=await mkdtemp(join(tmpdir(),'atlas-config-'));await mkdir(join(root,'data'));
  const values={sources:[source],companies:[{id:'fixture',name:'Fixture',slug:'fixture'}],jobs:[],review:[],'source-state':{}};
  for(const [name,data] of Object.entries(values))await writeFile(join(root,`data/${name}.json`),JSON.stringify(data));
  const requests=[];
  const client={get:async(url,options)=>{
    if(url.endsWith('robots.txt'))return {status:200,body:'User-agent: *\nAllow: /',headers:{}};
    requests.push(options.headers);
    return options.headers['if-none-match']?{status:304,body:'',headers:{}}:{status:200,body:xml,headers:{etag:'same-feed'}};
  },metrics:()=>({requests:2,duration_ms:1})};
  try{
    await ingest({rootDir:root,client,now:'2026-10-26T12:00:00Z'});
    const id=parsePersonio(xml,source)[0].id;
    await writeFile(join(root,'data/sources.json'),JSON.stringify([{...source,withheld_job_ids:[String(id)]}]));
    await ingest({rootDir:root,client,now:'2026-10-27T12:00:00Z'});
    assert.equal(requests.length,2);assert.equal(requests[1]['if-none-match'],undefined);
    const jobs=JSON.parse(await readFile(join(root,'data/jobs.json')));
    assert.equal(jobs[0].status,'review');
  }finally{await rm(root,{recursive:true,force:true});}
});

test('bounded daily retries rotate toward oldest open snapshots instead of starving later names',async()=>{
  const root=await mkdtemp(join(tmpdir(),'atlas-fair-refresh-'));await mkdir(join(root,'data'));
  const ids=['a-recent','b-recent','c-recent','z-oldest'],sources=ids.map(id=>({...source,id,endpoint:'https://example.com/'+id+'/xml'}));
  const state=Object.fromEntries(ids.map(id=>[id,{complete_snapshot:true,raw_count:1,accepted_count:1,status:'complete',last_success:id==='z-oldest'?'2026-10-25T00:00:00Z':'2026-10-26T00:00:00Z'}]));
  const values={sources,companies:[{id:'fixture',name:'Fixture',slug:'fixture'}],jobs:sources.map(s=>normalizeJob(parsePersonio(xml,s)[0],s,'2026-10-26T00:00:00Z')),review:[],'source-state':state};
  for(const [name,data] of Object.entries(values))await writeFile(join(root,`data/${name}.json`),JSON.stringify(data));
  let accepted=0;const client={get:async url=>{if(url.endsWith('robots.txt'))return{status:200,body:'User-agent: *\nAllow: /',headers:{}};if(accepted++>=1)throw new PartialError('Request-/Laufzeitbudget erreicht');return{status:200,body:xml,headers:{}};},metrics:()=>({requests:1,duration_ms:1})};
  try{
    await ingest({rootDir:root,client,now:'2026-10-27T12:00:00Z'});
    let result=JSON.parse(await readFile(join(root,'data/source-state.json')));assert.equal(result['z-oldest'].last_success,'2026-10-27T12:00:00Z');assert.equal(result['a-recent'].status,'partial');
    accepted=0;await ingest({rootDir:root,client,now:'2026-10-28T12:00:00Z'});
    result=JSON.parse(await readFile(join(root,'data/source-state.json')));assert.equal(result['a-recent'].last_success,'2026-10-28T12:00:00Z');assert.equal(result['z-oldest'].last_success,'2026-10-27T12:00:00Z');
  }finally{await rm(root,{recursive:true,force:true});}
});
