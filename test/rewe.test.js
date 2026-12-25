import test from 'node:test';
import assert from 'node:assert/strict';
import {rewePage,reweJob,fetchRewe,reweEndpoint} from '../src/ingest/adapters/rewe.js';
import {normalizeJob} from '../src/lib/normalize.js';

const source={id:'rewe',company_id:'rewe-group',ats:'native-approved',detail_template:'rewe-marketing',
  endpoint:reweEndpoint,retail_companies:{'PENNY Markt GmbH':'penny-markt'}};
const url='https://jobs.rewe-group.com/jobs/penny/123456-de_DE/Marketing.html';
const page=(n,total,ids)=>'<input value="Marketing,Unternehmenskommunikation" checked="checked">'+
  '<span class="job-search__pagination-indicator">'+((n-1)*20+1)+'-'+Math.min(20*n,total)+' von '+total+'</span>'+
  '<a href="'+(n*20<total?'/jobs/suchen?facilities%5B0%5D=Marketing,Unternehmenskommunikation&amp;range=25&amp;index='+(n+1):'#')+'" aria-label="Nächste Seite"></a>'+
  ids.map(id=>'<div class="job-search__item" data-job-id="'+id+'-de_DE"><a href="/jobs/penny/'+id+'-de_DE/Marketing.html?feedId=42"><p class="job-search__item-label">Werkstudent Marketing</p></a></div>').join('');
const post={'@type':'JobPosting',title:'Werkstudent Marketing',identifier:{name:'penny',value:'123456-de_DE'},hiringOrganization:{name:'PENNY Markt GmbH'},
  jobLocation:{address:{addressCountry:'DE',addressLocality:'Köln'}},datePosted:'2026-10-10',description:'Was du bei uns bewegst: Du prüfst digitale Werbemittel für unser Angebot. Was uns überzeugt: Du studierst ein passendes Fach an einer Hochschule. Was wir bieten: Slack und Google Ads Kurse'};
const detail=j=>'<link rel="canonical" href="'+url+'"><h1>'+j.title+'</h1><a href="https://karriere.rewe-group.com/penny/content/apply/?extJobId=123456-de_DE"></a><script type="application/ld+json">'+JSON.stringify(j)+'</script>';

test('REWE checks complete pagination and rejects silent changes or duplicate IDs',async()=>{
  const ids=Array.from({length:20},(_,i)=>123456+i),first=page(1,21,ids);
  assert.match(rewePage(first,1).next,/index=2$/);
  for(const broken of [page(1,21,ids.slice(1)),first.replace('checked','disabled'),first.replace('index=2','index=4'),first.replace('penny/123456','penny/999999')])
    assert.throws(()=>rewePage(broken,1));
  await assert.rejects(fetchRewe(source,{get:async()=>({body:page(2,21,[123456])})},{body:first},()=>{}),/Doppelte/);
});
test('REWE maps only verified employers, checks application and expiry, ignores benefits',async()=>{
  const first=page(1,1,[123456]),card=rewePage(first,1).cards[0];
  const result=await fetchRewe(source,{get:async()=>({body:detail(post)})},{body:first},()=>{});
  const job=normalizeJob(result.jobs[0],source);
  assert.equal(job.source_url,url);
  assert.equal(job.company_id,'penny-markt');
  assert.equal(job.classification.decision,'publish');
  assert.deepEqual(job.tags,[]);
  for(const html of [detail(post).replace('extJobId=123','extJobId=124'),detail(post).replace('PENNY Markt','REWE Markt'),detail(post).replace('"DE"','"AT"'),detail(post).replace('canonical','other'),detail({...post,validThrough:'unknown'})])
    assert.throws(()=>reweJob(html,card,source));
  const expired=reweJob(detail({...post,validThrough:'2026-10-11'}),card,source);
  assert.equal(normalizeJob(expired,source,'2026-10-12T12:00:00Z').status,'closed');
});
