import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { classify,extractSkills,seniority } from '../src/lib/taxonomy.js';
import { normalizeJob,dedupeJobs,activeJobs,effectiveStatus } from '../src/lib/normalize.js';
import { locations,germanyEligible } from '../src/lib/geo.js';
import { mergeSource } from '../src/lib/store.js';
import { canonicalJobUrl,escapeHtml,jsonLd } from '../src/lib/safe.js';

test('Remote German partner copies share a scope with or without a country-only location',()=>{
  const a={...job(),source_type:'partner-feed',id:'a',remote_type:'Remote',eligible_countries:['DE'],locations:[]};
  const b={...a,id:'b',locations:[{country:'DE',city:null,region:null}],source_url:'https://example.org/other'};
  for(const rows of [[a,b],[b,a]])assert.deepEqual(dedupeJobs(rows).map(j=>j.id),['b']);
  assert.equal(dedupeJobs([b,{...a,source_type:'direct'}])[0].id,'a');
  for(const variant of [{locations:locations(['Ulm'])},{locations:[{country:'DE',region:'Bayern'}]},
      {eligible_countries:['DE','AT']},{remote_type:'Hybrid'},{company_id:'different'}])
    assert.equal(dedupeJobs([a,{...b,...variant}]).length,2);
});
test('CRM in SAP implementation consulting needs independent marketing evidence',()=>{
  for(const name of ['Senior Consultant SAP Customer Engagement / CRM Utilities','Teamlead S/4HANA Customer Management & CRM Consultant'])
    assert.equal(classify(name,'Deine Aufgaben: CRM-Customizing und Datenmodellierung.').decision,'review');
  assert.equal(classify('Senior CRM Lifecycle Consultant').decision,'publish');
});
import { matches } from '../src/lib/search.js';
import { stats } from '../src/lib/stats.js';
import { jobPosting,detailBody,siteOrigin,layout } from '../src/lib/seo.js';
const now='2026-10-26T12:00:00.000Z';
const source={id:'test-personio',company_id:'test',board_url:'https://example.com'};
const raw={id:'1',title:'Junior Performance Marketing Manager',locations:['Berlin','Hamburg'],description:'Deine Aufgaben: Google Ads Kampagnen und ROAS steuern. Über uns: SQL Salesforce.',url:'https://example.com/job/1?jobId=1&utm_source=test'};
const company={id:'test',slug:'test',name:'Test Company',website:'https://example.com',employer_type:'agency'};
const job=()=>normalizeJob(raw,source,now);

for(const title of ['Junior Performance Marketing Manager','Growth Marketing Manager','Paid Search Specialist','SEA Manager','PPC Manager','Paid Social Manager','Media Buyer','User Acquisition Manager','CRM Manager','Marketing Automation Specialist','SEO Manager','Demand Generation Manager','Werkstudent Performance Marketing','Praktikum Growth Marketing','Trainee Paid Social','Head of Growth Marketing']) {
  test(`accepts marketing role: ${title}`,()=>assert.equal(classify(title).decision,'publish'));
}
for(const title of ['Performance Engineer','Growth Software Engineer','Sales Manager','Recruiting Manager','Public Relations Manager','Event Manager','Graphic Designer','Social Media Content Creator','Customer Growth Sales Manager','Backend Developer','Creative Designer','Werkstudent People & Culture']) {
  test(`rejects unrelated role: ${title}`,()=>assert.equal(classify(title,'About us: We do performance marketing, Google Ads and growth marketing.').decision,'reject'));
}
test('general marketing requires an explicit responsibility, not boilerplate',()=>{
  assert.equal(classify('Digital Marketing Manager','About us: Google Ads campaigns and performance marketing.').decision,'review');
  assert.equal(classify('Digital Marketing Manager','Deine Aufgaben: Du steuerst Kampagnen und Conversion Funnels. Über uns: Medien.').decision,'publish');
});
test('extracts only supported task skills',()=>{
  const tags=extractSkills(raw.title,raw.description);
  assert.deepEqual(tags.map(e=>e.tag),['Google Ads','ROAS']);
  assert.ok(tags.every(e=>e.evidence));
});
test('all entry levels supported; unknown seniority stays null',()=>{
  for(const [t,s] of [['Junior SEA','Junior'],['Trainee SEA','Trainee'],['Werkstudent SEA','Werkstudent'],['Praktikum SEA','Praktikum'],['Senior SEA','Senior']])assert.equal(seniority(t),s);
  assert.equal(seniority('SEA Manager'),null);
});
test('Germany city aliases normalize and multiple locations remain one job',()=>{
  assert.deepEqual(locations(['Munich','München','Berlin']).map(l=>l.city),['Berlin','München']);
  assert.equal(stats([job()]).total,1);assert.equal(stats([job()]).cities.length,2);
});
test('foreign-only job and unspecified remote Europe excluded',()=>{
  assert.equal(normalizeJob({...raw,locations:['London']},source,now).classification.decision,'reject');
  assert.equal(normalizeJob({...raw,locations:['Remote Europe'],remote_type:'Remote'},source,now).classification.decision,'reject');
  assert.equal(germanyEligible({...job(),locations:[],remote_type:'Remote',eligible_countries:['DE']}),true);
});
test('remote is not placed at a company headquarters',()=>{
  const remote=normalizeJob({...raw,locations:[],remote_type:'Remote',eligible_countries:['DE']},source,now);
  assert.equal(remote.locations.length,0);assert.equal(stats([remote]).cities.length,0);
});
test('unknown date, salary, experience and work model are not invented',()=>{
  const j=job();for(const k of ['date_posted','salary','experience','remote_type'])assert.equal(j[k],null);
});
test('canonical URL removes verified tracking only, retaining job identifiers',()=>{
  assert.equal(canonicalJobUrl(raw.url),'https://example.com/job/1?jobId=1');
  assert.equal(canonicalJobUrl('https://example.com/jobs?id=1&ref=role'),'https://example.com/jobs?id=1&ref=role');
});
test('dedupe handles source ID, canonical URL and conservative location signature',()=>{
  const j=job();assert.equal(dedupeJobs([j,j,{...j,id:'alias',source_id:'other'}]).length,1);
  assert.equal(dedupeJobs([j,{...j,id:'2',source_url:'https://example.com/2',locations:locations(['München'])}]).length,2);
});
test('source failure and incomplete pagination retain last good snapshot',()=>{
  for(const status of ['error','partial','review'])assert.deepEqual(mergeSource([job()],[],{status},now),[job()]);
});
test('missing job closes only after two complete successes',()=>{
  const first=mergeSource([job()],[],{status:'complete'},now);assert.equal(first[0].status,'active');
  assert.equal(mergeSource(first,[],{status:'complete'},now)[0].status,'closed');
});
test('304 confirms stored jobs without reopening closed jobs',()=>{
  assert.equal(mergeSource([{...job(),status:'closed'}],[],{status:'not_modified'},now)[0].status,'closed');
  assert.equal(mergeSource([job()],[],{status:'not_modified'},now)[0].last_seen,now);
});
test('304 never reconfirms a job missing from the last complete board',()=>{
  const missing={...job(),missing_count:1};
  const result=mergeSource([missing],[],{status:'not_modified',observed_ids:[]},now)[0];
  assert.equal(result.status,'closed');assert.equal(result.last_seen,missing.last_seen);
});
test('explicit expiry closes immediately; stale is not falsely closed',()=>{
  const expired=normalizeJob({...raw,valid_through:'2026-10-25'},source,now);assert.equal(expired.status,'closed');
  const old={...job(),last_seen:'2026-10-15T00:00:00Z'};assert.equal(effectiveStatus(old,now),'stale');assert.equal(activeJobs([old],now).length,0);
});
test('explicit closure from an observed detail closes a stored job immediately',()=>{
  assert.equal(mergeSource([job()],[],{status:'complete',observed_ids:['1'],closed_ids:['1']},now)[0].status,'closed');
});
test('combined filters use AND between facets and title/skill query',()=>{
  const j={...job(),company:'Test Company',employer_type:'agency'};
  assert.equal(matches(j,new URLSearchParams('q=Google+Ads&city=Berlin&seniority=Junior&employer=agency')),true);
  assert.equal(matches(j,new URLSearchParams('city=München&seniority=Junior')),false);
  assert.equal(matches(j,new URLSearchParams('skill=HubSpot')),false);
});
test('XSS cannot escape title, HTML, URLs or structured data',()=>{
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
  assert.ok(!jsonLd({x:'</script><img src=x onerror=alert(1)>'}).includes('<'));
  assert.throws(()=>normalizeJob({...raw,apply_url:'javascript:alert(1)'},source,now));
  const body=detailBody({...job(),title:'<img src=x onerror=alert(1)>'},company,'https://example.com',now);
  assert.ok(body.includes('&lt;img'));assert.ok(!body.includes('<img'));
});
test('JobPosting gated on open job, sufficient authorized description and original publication date',()=>{
  const j=job();assert.equal(jobPosting(j,company,'https://example.com',now),null);
  const eligible={...j,date_posted:now,description_reuse_allowed:true,description_kind:'authorized_description',description_or_summary:'Authorized responsibilities and requirements. '.repeat(30)};
  const markup=jobPosting(eligible,company,'https://example.com',now);
  assert.equal(markup['@type'],'JobPosting');assert.equal('directApply' in markup,false);
  for(const change of [{status:'closed'},{last_seen:'2026-10-01'},{date_posted:null},{description_reuse_allowed:false}])assert.equal(jobPosting({...eligible,...change},company,'https://example.com',now),null);
});
test('remote JobPosting has eligibility and no headquarters',()=>{
  const j={...job(),remote_type:'Remote',eligible_countries:['DE'],locations:[],date_posted:now,description_reuse_allowed:true,description_kind:'authorized_description',description_or_summary:'a'.repeat(500)};
  const ld=jobPosting(j,company,'https://example.com',now);assert.equal(ld.jobLocationType,'TELECOMMUTE');assert.ok(!ld.jobLocation);
});
test('canonicals generated from one absolute origin; filter list is noindex',()=>{
  assert.equal(siteOrigin('https://atlas.example/'),'https://atlas.example');assert.throws(()=>siteOrigin('https://atlas.example/path'));
  const html=layout({title:'Jobs',description:'Jobs',body:'<h1>Jobs</h1>',path:'/jobs/',origin:'https://atlas.example',noindex:true});
  assert.ok(html.includes('href="https://atlas.example/jobs/"'));assert.ok(html.includes('noindex,follow'));
});
