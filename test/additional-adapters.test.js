import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRecruitee,publicRecruiteeLinks} from '../src/ingest/adapters/recruitee.js';
import {classify} from '../src/lib/taxonomy.js';
test('Recruitee: vanity domain fallback requires current public job ID, link, tenant and slug',()=>{
 const board_url='https://karriereteachingsocials.recruitee.com/';
 const s={company_id:'teaching-socials',board_identifier:'karriereteachingsocials',board_url,endpoint:board_url+'api/offers.xml'};
 const job={id:123,title:'Senior Online Marketing Manager',careers_url:'https://karriere.teachingsocials.de/o/role',
   remote:true,locations:[{city:'Hockenheim',country_code:'DE'},{city:'Berlin',country_code:'DE'}],
   description:'Hier übernimmst du die Verantwortung für unsere Performance-Marketing-Aktivitäten. Deine täglichen To-Dos umfassen Kampagnen und Google Ads. Warum Teaching Socials? SQL.'};
 const html='<script>var tenant={"companyId":127445,"other":0}</script><a href="/o/role">Job</a>'+
   '<div data-component="PublicApp" data-props="'+JSON.stringify({appConfig:{offers:[{externalId:123,slug:'role'}]}}).replaceAll('"','&quot;')+'"></div></html>';
 const [row]=publicRecruiteeLinks({offers:[job]},html,s);
 assert.deepEqual(row.locations,[{country:'DE'}]);
 assert.equal(row.url,board_url+'o/role');
 assert.equal(row.apply_url,row.url);
 assert.doesNotMatch(row.description,/SQL/);
 for(const part of ['127445','123','href','slug','</html>'])assert.throws(()=>publicRecruiteeLinks({offers:[job]},html.replace(part,'x'),s));
 assert.throws(()=>publicRecruiteeLinks({offers:[{...job,locations:[{country_code:'AT'}]}]},html,s));
 assert.throws(()=>publicRecruiteeLinks({offers:[{...job,careers_url:'https://example.org/o/role'}]},html,s));
});
test('Campaign sales alone are excluded and Head of Content needs concrete brand and demand responsibility',()=>{
 assert.equal(classify('Vertriebsmitarbeiter Online Marketing','Deine Aufgaben: Verkaufe Meta Ads Kampagnen').decision,'reject');
 assert.notEqual(classify('Head of Content','Deine Aufgaben: Leitung des Content-Teams').decision,'publish');
 assert.equal(classify('Head of Content','Deine Aufgaben: Content-Strategie für alle unsere Brands, Performance aller Kanäle. Reichweite, Engagement und Anfragen steigern.').decision,'publish');
});
import {parseSoftgardenBoard,parseSoftgardenDetail} from '../src/ingest/adapters/softgarden.js';
import {parseHavasBoard} from '../src/ingest/adapters/havas.js';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';
const now='2026-10-27T12:00:00Z';
const source={id:'fixture',company_id:'fixture',ats:'softgarden',board_url:'https://example.com/de/vacancies',endpoint:'https://example.com/de/vacancies',allowed_hosts:['example.com']};
const board=`<script>var complete_job_id_list = jobs_selected = [1,2];</script><section><div class="matchElement" id="job_id_1"><div class="matchValue title"><a href="../job/1/sea?l=de">SEA Manager</a></div><span class="location-view-item">Berlin</span></div><div class="matchElement" id="job_id_2"><div class="matchValue title"><a href="../job/2/dev?l=de">Software Engineer</a></div><span class="location-view-item">Berlin</span></div></section>`;
const detail=`<link rel="canonical" href="https://example.com/job/1/sea"><script type="application/ld+json">${JSON.stringify({'@type':'JobPosting',title:'SEA Manager',description:'Deine Aufgaben: Google Ads und Budgetplanung. Dein Profil: GA4.',jobLocation:{address:{addressLocality:'Berlin',addressCountry:'DE'}},datePosted:'2026-10-20',employmentType:['FULL_TIME']})}</script>`;
test('Recruitee uses explicit locations, published date and requirements without HQ inference',()=>{
  const raw={id:1,title:'Performance Marketing Manager',careers_url:'https://example.com/o/job',remote:true,country_code:'DE',location:'Homeoffice',published_at:'2026-10-22 07:35:29 UTC',description:'Deine Aufgaben: Paid Social Kampagnen.',requirements:'SQL und HubSpot.'};
  const j=normalizeJob(parseRecruitee({offers:[raw]})[0],source,now);
  assert.equal(j.date_posted,'2026-10-22T07:35:29.000Z');assert.ok(j.eligible_countries.includes('DE'));assert.equal(j.locations[0].city,null);assert.ok(j.tags.includes('SQL'));
  assert.equal(normalizeJob(parseRecruitee({offers:[{...raw,country_code:'FR'}]})[0],source,now).classification.decision,'reject');
  for(const payload of [{offers:[raw],has_more:true},{offers:[raw],total:2},{offers:[raw,raw]},{}])assert.throws(()=>parseRecruitee(payload));
});
test('documented public Recruitee XML feed preserves published offers and rejects malformed/unsafe XML',()=>{
  const xml='<hash><offers><offer><id type="integer">1</id><title>SEA Manager</title><status>published</status><careers-url>https://example.com/o/job</careers-url><remote type="boolean">true</remote><country-code>DE</country-code><published-at>2026-10-22 07:35:29 UTC</published-at><description>Deine Aufgaben: Google Ads.</description><locations><location><name>Berlin</name><city>Berlin</city><country-code>DE</country-code></location></locations></offer></offers></hash>';
  const job=normalizeJob(parseRecruitee(xml)[0],source,now);assert.equal(job.classification.decision,'publish');assert.equal(job.locations[0].city,'Berlin');assert.equal(job.remote_type,'Remote');assert.ok(job.tags.includes('Google Ads'));
  assert.equal(parseRecruitee(xml.replace('published','closed'))[0].closed,true);
  assert.deepEqual(parseRecruitee('<hash><offers type="array"/></hash>'),[]);
  for(const bad of [xml.slice(0,-7),'<!DOCTYPE hash>'+xml,'<hash><other/></hash>','<html>Login</html>'])assert.throws(()=>parseRecruitee(bad));
});
test('Softgarden list completeness and references are checked before any details',()=>{
  assert.equal(parseSoftgardenBoard(board,source).length,2);
  for(const changed of [board.replace('[1,2]','[1,2,3]'),board.replace('job_id_2','job_id_1'),board.replace('../job/1/sea','https://evil.example/job/1/sea'),'<html>New template</html>'])assert.throws(()=>parseSoftgardenBoard(changed,source));
  const raw=parseSoftgardenBoard(board,source)[0];assert.ok(parseSoftgardenDetail(detail,raw).description.includes('Google Ads'));
  assert.throws(()=>parseSoftgardenDetail(detail,{...raw,id:'2'}));assert.throws(()=>parseSoftgardenDetail(detail,{...raw,title:'Other role'}));
});
test('Softgarden fetches only plausible marketing details and checks robots for each',async()=>{
  const requests=[],checked=[];
  const result=await fetchBoard(source,{get:async(url,options)=>{requests.push({url,options});return {status:200,headers:{},body:url===source.endpoint?board:detail};}},{complete_snapshot:true,etag:'old'},async(_,url)=>checked.push(url));
  assert.equal(requests.length,2);assert.equal(checked.length,1);assert.equal(result.jobs.length,2);assert.equal(requests[0].options.headers['if-none-match'],undefined);
});
const havas=`<section id="offene-stellen"><div class='havas-jobs'><div><a href='https://wd3.myworkdaysite.com/recruiting/havas/GroupExternalCareerSite/job/Frankfurt/SEA_JR001'>SEA Manager</a></div><div>Hamburg, Frankfurt, DE</div></div><div class="elementor-shortcode"></div></section>`;
test('Havas parses only its complete official widget and exact employer links',()=>{
  const raw=parseHavasBoard(havas)[0],job=normalizeJob(raw,source,now);
  assert.equal(raw.id,'JR001');assert.equal(job.date_posted,null);assert.equal(job.classification.decision,'publish');assert.deepEqual(job.locations.map(l=>l.city),['Frankfurt am Main','Hamburg']);
  for(const changed of [havas.replace('wd3.myworkdaysite.com','evil.example'),havas.replace('offene-stellen','changed'),havas.replace('Hamburg, Frankfurt, DE',''),havas+havas])assert.throws(()=>parseHavasBoard(changed));
});
