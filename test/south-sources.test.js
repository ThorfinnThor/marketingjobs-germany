import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDeitron,parseEmbeddedRecruitee,parseOmrList,nuxtData,parseBurdaList,parsePilotList,fetchNative} from '../src/ingest/adapters/south-native.js';
import {fetchJobicy} from '../src/ingest/adapters/jobicy.js';
import {normalizeJob,activeJobs} from '../src/lib/normalize.js';
import {mergeSource} from '../src/lib/store.js';
import {jobCard,detailBody} from '../src/lib/seo.js';
import {matches} from '../src/lib/search.js';
import {classify} from '../src/lib/taxonomy.js';
import {ingest} from '../src/ingest/run.js';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';

test('Burda matches the current result page, schema and application number before publication',async()=>{
  const endpoint='https://www.burda.com/de/karriere/jobs-bewerbung/jobsuche';
  const source={id:'burda-native',board_url:endpoint,endpoint,detail_template:'burda-html'};
  const title='Performance Marketing Manager';
  const body='<p class="job-search-count"><strong>1</strong> Suchergebnisse</p><span aria-current="page">1</span>'+
    '<a class="job-result" href="'+endpoint+'/detail/marketing-123"><span class="job-result-title">'+title+'</span><span class="job-result-location">München</span></a>';
  assert.throws(()=>parseBurdaList(body.replace('>1</strong>','>11</strong>'),source),/Seitenfolge/);
  assert.throws(()=>parseBurdaList(body.replace('www.burda.com','example.org'),source),/Stellenkarte/);
  const posting={'@type':'JobPosting',title,identifier:{value:'123'},description:'Was Du bei uns bewegst Kampagnen Was Du mitbringst SEA Was wir Dir bieten Extras'};
  const detail='<h1>'+title+'</h1><script type="application/ld+json">'+JSON.stringify({'@graph':[{mainEntity:posting}]})+'</script>';
  const run=id=>fetchNative(source,{get:async()=>({body:detail+'<a href="?career_job_req_id='+id+'&amp;career_ns=job_application">Jetzt bewerben</a>'})},{body},async()=>{}, {},new Date().toISOString());
  await assert.rejects(run(900),/Bewerbung/);
  const result=await run(123);
  assert.equal(result.jobs[0].id,'123');
  assert.match(result.jobs[0].description,/Kampagnen/);
  assert.doesNotMatch(result.jobs[0].description,/Extras/);
});
import {join} from 'node:path';
const now='2026-10-27T12:00:00Z',source={id:'fixture',company_id:'fixture',endpoint:'https://example.com/karriere',board_url:'https://example.com/',allowed_hosts:['example.com']};
const ld=value=>`<script type="application/ld+json">${JSON.stringify(value)}</script>`;
function nuxt(value){const table=[];function add(v){const n=table.length;table.push(null);table[n]=Array.isArray(v)?v.map(add):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,v])=>[k,add(v)])):v;return n;}add(value);return `<script id="__NUXT_DATA__">${JSON.stringify(table)}</script>`;}
test('Deitron requires an explicitly complete own ItemList and preserves Ulm without inventing remote eligibility',()=>{
 const j={'@type':'JobPosting',title:'Performance Marketing Manager',description:'Deine Aufgaben: Paid Social.',sameAs:'https://example.com/karriere/performance',datePosted:'2026-10-20',jobLocation:{address:{addressLocality:'Ulm',addressCountry:'Deutschland'}},jobLocationType:['TELECOMMUTE']};
 const list={'@type':'ItemList',numberOfItems:1,itemListElement:[{item:j}]};const raw=parseDeitron(ld(list),source)[0],job=normalizeJob(raw,source,now);
 assert.equal(job.locations[0].city,'Ulm');assert.equal(job.remote_type,null);
 assert.throws(()=>parseDeitron(ld({...list,numberOfItems:2}),source));assert.throws(()=>parseDeitron(ld({...list,itemListElement:[{item:{...j,sameAs:'https://evil.example/karriere/performance'}}]}),source));
});
test('embedded Recruitee exact duty aliases count once and retain alternate searchable titles',()=>{
 const offer={id:1,slug:'performance',primaryLangCode:'de',status:'published',locationIds:[1],translations:{de:{title:'Performance Marketing Manager',descriptionHtml:'Deine Aufgaben: Paid Social Kampagnen.',requirementsHtml:'Google Ads.'}}};
 const app={site:{host:'example.com'},locations:[{id:1,countryCode:'DE',translations:{de:{name:'Stuttgart',city:'Stuttgart',state:'Baden-Württemberg'}}}],offers:[offer,{...offer,id:2,slug:'growth',translations:{de:{...offer.translations.de,title:'Growth Marketing Manager',requirementsHtml:'GA4.'}}}]};
 const html=`<div data-component="PublicApp" data-props="${JSON.stringify({appConfig:app}).replaceAll('"','&quot;')}"></div>`;
 const jobs=parseEmbeddedRecruitee(html,source).map(j=>normalizeJob(j,source,now));assert.equal(activeJobs(jobs,now).length,1);assert.deepEqual(activeJobs(jobs,now)[0].alternate_titles,['Growth Marketing Manager']);
 assert.throws(()=>parseEmbeddedRecruitee(html.replace('example.com','other.example'),source));
});
test('OMR resolves observed Nuxt references and rejects incomplete list schemas',()=>{
 const jobs=[{id:'sea',title:'SEA Manager',companyName:'Example',locations:[{name:'München'}],publishedAt:now}];
 const html=nuxt({data:{'jobs-list':{jobCount:1,perPage:20,jobs}}});assert.equal(parseOmrList(html).jobs[0].locations[0].label,'München');
 assert.throws(()=>parseOmrList(nuxt({data:{'jobs-list':{jobCount:1,perPage:10,jobs}}})));assert.throws(()=>nuxtData('<html>Login</html>','job'));
});
test('OMR fails an incomplete traversal before details and before snapshot mutation',async()=>{
 const body=nuxt({data:{'jobs-list':{jobCount:21,perPage:20,jobs:[]}}});let calls=0;
 await assert.rejects(fetchNative({...source,detail_template:'omr-nuxt'},{get:async()=>{calls++;return{body};}},{body},async()=>{},{},now),/unvollständig/);assert.equal(calls,1);
});
test('native Burda/pilot template changes fail closed',()=>{
 assert.throws(()=>parseBurdaList('<html>Login</html>',source));assert.throws(()=>parsePilotList('<html>New template</html>',source));
 const body='<strong>1</strong> Suchergebnisse Seite <strong>1/1</strong><div class="section-job-list__job"><a class="section-job-list__job__title" href="/de/karriere/suche/1/">CRM Manager</a><div class="section-job-list__job__location">München</div></main>';
 assert.equal(parseBurdaList(body,source).jobs[0].id,'1');assert.throws(()=>parseBurdaList(body.replace('/de/karriere/suche/1/','https://evil.example/de/karriere/suche/1/'),source));
});
const feed=(jobs,next=null)=>({body:JSON.stringify({success:true,statusCode:200,jobCount:jobs.length,jobs,hasMore:next!==null,nextCursor:next,appliedFilters:{geo:'germany',industry:'marketing'}})});
const row=(id,geo='Germany')=>({id,jobTitle:'SEO Manager',companyName:'Example',jobDescription:'Your tasks: SEO campaigns.',jobGeo:geo,url:`https://jobicy.com/jobs/${id}-seo`,pubDate:now});
const jobicy={...source,endpoint:'https://jobicy.com/api/jobs?count=200&geo=germany&industry=marketing',allowed_hosts:['jobicy.com']};
test('Jobicy completes opaque cursor pages and only explicit Germany qualifies',async()=>{
 const calls=[],result=await fetchJobicy(jobicy,{get:async u=>{calls.push(u);return feed([row(2,'Europe')]);}},feed([row(1)],'opaque+/='),async()=>{},{});
 assert.equal(result.jobs.length,2);assert.ok(calls[0].includes('cursor=opaque%2B%2F%3D'));assert.equal(normalizeJob(result.jobs[0],source,now).classification.decision,'publish');assert.equal(normalizeJob(result.jobs[1],source,now).classification.decision,'reject');
 await assert.rejects(fetchJobicy(jobicy,{get:async()=>feed([row(2)],'same')},feed([row(1)],'same'),async()=>{},{}),/Cursor/);
});
test('Jobicy seven-day disappearance requires active/closed/unknown batch status, unknown never claims closure',async()=>{
 const old=[1,2,3].map(id=>normalizeJob({...row(id),id,title:'SEO Manager',url:row(id).url,locations:['Berlin']},source,now));
 const result=await fetchJobicy(jobicy,{get:async()=>({body:JSON.stringify({success:true,statusCode:200,count:3,jobs:[{id:1,status:'active'},{id:2,status:'closed'},{id:3,status:'unknown'}]})})},feed([]),async()=>{},{accepted_ids:['1','2','3']});
 const merged=mergeSource(old,[{...old[0],last_seen:'2026-10-28T12:00:00Z'}],result,'2026-10-28T12:00:00Z');assert.equal(merged[0].status,'active');assert.equal(merged[1].status,'closed');assert.equal(merged[2].status,'review');assert.equal(merged[2].last_seen,now);
 await assert.rejects(fetchJobicy(jobicy,{get:async()=>({body:'{"success":true,"statusCode":200,"count":1,"jobs":[]}'})},feed([]),async()=>{},{accepted_ids:['1']}),/unvollständig/);
});
test('each multi-employer source receives its own visible attribution and unchanged listing link',()=>{
 const j=normalizeJob({id:1,title:'SEA Manager',url:'https://jobicy.com/jobs/1-sea',locations:['Berlin']},{...source,multi_employer:true,partner_label:'Jobicy',partner_home:'https://jobicy.com/'},now),c={name:'Example',slug:'example'};
 assert.match(jobCard(j,c),/Quelle:.*Jobicy/);assert.match(detailBody(j,c,'https://example.com',now),/Anzeige bei Jobicy öffnen/);assert.doesNotMatch(detailBody(j,c,'https://example.com',now),/Anzeige bei Arbeitnow/);assert.equal(j.apply_url,'https://jobicy.com/jobs/1-sea');
});
test('Southern Germany combines verified BW/Bavaria locations with focus and AND skills',()=>{
 const job={title:'Performance Marketing Manager',focus:'specialist',category:'performance-marketing',tags:['Google Ads','GA4'],locations:[{city:'Ulm',region:'Baden-Württemberg',country:'DE'}]};
 assert.equal(matches(job,new URLSearchParams('region=Süddeutschland&focus=specialist&skill=Google+Ads&skill=GA4')),true);
 assert.equal(matches({...job,locations:[{city:null,region:null,country:'DE'}]},new URLSearchParams('region=Süddeutschland')),false);
 assert.equal(matches({...job,locations:[{city:'München',region:'Bayern',country:'AT'}]},new URLSearchParams('region=Süddeutschland')),false);
 assert.equal(matches(job,new URLSearchParams('region=Süddeutschland&skill=SQL')),false);
});
test('CMO contract manufacturing is not miscounted as chief marketing officer',()=>{
 assert.equal(classify('CMO Partner Manager - Contract Manufacturing (all genders)').decision,'reject');
 assert.equal(classify('Chief Marketing Officer (CMO)').decision,'publish');
});
test('daily Jobicy synchronization rechecks unknown older jobs, recovers active status and applies explicit closure',async()=>{
 const root=await mkdtemp(join(tmpdir(),'atlas-jobicy-'));await mkdir(join(root,'data'));
 const s={...jobicy,id:'fixture',ats:'jobicy-api',multi_employer:true,partner_label:'Jobicy',partner_home:'https://jobicy.com/',enabled:true,approval:'metadata-only-approved',official_link_verified:true,endpoint_verified_at:now,terms_reviewed_at:now};
 const old=normalizeJob({id:1,title:'SEO Manager',url:row(1).url,eligible_countries:['DE'],remote_type:'Remote'},s,now);
 const values={sources:[s],companies:[{id:'fixture',name:'Example',slug:'example'}],jobs:[old],review:[],'source-state':{fixture:{complete_snapshot:true,status:'complete',raw_count:100,accepted_ids:['1'],processing_version:'old-code'}}};
 for(const [name,data]of Object.entries(values))await writeFile(join(root,`data/${name}.json`),JSON.stringify(data));
 let status='unknown';const client={metrics:()=>({requests:3,duration_ms:1}),get:async url=>({status:200,headers:{},body:url.endsWith('robots.txt')?'User-agent: *\nAllow: /':url.includes('/status?')?JSON.stringify({success:true,statusCode:200,count:1,jobs:[{id:1,status}]}):feed([]).body})};
 const read=async name=>JSON.parse(await readFile(join(root,`data/${name}.json`)));
 try{
  await ingest({rootDir:root,client,now:'2026-10-28T12:00:00Z'});assert.equal((await read('jobs'))[0].status,'review');assert.deepEqual((await read('source-state')).fixture.accepted_ids,['1']);assert.equal((await read('source-state')).fixture.status,'complete');
  status='active';await ingest({rootDir:root,client,now:'2026-10-29T12:00:00Z'});assert.equal((await read('jobs'))[0].status,'active');assert.equal((await read('jobs'))[0].last_seen,'2026-10-29T12:00:00Z');
  const get=client.get;client.get=async()=>assert.fail('provider hourly limit must prevent a second traversal');const fresh=await ingest({rootDir:root,client,now:'2026-10-29T12:15:00Z'});assert.equal(fresh.skipped_fresh,1);assert.equal((await read('jobs'))[0].last_seen,'2026-10-29T12:00:00Z');client.get=get;
  status='closed';await ingest({rootDir:root,client,now:'2026-10-30T12:00:00Z'});assert.equal((await read('jobs'))[0].status,'closed');assert.deepEqual((await read('source-state')).fixture.accepted_ids,[]);
 }finally{await rm(root,{recursive:true,force:true});}
});
