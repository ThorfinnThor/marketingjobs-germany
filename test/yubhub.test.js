import test from 'node:test';
import assert from 'node:assert/strict';
import {yubhubEndpoint,yubhubJob,fetchYubhub} from '../src/ingest/adapters/yubhub.js';
import {normalizeJob,dedupeJobs} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';

const now='2026-12-25T10:00:00Z';
const source={endpoint:yubhubEndpoint,ats:'yubhub-api',multi_employer:true,id:'yubhub-de',company_id:'yubhub',partner_label:'Data by YubHub',partner_home:'https://yubhub.co'};
const card={id:'job_bbcdef12-345',title:'Growth Marketing Manager',company:'Example',category:'Marketing',source_url:'https://job-boards.greenhouse.io/example/jobs/123'};
const detail={...card,is_stale:false,status:'enriched',last_seen_at:Date.parse(now)-1000,address_country:'DE',city_display:'Munich',company_hq_location:'Berlin',description:'<p>Responsibilities</p><p>Manage user acquisition campaigns and optimize spend across Google Ads.</p><p>Your Profile</p><p>Experience with Salesforce</p>'};
const first={facet:{type:'category',value:'marketing'},jobs:[card],count:1,page:1,perPage:100,totalPages:1};
const json=data=>({body:JSON.stringify({data})});
const run=(p,d)=>fetchYubhub(source,{get:async()=>json(d)},json(p),()=>{},now);

test('employer deadline closes a fresh partner record and cannot transfer to another URL',async()=>{
 const d={url:card.source_url,reviewed_at:now,valid_through:'2026-12-24T22:59:59.999Z'};
 const checked={...source,reviewed_deadlines:{[card.id]:d}};
 const get=()=>fetchYubhub(checked,{get:async()=>json(detail)},json(first),()=>{},now);
 const [job]=(await get()).jobs;
 assert.equal(normalizeJob(job,checked,now).status,'closed');
 d.url+='4';
 await assert.rejects(get(),/Frist|frist/);
});

test('licensed feed requires explicit DE and a fresh live detail, no language or HQ inference',async()=>{
  const seen=[];
  const result=await fetchYubhub(source,{get:async u=>{assert.equal(u,seen.at(-1));return json(detail);}},json(first),(_,u)=>seen.push(u),now);
  assert.deepEqual(seen,['https://api.yubhub.co/stats/job/'+card.id]);
  const [raw]=result.jobs;
  assert.doesNotMatch(raw.description,/Salesforce/);
  const j=normalizeJob(raw,source,now);
  assert.equal(j.locations[0].city,'München');
  assert.equal(j.source_label,'Data by YubHub');
  assert.equal(j.apply_url,card.source_url);
  assert.equal(j.date_posted,null);
  assert.equal(j.classification.decision,'publish');
  const remote=yubhubJob({...detail,work_arrangement:'remote'},card,now);
  assert.deepEqual(remote.locations,[{country:'DE'}]);
  const direct={...j,source_type:undefined,id:'employer:123'};
  assert.deepEqual(dedupeJobs([j,direct]).map(x=>x.id),[direct.id]);
  for(const change of [{address_country:'AT'},{address_country:null},{is_stale:true},{status:'expired'},{expired_at:Date.parse(now)},{last_seen_at:Date.parse(now)-6*86400000}]){
    const r=await run(first,{...detail,...change});
    assert.equal(r.jobs.length,0);
    assert.deepEqual(r.closed_ids,[card.id]);
  }
});
test('reject incomplete lists, changed identities, external redirects and stale responses',async()=>{
 for(const patch of [{count:2},{page:2},{jobs:[card,card],count:2},{facet:{type:'country',value:'germany'}},{count:181}])
   await assert.rejects(run({...first,...patch},detail));
 for(const patch of [{title:'Other'},{company:'Other'},{is_stale:null},{id:'../..'},{status:'unknown'}])
   await assert.rejects(run(first,{...detail,...patch}));
 for(const source_url of ['https://unverified.example/jobs/123',card.source_url+'?next=different','https://user@job-boards.greenhouse.io/example/jobs/123'])
   assert.equal(yubhubJob({...detail,source_url},{...card,source_url},now),null);
 await assert.rejects(fetchYubhub(source,{}, {...json(first),headers:{'x-kv-cache':'STALE'}},()=>{},now));
});
test('one missing card needs a complete previous ID set and a matching expired detail',async()=>{
 const id='job_aabbccdd-999',ids=[id,card.id];
 const expired={...detail,id,status:'expired',is_stale:true,expired_at:Date.parse(now)-100};
 const check=(patch={},prev=ids)=>fetchYubhub(source,{get:async u=>json(u.endsWith(id)?{...expired,...patch}:detail)},json({...first,count:2}),()=>{},now,prev);
 const r=await check();
 assert.deepEqual(r.closed_ids,[id]);
 assert.deepEqual(r.observed_ids,[card.id,id]);
 assert.equal(r.jobs.length,1);
 for(const patch of [{id:card.id},{status:'enriched'},{expired_at:null},{expired_at:Date.parse(now)+10},{is_stale:false},{address_country:'AT'}])
   await assert.rejects(check(patch));
 await assert.rejects(check({},[id,id]));
 await assert.rejects(check({},[id,'job_aaaabbbb-666']));
});
test('a changing facet never merges partial results across pages',async()=>{
 const cards=Array.from({length:101},(_,i)=>({...card,id:'job_'+String(i).padStart(8,'0')+'-aaa'}));
 const page={...first,jobs:cards.slice(0,100),count:101,totalPages:2};
 const get=async u=>u===yubhubEndpoint+'&page=2'?json({...page,jobs:cards.slice(-1),page:2}):json({...detail,id:u.split('/').pop()});
 const r=await fetchYubhub(source,{get},json(page),()=>{},now);
 assert.equal(r.jobs.length,101);
 await assert.rejects(run(page,{...page,page:2,count:99,jobs:cards.slice(-1)}));
});
test('brand and growth need specific marketing activities and a matching place',()=>{
 const title='Red Bull Student Marketeer';
 const source_url='https://jobs.redbull.com/de/student-marketeer-leipzig-ref1234x';
 const job=yubhubJob({...detail,source_url,title,company:'Red Bull',city_display:'Magdeburg'}, {...card,source_url,title,company:'Red Bull'},now);
 assert.equal(job.needs_detail_review,true);
 assert.equal(classify(title,'Your responsibilities:\nDesign marketing plans to grow the brand on campus.').decision,'publish');
 assert.notEqual(classify(title,'Your responsibilities:\nSampling products in stores.').decision,'publish');
 assert.equal(classify('Teamlead Digital Growth','Your responsibilities:\nOwn acquisition channels SEA and paid social, managing budgets.').category,'growth-marketing');
 assert.notEqual(classify('Teamlead Digital Growth','Your responsibilities:\nOwn software growth.').decision,'publish');
});
