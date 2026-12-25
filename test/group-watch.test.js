import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {dailyGroup} from '../src/ingest/schedule.js';
import {readFileSync} from 'node:fs';
const sources=JSON.parse(readFileSync(new URL('../data/sources.json',import.meta.url)));
const xml=(...urls)=>'<urlset>'+urls.map(l=>'<url><loc>'+l+'</loc></url>').join('')+'</urlset>';
async function check(company,body,overrides={}) {
  const s={...sources.find(s=>s.company_id===company),...overrides};
  assert.equal(dailyGroup(s),'corporate');
  const r=await fetchBoard(s,{get:async u=>{assert.equal(u,s.endpoint);return {body};}});
  return r.jobs.map(raw=>normalizeJob(raw,s));
}
test('ZEISS recent links and EnBW job paths are private review signals only',async()=>{
  const z='https://zeissgroup.wd3.myworkdayjobs.com/External/job/';
  const [a]=await check('zeiss-group',xml(z+'Oberkochen/Marketing-Manager_JR_488',z+'Wien/Marketing-Manager_JR_489'));
  assert.equal(a.classification.decision,'review');
  assert.equal(a.source_job_id,'488');
  assert.equal(a.locations.length,0);
  assert(!a.title.includes('Manager'));
  const e='https://careers.enbw.com/de/de/';
  const body=xml(e+'c/marketing-jobs',e+'job/EBQEBQGLOBAL912EXTERNALDEDE/Social-Media');
  const [b]=await check('enbw',body);
  assert.equal(b.classification.decision,'review');
  assert.equal(b.source_job_id,'912');
  await assert.rejects(check('enbw',body,{discovery_only:false}));
  await assert.rejects(check('enbw',xml(e+'c/marketing-jobs')));
  await assert.rejects(check('zeiss-group',xml(z+'Marketing-JR12345')));
});
test('Festo search checks Germany and completeness, other departments are not marketing jobs',async()=>{
  const html='<html><tr class="data-row"><td><a href="/job/Ulm-Team/123/" class="jobTitle-link">Performance Marketing</a> Ulm, DE, 89073</td></tr> Ergebnisse 1 – 1 von 1 Seite 1 von 1</html>';
  assert.equal((await check('festo',html))[0].classification.decision,'review');
  assert.deepEqual(await check('festo',html.replace('Performance Marketing','Recruiting')),[]);
  await assert.rejects(check('festo',html.replace('von 1 Seite','von 2 Seite')));
  await assert.rejects(check('festo',html.replace(', DE,',', AT,')));
});
test('Eberspächer validates widget totals and keeps possible roles in review',async()=>{
  const html='<a class="sfjob" href="/de/jobboerse/detail/role"><div class="sfbold">CRM Manager</div> Stellen ID 122 <div class="sfjob-location">Esslingen</div></a>';
  const data={html,hasMoreResults:false,totalResults:1};
  const [a]=await check('eberspaecher',JSON.stringify(data));
  assert.equal(a.classification.decision,'review');
  assert.equal(a.source_job_id,'122');
  await assert.rejects(check('eberspaecher',JSON.stringify({...data,hasMoreResults:true})));
  await assert.rejects(check('eberspaecher',JSON.stringify({...data,totalResults:3})));
});
test('Schwarz compares structured job, visible location, application, postcode and canonical URL',async()=>{
  const url='https://jobs.schwarz/jobsearch/hr/praktikum-digital-marketing-GT1234';
  const data={'@type':'JobPosting',title:'Praktikum Digital Marketing',description:'Deine Aufgaben Suchmaschinen und Web-Analytics Dein Profil Google Ads',hiringOrganization:{name:'SchwarzCorporateSolutions'},identifier:{value:'GT1234'},jobLocation:{address:{addressCountry:'DE',postalCode:'74172'}},datePosted:'2026-10-17'};
  const body='<link rel="canonical" href="'+url+'"><script type="application/ld+json">'+JSON.stringify(data)+'</script>'+
    'Jetzt bewerben Teilen Standort Musterweg 4 74172 Neckarsulm Abteilung Marketing Arbeitsmodell Vollzeit Stellen-ID 1234';
  const s=sources.find(s=>s.company_id==='schwarz-corporate-solutions');
  const run=detail=>fetchBoard(s,{get:async u=>({body:u===s.endpoint?xml(url):detail})});
  const j=normalizeJob((await run(body)).jobs[0],s);
  assert.equal(j.classification.decision,'publish');
  assert.equal(j.locations[0].city,'Neckarsulm');
  assert(!j.tags.includes('Google Ads'));
  await assert.rejects(run(body.replace('Stellen-ID 1234','Stellen-ID 1134')));
  await assert.rejects(run(body.replace('74172 Neckarsulm','74076 Heilbronn')));
  await assert.rejects(run(body.replace('Jetzt bewerben','Bewerbung geschlossen')));
});
