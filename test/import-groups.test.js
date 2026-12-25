import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {dailyGroup,resolveGroup} from '../src/ingest/schedule.js';
import {ingest} from '../src/ingest/run.js';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
import {normalizeJob} from '../src/lib/normalize.js';

test('daily workflow crons partition enabled sources exactly once and use one bounded refresh step',async()=>{
 const workflow=await readFile(new URL('../.github/workflows/publish.yml',import.meta.url),'utf8');
 const times=[...workflow.matchAll(/- cron: '([^']+)'/g)].map(m=>m[1]);
 assert.deepEqual(times.map(t=>resolveGroup(t)),['corporate','platforms','platforms-mz','networks','discovery','employers','additional','regional']);
 for(const detail_template of ['mercedes-de','porsche-de','daimler-truck-de','bosch-postings'])
   assert.equal(dailyGroup({ats:'native-approved',detail_template}),'corporate');
 assert.equal(dailyGroup({ats:'recruitee'}),'additional');
 assert.equal(dailyGroup({ats:'native-approved',detail_template:'mahle-de'}),'additional');
 assert.equal(dailyGroup({ats:'yubhub-api'}),'discovery');
 for(const t of times){
   const group=resolveGroup(t);
   assert.ok(workflow.includes('          - '+group+'\n'));
   assert.equal(resolveGroup('',group),group);
 }
 assert.equal(dailyGroup({ats:'personio'}),'platforms');
 assert.equal(dailyGroup({ats:'personio-html'}),'networks');
 assert.equal(dailyGroup({ats:'bite-public'}),'regional');
 assert.equal(dailyGroup({ats:'native-approved'}),'regional');
 assert.equal(dailyGroup({ats:'native-approved',detail_template:'iller-positions'}),'employers');
 assert.equal(dailyGroup({ats:'native-approved',detail_template:'aplantis-positions'}),'employers');
 assert.equal(dailyGroup({ats:'arbeitnow-api'}),'discovery');
 assert.doesNotMatch(workflow,/^          - all$/m);
 assert.match(workflow,/ATLAS_SCHEDULE: \$\{\{ github\.event\.schedule \}\}/);
 assert.equal((workflow.match(/run: npm run ingest/g)||[]).length,1);
 const sources=JSON.parse(await readFile(new URL('../data/sources.json',import.meta.url),'utf8'));
 for(const source of sources.filter(s=>s.enabled))
   assert.equal(times.filter(t=>resolveGroup(t)===dailyGroup(source)).length,1);
 assert.equal(resolveGroup('','platforms'),'platforms');
 assert.equal(resolveGroup(''),'all');
 assert.throws(()=>resolveGroup('17 2 * * *'));
 assert.throws(()=>resolveGroup('','other'));
});

test('XML slots are stable by board name and have room for a full robots and feed pass',async()=>{
 const group=board_identifier=>dailyGroup({ats:'personio',board_identifier});
 for(const name of ['1-team','alpha','Laden'])assert.equal(group(name),'platforms');
 for(const name of ['markt','Zentrale'])assert.equal(group(name),'platforms-mz');
 const sources=JSON.parse(await readFile(new URL('../data/sources.json',import.meta.url),'utf8'));
 for(const name of ['energy','First','Go','raum','Solar'])assert.equal(group(name),'additional');
 for(const slot of ['platforms','platforms-mz','additional']){
  const boards=sources.filter(s=>s.enabled&&dailyGroup(s)===slot);
  assert.ok(boards.length>0&&boards.length*2<=300,slot+' cannot accommodate all board and robots checks');
 }
});

test('scoped import retains other group jobs, states, and review queue, respects empty rotation',async()=>{
 const rootDir=await mkdtemp(join(tmpdir(),'atlas-groups-'));
 const xml=await readFile(new URL('./fixtures/personio.xml',import.meta.url),'utf8');
 const now='2026-12-25T05:10:00.000Z',last='2026-12-25T02:10:00.000Z';
 const a={id:'portal-a',company_id:'abc',ats:'personio',allowed_hosts:['example.com'],board_url:'https://example.com/',endpoint:'https://example.com/xml',enabled:true,approval:'metadata-only-approved',official_link_verified:true,endpoint_verified_at:last,terms_reviewed_at:last,reuse:'metadata-only'};
 const b={...a,id:'regional-b',ats:'regional-commerce',endpoint:'https://example.com/view'};
 const c={...a,id:'empty-c',endpoint:'https://example.com/empty'};
 const r=parsePersonio(xml,a)[0];
 const job=normalizeJob(r,b,last);
 const review=normalizeJob({...r,id:'tbd',title:'Marketing'},b,last);
 review.classification.decision='review';
 const data={sources:[a,b,c],companies:[{id:'abc',slug:'abc',name:'ABC'}],jobs:[job],review:[review],
  'source-state':{[b.id]:{last_success:last,status:'complete',accepted_count:1},[c.id]:{last_success:last,status:'complete',accepted_count:0}}};
 const path=name=>join(rootDir,'data',name+'.json');
 const get=async name=>JSON.parse(await readFile(path(name),'utf8'));
 try{
   await mkdir(join(rootDir,'data'));
   for(const [name,value]of Object.entries(data))await writeFile(path(name),JSON.stringify(value));
   const calls=[];
   const client={get:async url=>{
     calls.push(url);return {status:200,body:url.endsWith('robots.txt')?'User-agent: *\nAllow: /':xml,headers:{}};
   },metrics:()=>({requests:calls.length})};
   const report=await ingest({rootDir,client,now,group:'platforms'});
   assert.equal(report.configured,2);
   assert.equal(report.skipped_empty,1);
   assert.deepEqual(calls,['https://example.com/robots.txt',a.endpoint]);
   assert.deepEqual((await get('jobs')).find(j=>j.source_id===b.id),job);
   assert.deepEqual(await get('review'),[review]);
   const state=await get('source-state');
   assert.equal(state[a.id].last_success,now);
   assert.deepEqual(state[b.id],data['source-state'][b.id]);
   assert.deepEqual(state[c.id],data['source-state'][c.id]);
 }finally{await rm(rootDir,{recursive:true,force:true});}
});
