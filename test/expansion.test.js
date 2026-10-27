import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseGreenhouse} from '../src/ingest/adapters/greenhouse.js';
import {parseAshby} from '../src/ingest/adapters/ashby.js';
import {unavailableRobots} from '../src/ingest/http.js';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify,extractSkills} from '../src/lib/taxonomy.js';
import {locations} from '../src/lib/geo.js';
const fixture=async name=>JSON.parse(await readFile(new URL(`./fixtures/${name}.json`,import.meta.url)));
const source={id:'example',company_id:'example',board_url:'https://example.com/'};

test('Greenhouse verifies complete board and does not invent publication date from updated_at',async()=>{
  const payload=await fixture('greenhouse');const rows=parseGreenhouse(payload);
  assert.equal(rows[0].date_posted,null);
  assert.equal(normalizeJob(rows[0],source).classification.decision,'publish');
  assert.throws(()=>parseGreenhouse({...payload,meta:{total:2}}),/Unvollständig/);
  assert.throws(()=>parseGreenhouse({jobs:[],meta:{}}));
});
test('Ashby nested secondary postalAddress preserves German eligibility',()=>{
  const [row]=parseAshby({jobs:[{id:'a',title:'Growth Marketing Lead',location:'London',address:{postalAddress:{addressCountry:'GB'}},secondaryLocations:[{location:'Berlin',address:{postalAddress:{addressCountry:'DE',addressLocality:'Berlin'}}}],isRemote:true,jobUrl:'https://jobs.ashbyhq.com/example/a'}]});
  const job=normalizeJob(row,source);assert.deepEqual(job.eligible_countries,['DE']);assert.equal(job.classification.decision,'publish');
});
test('robots unavailable exception is limited to documented public Ashby API; feed 401 still fails',async()=>{
  const ashby={...source,ats:'ashby',endpoint:'https://api.ashbyhq.com/posting-api/job-board/example',public_api_documentation:'https://developers.ashbyhq.com/docs/public-job-posting-api'};
  assert.equal(unavailableRobots(new Error('HTTP 401'),ashby),true);
  for(const code of [403,429,500,503])assert.equal(unavailableRobots(new Error(`HTTP ${code}`),ashby),false);
  assert.equal(unavailableRobots(new Error('HTTP 401'),{...ashby,public_api_documentation:null}),false);
  assert.equal(unavailableRobots(new Error('HTTP 401'),{...ashby,endpoint:'https://example.com/api'}),false);
  await assert.rejects(fetchBoard(ashby,{get:async()=>{throw new Error('HTTP 401');}},{}),/HTTP 401/);
});
test('only explicit affirmative German remote evidence establishes eligibility',()=>{
  const raw={id:'r',title:'Performance Marketing Manager',url:'https://example.com/r',locations:['Remote'],description:'Work fully remote from Germany.'};
  const job=normalizeJob(raw,source);assert.equal(job.classification.decision,'publish');assert.deepEqual(job.eligible_countries,['DE']);assert.equal(job.locations.length,0);assert.ok(job.geography_evidence);
  for(const description of ['Work remotely in Europe.','Our headquarters are in Germany.','This role cannot be remote from Germany.','Remote from Germany is not allowed.']) {
    assert.equal(normalizeJob({...raw,description},source).classification.decision,'reject',description);
  }
});
test('German location coverage does not match an explicitly foreign Berlin',()=>{
  assert.equal(locations(['Flensburg','Herrenberg']).length,2);
  assert.equal(locations(['Berlin, New Hampshire, United States']).length,0);
});
test('marketing channels do not admit recruiters, engineers or product managers',()=>{
  for(const title of ['Recruiter Performance Marketing','Paid Search Engineer','Lead Product Manager, Paid Search Tech','Staff Decision Scientist, Paid Search','Fullstack Entwickler*in Fokus Shopify & CRO'])assert.equal(classify(title,'Your tasks: Run paid search campaigns.').decision,'reject');
  assert.equal(classify('Senior Google Ads Manager').category,'paid-search');
  assert.equal(classify('Marketing Operations & Automation Manager').decision,'publish');
  assert.equal(classify('Performance Manager','Deine Aufgaben: Du steuerst Google Ads Kampagnen und das Budget.').decision,'publish');
});
test('skill evidence may come from requirements but not company or benefits boilerplate',()=>{
  const tags=extractSkills('SEA Manager','Deine Aufgaben: Kampagnen steuern. Dein Profil: Erfahrung mit Google Ads und GA4. Was wir bieten: HubSpot und SQL Workshops.');
  assert.deepEqual(tags.map(t=>t.tag),['Google Ads','SEA / Paid Search','GA4']);
  assert.equal(classify('Social Media Manager','Your tasks: Plan organic social content. About You: You know paid social.').category,'social-media-marketing');
  assert.equal(classify('B2B Partnerships & Influencer Marketing Manager','Your tasks: Manage the partnership lifecycle and campaigns.').category,'affiliate-partnerships');
  assert.notEqual(classify('Marketing Manager','Your tasks: Manage the contract lifecycle.').category,'crm-lifecycle');
});
test('contradictory official closure evidence withholds a listed ATS job',()=>{
  const raw={id:'withheld',title:'Performance Marketing Manager',locations:['Berlin'],url:'https://example.com/withheld'};
  assert.equal(normalizeJob(raw,{...source,withheld_job_ids:['withheld']}).classification.decision,'review');
});
