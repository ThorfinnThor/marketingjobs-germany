import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
import {normalizeJob,activeJobs} from '../src/lib/normalize.js';
import {publicRecruiteeLinks} from '../src/ingest/adapters/recruitee.js';
import {dailyGroup} from '../src/ingest/schedule.js';

const src={id:'test',company_id:'rsu',ats:'native-approved',focus_fulltime:true,
  board_url:'https://example.org/de',endpoint:'https://example.org/de',detail_template:'ulm-acquisition',allowed_hosts:['example.org']};
const script=j=>'<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',...j})+'</script>';
const at='2026-12-25T10:00:00Z';
const run=(s,list,detail)=>fetchBoard(s,{get:async u=>({body:u===s.endpoint?list:detail})});

test('Wellster: nur vom Arbeitgeber verlinktes Portal mit übereinstimmender ID und URL',()=>{
  const board_url='https://wellsterhealthtechgroup.recruitee.com/';
  const s={company_id:'feed-3d65f60c7cbc14bc',board_identifier:'wellsterhealthtechgroup',board_url,endpoint:board_url+'api/offers.xml'};
  const job={id:123,title:'CRM Manager',careers_url:'https://wellsterhealth.recruitee.com/o/role',locations:[{city:'München',country_code:'DE'}]};
  const html='<script>var tenant={"companyId":127880,"other":0}</script><a href="/o/role">Job</a>'+
    '<div data-component="PublicApp" data-props="'+JSON.stringify({appConfig:{offers:[{externalId:123,slug:'role'}]}}).replaceAll('"','&quot;')+'"></div></html>';
  assert.equal(publicRecruiteeLinks({offers:[job]},html,s)[0].url,board_url+'o/role');
  assert.throws(()=>publicRecruiteeLinks({offers:[job]},html.replace('123','124'),s));
  assert.throws(()=>publicRecruiteeLinks({offers:[job]},html.replace('127880','127881'),s));
});

test('RSU: vollständige Liste, aktive Detailseite, Arbeitszeit und Ulmer Adresse nötig',async()=>{
  const list='RSU Jobs HRworks <a href="/de?id=123"><h2>Newsletter</h2></a><a href="/de?id=456"><h2>IT</h2></a>';
  const job={title:'Newsletter',hiringOrganization:{name:'RSU'},jobLocation:[{address:{addressLocality:'Ulm',addressRegion:'DE-BW'}}],
    responsibilities:'E-Mail-Marketing und Newsletter erstellen',employmentType:'FULL_TIME'};
  const detail='Bewerben Arbeitszeit Vollzeit Standort '+script(job);
  const r=await run(src,list,detail);
  assert.equal(r.raw_count,2);
  assert.equal(r.jobs.length,1);
  const j=normalizeJob(r.jobs[0],src,at);
  assert.equal(j.category,'email-automation');
  assert.equal(j.locations[0].city,'Ulm');
  assert.equal(j.classification.decision,'publish');
  assert.equal(j.source_url,'https://example.org/de?id=123');
  assert.equal((await run(src,list,detail.replace('FULL_TIME','PART_TIME'))).jobs.length,0);
  await assert.rejects(run(src,list,detail.replace('Bewerben','')),/RSU/);
  await assert.rejects(run(src,list,detail.replace('Ulm','Berlin')),/RSU/);
  await assert.rejects(run(src,list+'<a href="/de?id=777">Test</a>',detail),/unvollständig/);
  await assert.rejects(run(src,list+'<a rel="next">weiter</a>',detail),/Seitennavigation/);
});

test('ARTDECO: separate HRworks employer, markup in title and Bavarian location',async()=>{
  const s={...src,company_id:'artdeco'};
  const list='ARTDECO | Stellenportal HRworks <a href="/de?id=01" title="Office <br> Sales"><h2>Office</h2></a>'+
    '<a href="/de?id=02"><h2>Paid Social &amp; Native Ads</h2></a>';
  const detail='Bewerben Arbeitszeit Vollzeit Standort '+script({title:'Paid Social & Native Ads',hiringOrganization:{name:'ARTDECO cosmetic'},
    employmentType:'FULL_TIME',jobLocation:[{address:{addressLocality:'Karlsfeld',addressRegion:'DE-BY'}}],
    responsibilities:'Du steuerst Paid-Social-Kampagnen mit Schwerpunkt Meta.'});
  const [raw]=(await run(s,list,detail)).jobs;
  const n=normalizeJob(raw,s,at);
  assert.equal(n.category,'paid-social');
  assert.equal(n.locations[0].city,'Karlsfeld');
  assert.equal(n.employment_type,'Vollzeit');
  await assert.rejects(run(s,list,detail.replace('ARTDECO cosmetic','RSU')),/ARTDECO/);
  await assert.rejects(run(src,list,detail),/HRworks/);
});

test('Rossi: genuine section, mixed schedule and end of local closing day',async()=>{
  const s={...src,company_id:'rossi-group',allow_source_sections:true};
  const page=script({title:'Head of Performance Marketing',hiringOrganization:{name:'Rossi Group'},description:'Paid Ads',
    employmentType:['FULL_TIME','PART_TIME'],jobLocation:{address:{addressLocality:'Ulm',addressCountry:'DE'}},
    url:s.board_url+'#marketing',validThrough:'2026-12-25'})+
    '<article id="marketing">Vollzeit oder Teilzeit Head of Performance Marketing <a href="#bewerben">Jetzt</a></article><section id="bewerben"></section>';
  const [raw]=(await run(s,page)).jobs;
  const j=normalizeJob(raw,s,at);
  assert.equal(j.employment_type,'Vollzeit / Teilzeit');
  assert.equal(j.source_url,s.board_url+'#marketing');
  assert.equal(activeJobs([j],'2026-12-25T22:59:59.000Z').length,1);
  assert.equal(activeJobs([j],'2026-12-25T23:00:00.000Z').length,0);
  await assert.rejects(run(s,page.replace('oder Teilzeit','')),/Arbeitszeit/);
  await assert.rejects(run(s,page.replace('id="marketing"','id="social"')),/Stellenanker/);
});

test('Nur neue Fokusquellen auf Vollzeit einschränken und Standortbelege auf einzelne Jobs begrenzen',()=>{
  const s={...src,ats:'personio',location_evidence:[{job_id:'2',country:'DE',label:'Remote',verified_at:at,evidence_url:'https://example.org/job/2'}]};
  const raw={id:'2',url:'https://example.org/job/2',title:'Performance Marketing Manager',locations:[{label:'Remote'}],remote_type:'Remote',employment_type:'Vollzeit'};
  const decision=(props,source=s)=>normalizeJob({...raw,...props},source,at).classification.decision;
  assert.equal(dailyGroup(s),'corporate');
  assert.equal(decision({}),'publish');
  assert.equal(decision({id:'3'}),'reject');
  for(const employment_type of [null,'Praktikum','Werkstudent','Teilzeit'])assert.equal(decision({employment_type}),'reject');
  for(const title of ['Trainee Performance Marketing','CRM & Operations Intern','Brand Marketing Manager','Growth Marketing Manager (Teilzeit)'])assert.equal(decision({title}),'reject');
  assert.equal(decision({employment_type:'Teilzeit'},{...s,focus_fulltime:false}),'publish');
  const xml='<workzag-jobs><position><id>9</id><office>Ulm</office><name>Growth Marketing Manager</name><employmentType>freelance</employmentType><schedule>full-time</schedule></position></workzag-jobs>';
  assert.equal(normalizeJob(parsePersonio(xml,s)[0],s,at).classification.decision,'reject');
});
