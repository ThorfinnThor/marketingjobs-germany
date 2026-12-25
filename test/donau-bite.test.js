import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {localBitePage,localBiteDetail} from '../src/ingest/adapters/donau-bite.js';
import {normalizeJob} from '../src/lib/normalize.js';

const s={ats:'bite-public',company_id:'harder-logistics',id:'harder-logistics-direct',detail_template:'donau-widget',
  endpoint:'https://cs-assets.b-ite.com/harder-logistics/jobs-api/stellen.min.js',
  board_url:'https://www.harder-logistics.com/jobs/stellenangebote-kaufmaennisch-/-gewerblich/',
  allowed_hosts:['cs-assets.b-ite.com','jobs.b-ite.com','bewerbermanagement.net']};
const raw=(ch='a')=>{
 const id=ch.repeat(40);
 return {id,rootHash:id,title:'Performance Marketing Manager',employer:{name:'HARDER logistics GmbH & Co. KG'},
   url:'https://bewerbermanagement.net/jobposting/'+id+'5',applyUrl:'https://bewerbermanagement.net/de/jobposting/'+id+'5/apply',
   address:{city:'Neu-Ulm',country:'de'},endsOn:'2027-01-02T18:00:00Z'};
};
function detail(r){
 const schema={'@type':'JobPosting',title:r.title,identifier:{value:r.id},hiringOrganization:{name:r.employer.name},
   validThrough:'2027-02-01T10:00:00Z',jobLocation:{address:{addressLocality:r.address.city,addressCountry:'de'}}};
 return '<link href="'+r.url.slice(0,-1)+'" rel="canonical"><script type="application/ld+json">'+JSON.stringify(schema)+'</script>'+
   '<h1>'+r.title+'</h1><a href="'+r.applyUrl+'">Bewerben</a><div bite-job-posting-identifier="tasks">Du optimierst unsere Google Ads Kampagnen und misst den Return on Ad Spend.</div><footer>SQL benefits</footer></html>';
}
const job=raw();
const page=(j=job,offset=0,total=1)=>({page:{offset,total},jobPostings:[j]});
test('Werdich tracks the Dornstadt central office separately from the store listings',async()=>{
 const company_id='werdich',tenant={...s,company_id,discovery_only:true,endpoint:'https://cs-assets.b-ite.com/schuhhaus-werdich/jobs-api/zentrale-verwaltung-listing.min.js'};
 const item=raw(),origin='https://jobs.werdich.com';
 Object.assign(item,{employer:{name:'Schuhhaus Werdich GmbH & Co. KG'},address:{city:'Dornstadt',country:'de'},
   url:origin+'/jobposting/'+item.id+'0',applyUrl:origin+'/de/jobposting/'+item.id+'0/apply'});
 const cfg='o=0,n="homepage",l="zentrale_und_verwaltung",createClient({key:"local-test-only"})createSearchConfig({channel:o,filter:{"custom.zuordnung":{in:l}}})';
 const client={get:async()=>({body:cfg}),post:async(u,body)=>{
   assert.deepEqual(body.filter,{'custom.zuordnung':{in:['zentrale_und_verwaltung']}});
   return {body:JSON.stringify(page(item))};
 }};
 const result=await fetchBoard(tenant,client);
 assert.equal(result.jobs[0].needs_detail_review,true);
 assert.throws(()=>localBitePage(page(item),0,{...tenant,endpoint:tenant.endpoint.replace('zentrale-verwaltung','main')}));
});
test('Bohnacker uses its own study board and requires a verified Blaubeuren posting',()=>{
 const company_id='shopdirect-bohnacker',tenant={...s,company_id,endpoint:'https://cs-assets.b-ite.com/bohnacker-ladeneinrichtungen/jobs-api/ausbildung-studium-listing.min.js'};
 const item=raw(),origin='https://karriere.bohnacker.com';
 Object.assign(item,{title:'Praxissemester im Bereich E-Commerce',employer:{name:'Bohnacker Ladeneinrichtungen GmbH'},address:{city:'Blaubeuren',country:'de'},
   url:origin+'/jobposting/'+item.id+'0',applyUrl:origin+'/de/jobposting/'+item.id+'0/apply'});
 const [row]=localBitePage(page(item),0,tenant);
 assert.equal(localBiteDetail(detail(item),row).locations[0].city,'Blaubeuren');
 assert.throws(()=>localBitePage(page({...item,employer:{name:'Other'}}),0,tenant));
 assert.throws(()=>localBitePage(page(item),0,{...tenant,endpoint:tenant.endpoint.replace('ausbildung-studium','main')}));
});
test('Gerster in Biberach requires the Heimtex listing and its own hiring entity',()=>{
 const company_id='gustav-gerster',tenant={...s,company_id,endpoint:'https://cs-assets.b-ite.com/gustav-gerster/jobs-api/gerster-heimtex-listing.min.js'};
 const item=raw(),origin='https://karriere.gerster.com';
 Object.assign(item,{employer:{name:'Gustav Gerster GmbH & Co. KG'},address:{city:'Biberach a. d. Riss',country:'de'},
   url:origin+'/jobposting/'+item.id+'0',applyUrl:origin+'/de/jobposting/'+item.id+'0/apply'});
 const [row]=localBitePage(page(item),0,tenant);
 assert.equal(localBiteDetail(detail(item),row).locations[0].city,'Biberach a. d. Riss');
 assert.throws(()=>localBitePage(page({...item,employer:{name:'Other'}}),0,tenant));
 assert.throws(()=>localBitePage(page(item),0,{...tenant,endpoint:tenant.endpoint.replace('gerster-heimtex','main')}));
});
test('CORTEX shared widget requires the hiring subsidiary in the detail heading and schema',()=>{
 const company_id='cortex-biophysik',tenant={...s,company_id,endpoint:'https://cs-assets.b-ite.com/htp-maximum/jobs-api/main-listing.min.js'};
 const item=raw(),origin='https://jobs.htp-maximum.de',name='CORTEX Biophysik GmbH';
 Object.assign(item,{employer:{name},address:{city:'Leipzig',country:'de'},
   url:origin+'/jobposting/'+item.id+'0',applyUrl:origin+'/de/jobposting/'+item.id+'0/apply'});
 const [row]=localBitePage(page(item),0,tenant);
 const html=detail(item).replace('</h1>','<br><small><p>'+name+'</p></small></h1>');
 assert.equal(localBiteDetail(html,row).locations[0].city,'Leipzig');
 assert.throws(()=>localBiteDetail(detail(item),row));
 assert.throws(()=>localBiteDetail(html.replace('<p>'+name,'<p>Fremde Firma'),row));
});
test('Wenger boards keep true deadlines, never expose an end-of-2100 placeholder',()=>{
 const company_id='wenger-engineering',tenant={...s,company_id,endpoint:'https://cs-assets.b-ite.com/wenger-engineering/jobs-api/main-listing.min.js'};
 const item=raw(),origin='https://karriere.wenger-engineering.com';
 Object.assign(item,{employer:{name:'Wenger Engineering GmbH'},address:{city:'Ulm',country:'de'},
   url:origin+'/jobposting/'+item.id+'0',applyUrl:origin+'/de/jobposting/'+item.id+'0/apply',endsOn:'2100-12-30T23:00:00Z'});
 const [row]=localBitePage(page(item),0,tenant);
 const html=detail(item).replace('2027-02-01T10:00:00Z',item.endsOn);
 assert.equal(localBiteDetail(html,row).valid_through,null);
 assert.equal(localBiteDetail(detail(item),row).valid_through,'2027-02-01T10:00:00.000Z');
 assert.throws(()=>localBitePage(page({...item,employer:{name:'Other'}}),0,tenant));
});
test('Regional BITE profiles verify the tenant, job number, channel and exact employer',()=>{
 for(const bad of [{rootHash:'a'}, {url:job.url.replace('net','org')},{applyUrl:job.applyUrl.replace('5/apply','0/apply')},{employer:{name:'other'}}])
    assert.throws(()=>localBitePage(page({...job,...bad}),0,s));
 assert.throws(()=>localBitePage(page(),0,{...s,company_id:'incatec'}));
 assert.throws(()=>localBitePage(page(),1,s));
 assert.throws(()=>localBitePage({page:{offset:0,total:2},jobPostings:[]},0,s));
});
test('Regional BITE details confirm location, earliest deadline and exclude missing or unrelated sections',()=>{
 const row=localBitePage(page(),0,s)[0];
 const html=detail(job);
 const parsed=localBiteDetail(html,row);
 assert.equal(parsed.valid_through,'2027-01-02T18:00:00.000Z');
 assert.match(parsed.description,/Google Ads/);
 assert.doesNotMatch(parsed.description,/SQL/);
 assert.throws(()=>localBiteDetail(html.replace('Neu-Ulm','Ulm'),row));
 assert.throws(()=>localBiteDetail(html.replace('5/apply','0/apply'),row));
 assert.equal(normalizeJob(localBiteDetail(html.replace('tasks','benefits'),row),s).classification.decision,'review');
});
test('Regional BITE uses the verified business unit, rejects changed pagination and never returns widget credentials',async()=>{
 const cfg='e=5,i="stellen",createClient({key:"local-test-only"})createSearchConfig({channel:e,filter:{"custom.zuordnung":{in:[i]}}})';
 let posts=0,mode='ok';
 const client={
  get:async u=>({body:u===s.endpoint?cfg:detail(u===job.url?job:raw('b'))}),
  post:async(u,body)=>{
   posts++;
   assert.equal(u,'https://jobs.b-ite.com/api/v1/postings/search');
   assert.equal(body.channel,5);
   assert.deepEqual(body.filter,{'custom.zuordnung':{in:['stellen']}});
   const offset=body.page.offset;
   return {body:JSON.stringify(page(offset&&mode!=='duplicate'?raw('b'):job,offset,offset&&mode==='change'?3:2))};
  }
 };
 const result=await fetchBoard(s,client);
 assert.equal(posts,2);
 assert.equal(result.jobs.length,2);
 assert.ok(!JSON.stringify(result).includes('local-test-only'));
 mode='duplicate';await assert.rejects(fetchBoard(s,client),/doppelte/);
 mode='change';await assert.rejects(fetchBoard(s,client),/Anzahl/);
 await assert.rejects(fetchBoard(s,{get:async()=>({body:cfg.replace('e=5','e=0')})}),/Konfiguration/);
});
