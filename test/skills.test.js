import test from 'node:test';
import assert from 'node:assert/strict';
import {queryUnits,skillCatalog} from '../src/lib/skills.js';
import {extractSkills,classify,shouldFetchMarketingDetail} from '../src/lib/taxonomy.js';
import {locations} from '../src/lib/geo.js';
import {matches} from '../src/lib/search.js';
import {searchBody,detailBody} from '../src/lib/seo.js';
import {normalizeJob,dedupeJobs} from '../src/lib/normalize.js';
const company={id:'fixture',name:'Fixture',slug:'fixture',employer_type:'agency'};
const job=normalizeJob({id:'1',title:'Senior SEA Manager',url:'https://example.com/job/1',locations:['Berlin'],description:'Deine Aufgaben: Google AdWords, Bing Ads und Google Analytics 4. Budgetplanung, Kampagnenmanagement und Reporting. Dein Profil: SQL, Projektmanagement, A/B-Testing. Was wir bieten: Braze und HubSpot sind unsere Kunden.'},{id:'fixture',company_id:'fixture'},'2026-10-27T12:00:00Z');
test('tools and practical abilities require evidence in role tasks or qualifications',()=>{
  for(const tag of ['Google Ads','Microsoft Ads','GA4','SQL','Budgetsteuerung','Projektmanagement','A/B-Testing'])assert.ok(job.tags.includes(tag),tag);
  assert.ok(!job.tags.includes('Braze'));assert.ok(!job.tags.includes('HubSpot'));
  assert.ok(job.tags.every(tag=>job.skill_evidence.some(e=>e.tag===tag&&e.evidence)));
  assert.equal(new Set(skillCatalog.map(s=>s.label)).size,skillCatalog.length);
  assert.equal(extractSkills('Software Engineer','About us: Google Ads. Benefits: SQL.').length,0);
});
test('synonym queries consume whole phrases, prefer specific skills and combine remaining text',()=>{
  const j={...job,company:'Fixture'};
  for(const q of ['AdWords Berlin','Bing Ads SQL','Google Analytics 4 Projektmanagement','SEA A/B Testing','budget management'])assert.equal(matches(j,new URLSearchParams({q})),true,q);
  assert.deepEqual(queryUnits('Google Analytics 4 Berlin'),{skills:['GA4'],terms:['berlin']});
  assert.equal(matches(j,new URLSearchParams({q:'Braze Berlin'})),false);
  assert.deepEqual(queryUnits('SQLish'),{skills:[],terms:['sqlish']});
});
test('multiple skill filters require all abilities and combine with location, role and synonyms',()=>{
  const j={...job,company:'Fixture'};
  assert.equal(matches(j,new URLSearchParams('skill=Google+Ads&skill=SQL&city=Berlin&q=AdWords')),true);
  assert.equal(matches(j,new URLSearchParams('skill=Google+Ads&skill=Braze')),false);
  assert.equal(matches(j,new URLSearchParams('skill=SQL&city=München')),false);
});
test('search renders labelled grouped skill checkboxes with counts, and details link back to skill filters',()=>{
  const html=searchBody([job],[company]);
  assert.ok(html.includes('Skills & Fähigkeiten'));assert.ok(html.includes('name="skill" value="SQL"'));
  assert.ok(html.includes('Strategie &amp; Zusammenarbeit'));assert.ok(html.includes('id="skill-search"'));
  assert.ok(!html.includes('name="skill" value="Braze"'));
  const detail=detailBody(job,company,'https://example.com','2026-10-27T12:00:00Z');
  assert.ok(detail.includes('href="/jobs/?skill=SQL"'));
});
test('creative roles need a concrete performance responsibility; boilerplate never qualifies',()=>{
  assert.equal(classify('Performance Creative Strategist','Your tasks: Develop Paid Social ads and test campaign creatives. About us: Media agency.').decision,'publish');
  assert.equal(classify('Video Editor – Performance Marketing','Was Dich bei uns erwartet: Du erstellst Paid Social Werbeanzeigen. Das bringst du mit: Videoschnitt.').decision,'publish');
  assert.equal(classify('Video Editor','Your tasks: Edit event videos. About us: Performance marketing agency.').decision,'reject');
  assert.equal(classify('Creative Designer','Your tasks: Create brand illustrations. Your qualifications: Paid Social.').decision,'reject');
  assert.equal(classify('Graphic Designer','Your tasks: Design product packaging and collaborate with the Performance Marketing team.').decision,'reject');
  assert.equal(classify('New Business Director Commerce & Retail Media','Your tasks: Sell our retail media services.').decision,'reject');
  assert.equal(shouldFetchMarketingDetail('Marketing Manager'),true);
  assert.equal(shouldFetchMarketingDetail('Performance Software Engineer'),false);
});
test('a nearby city in parentheses is not an additional office location',()=>{
  assert.deepEqual(locations(['Achim (bei Bremen)']).map(l=>l.city),['Achim']);
});
test('gender suffix variants do not inflate otherwise identical jobs',()=>{
  const j={...job,title:'Working Student Marketing (f/m/d)'};
  const other={...job,id:'other',source_url:'https://example.com/job/2',title:'Working Student Marketing (w/m/d)'};
  assert.equal(dedupeJobs([j,other]).length,1);
  assert.equal(dedupeJobs([j,{...other,locations:locations(['Hamburg'])}]).length,2);
});
