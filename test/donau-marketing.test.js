import test from 'node:test';
import assert from 'node:assert/strict';
import {dfaCards,dfaJob,dfaJobs,fetchDfa,hensoldtCards,hensoldtJob,hensoldtJobs,fetchHensoldt} from '../src/ingest/adapters/donau-marketing.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';

const title='Content Creator Social Media (m/w/d)';
const listing='<html><div class="f-career-card"><h2 class="f-sub-heading-regular">'+title+'</h2><div class="dfa-job-meta">Neu-Ulm</div>'+
  '<div class="text-block-8">Voll- oder Teilzeit</div><a data-cta="job-apply" href="/bewerbung-content-creator"></a>'+
  '<a data-cta="job-details" href="/karriere/content-creator-social-media"></a></div></html>';
const [card]=dfaCards(listing);
const schema={'@type':'JobPosting',title,identifier:{value:card.id},url:card.url.replace('www.',''),
  datePosted:'2026-11-11',validThrough:'2027-05-31T23:59:59+02:00',directApply:true,employmentType:['FULL_TIME','PART_TIME'],
  hiringOrganization:{name:'Deutsche Friseurakademie'},jobLocation:{address:{addressLocality:'Neu-Ulm',addressCountry:'DE'}},
  description:'Deine Aufgaben: Du postest auf Instagram und betreust die Community. Dein Profil: Praxis in Fotografie und Videoschnitt. Wir bieten: Kurse für Suchmaschinenoptimierung.'};
const detail='<html><link href="'+card.url+'" rel="canonical"/><h1 class="dfa-job-detail-h1">'+title+'</h1>'+
  '<a href="/bewerbung-content-creator">Bewerben</a><script type="application/ld+json">'+JSON.stringify(schema)+'</script></html>';
const dfa={id:'dfa',company_id:'dfa-neu-ulm',endpoint:dfaJobs};
test('Neu-Ulm needs the live list, exact employer job schema and dedicated form',async()=>{
  const results=await fetchDfa(dfa,{get:async u=>({body:u===card.url?detail:'<html><form id="wf-form-DFA-Bewerbung-Content-Creator"></form></html>'})},{body:listing},()=>{});
  const job=normalizeJob(results.jobs[0],dfa,'2026-12-25T00:00:00Z');
  assert.equal(job.locations[0].city,'Neu-Ulm');
  assert.equal(job.classification.decision,'publish');
  assert.equal(job.employment_type,'Voll- oder Teilzeit');
  assert.equal(normalizeJob(results.jobs[0],dfa,'2027-06-01T00:00:00Z').status,'closed');
  assert.throws(()=>dfaCards(listing+listing));
  await assert.rejects(fetchDfa(dfa,{get:async()=>({body:detail})},{body:listing},()=>{}),/Formular|formular/);
  for(const token of ['validThrough','directApply','Neu-Ulm','hiringOrganization','canonical','/bewerbung-content-creator'])
    assert.throws(()=>dfaJob(detail.replace(token,'other'),card));
});
test('A social content role needs channel management duties, not only tool names',()=>{
  assert.equal(classify(title,'Deine Aufgaben:\nDu postest auf TikTok und misst KPIs.').decision,'publish');
  assert.notEqual(classify(title,'Deine Aufgaben:\nDu filmst für TikTok.\nDein Profil:\nDu postest auf TikTok und misst KPIs.').decision,'publish');
});
const tile='<html><span id="tile-search-results-label">Es werden 1 bis 1 von 1 Stellen angezeigt</span>Suchergebnisse für &quot;Marketing&quot;.'+
  '<li class="job-tile job-id-987 job-row-index-1" data-url="/job/Ulm/987/" data-row-index="1">'+
  '<a class="jobTitle-link color" href="/job/Ulm/987/">Werkstudent Marketing</a>'+
  '<div id="job-987-desktop-section-multilocation-value">Ulm, DE, 89077</div></li></html>';
const role='<html><link rel="canonical" href="https://jobs.hensoldt.net/job/Ulm/987/"/><meta itemprop="datePosted" content="Tue Dec 15 02:00:00 UTC 2026">'+
  '<meta itemprop="hiringOrganization" content="HENSOLDT"><meta itemprop="streetAddress" content="Ulm, DE, 89077">'+
  '<span itemprop="title">Werkstudent Marketing</span><span data-careersite-propertyid="customfield5">12</span>'+
  '<span data-careersite-propertyid="businessunit">HENSOLDT AG</span><span class="jobGeoLocation">Ulm, DE, 89077</span>'+
  '<strong>Deine Aufgaben</strong>Marketing und Social Media für Industriekunden betreuen.'+
  '<strong>Dein Profil</strong><ul><li>Ein Studium im Bereich Kommunikation oder Marketing</li></ul>'+
  '<a href="/talentcommunity/apply/987/?locale=de_DE">Jetzt bewerben</a><script>{"internalId":"12-de_DE"}</script></html>';
test('Ulm uses one requisition across locales and rejects incomplete or switched results',async()=>{
  const s={company_id:'hensoldt-group',endpoint:hensoldtJobs};
  const r=await fetchHensoldt(s,{get:async()=>({body:role})},{body:tile},()=>{});
  assert.equal(r.jobs[0].id,'12');
  assert.equal(r.jobs[0].locations[0].city,'Ulm');
  assert.equal(r.jobs[0].date_posted,'2026-12-15');
  const [c]=hensoldtCards(tile);
  for(const token of ['von 1 Stellen','data-url','Ulm/987','jobTitle-link','Marketing&quot;'])
    assert.throws(()=>hensoldtCards(tile.replace(token,'other')));
  for(const token of ['12-de_DE','89077','HENSOLDT AG','canonical','apply/987','datePosted'])
    assert.throws(()=>hensoldtJob(role.replace(token,'other'),c));
});
