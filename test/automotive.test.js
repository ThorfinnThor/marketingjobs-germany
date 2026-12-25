import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {automotiveEndpoint,automotiveList} from '../src/ingest/adapters/automotive.js';
import {mercedesList,mercedesDetail} from '../src/ingest/adapters/mercedes.js';
import {expiry} from '../src/ingest/adapters/corporate.js';
import {normalizeJob} from '../src/lib/normalize.js';

const root='https://jobs.mercedes-benz.com/de';
const url=root+'/praktikum-digital-marketing-11-mer0000abc';
const xml='<urlset><url><loc>'+root+'</loc></url><url><loc>'+url+'</loc></url></urlset>';
const m={id:'mer0000abc',url};
const ld=j=>'<script type="application/ld+json">'+JSON.stringify(j)+'</script>';
const merc=(country='DE',job='MER0000ABC',name='Mercedes-Benz AG')=>ld({'@graph':[{
  '@type':'JobPosting','@id':url+'#job-posting',identifier:{value:m.id},jobLocation:{address:{addressCountry:country,addressLocality:'Stuttgart'}},
  hiringOrganization:{name},title:'Praktikum Digital Marketing und Performance Management',datePosted:'2026-01-10',
  description:'<h2>Aufgaben</h2>Website-Analysen und Paid-Kampagnen für Newsletter. <h2>Qualifikationen</h2>Braze',directApply:true
}]})+'<a href="https://tas-DAIMLER.taleo.net/careersection/ex/jobapply.ftl?job='+job+'&amp;lang=de">';
test('Mercedes validates the public index, legal entity, exact opening and application',async()=>{
  const s={company_id:'mercedes-benz',id:'mb',ats:'native-approved',detail_template:'mercedes-de',endpoint:root+'-sitemap.xml'};
  const checked=[];
  const r=await fetchBoard(s,{get:async u=>({body:u===s.endpoint?xml:merc()})},{},async(_,u)=>checked.push(u));
  assert.deepEqual(checked,[url]);
  const j=normalizeJob(r.jobs[0],s);
  assert.equal(j.classification.decision,'publish');
  assert.equal(j.locations[0].city,'Stuttgart');
  assert(!j.tags.includes('Braze'));
  assert.equal(mercedesDetail(m,merc('US')),null);
  assert.equal(mercedesDetail(m,merc('DE','MER0000ABC','Another entity')),null);
  assert.throws(()=>mercedesDetail(m,merc('DE','wrong')));
  assert.throws(()=>mercedesDetail(m,merc().replace('job-posting','other')));
});
test('Mercedes rejects duplicate, incomplete or foreign sitemap data',()=>{
  for(const broken of [xml.slice(0,-10),xml.replace(url,'https://example.org/de/foo-1-mer0000abc'),xml.replace('</urlset>','<url><loc>'+url+'</loc></url></urlset>')])
    assert.throws(()=>mercedesList(broken));
});

const gjb=(name,city,title,uri)=>({LanguageCode:'DE',SearchResult:{SearchResultCount:1,SearchResultCountAll:1,SearchResultItems:[
  {MatchedObjectId:'42',MatchedObjectDescriptor:{ID:'42',ParentOrganizationName:name,PositionURI:uri,
    PositionLocation:[{Country:'46',CityName:city}],PositionTitle:title,PublicationStartDate:'2026-01-01'}}
]}});
const porsche=gjb('Dr. Ing. h.c. F. Porsche AG','Zuffenhausen','Praktikum Loyalty Marketing','https://jobs.porsche.com/index.php?ac=jobad&id=42');
const pbody='<h1 id="skip-to-main-heading">Praktikum Loyalty Marketing</h1><p><b>Einsatzort: </b>Stuttgart-Zuffenhausen</p>'+
  '<b>Gesellschaft: </b>Dr. Ing. h.c. F. Porsche AG</p><div>Job-Code: J000000042</div>'+
  '<a href="/index.php?ac=application&amp;jobad_id=42"><h2>Was erwartet dich?</h2>Dialogmarketing und Kundenbindung<h2>Weiter</h2>';
const source=(company_id,detail_template)=>({id:company_id,company_id,ats:'native-approved',detail_template,endpoint:automotiveEndpoint(detail_template)});
const run=(s,payload,html)=>fetchBoard(s,{get:async u=>({body:u===s.endpoint?JSON.stringify(payload):html})});
test('Porsche binds live detail to row, municipality, company, job code and application',async()=>{
 const s=source('porsche-ag','porsche-de');
 const {jobs}=await run(s,porsche,pbody);
 const j=normalizeJob(jobs[0],s);
 assert.equal(j.category,'crm-lifecycle');
 assert.equal(j.locations[0].city,'Stuttgart');
 assert.equal(j.classification.decision,'publish');
 for(const broken of [pbody.replace('=42','=43'),pbody.replace('Stuttgart-Zuffenhausen','Leipzig'),pbody.replace('Porsche','Other')])
   await assert.rejects(run(s,porsche,broken));
 assert.throws(()=>normalizeJob({...jobs[0],corporate_entity:'daimler-truck'},s));
});
test('Shared search endpoint never accepts truncated results or another tenant',()=>{
 for(const patch of [{SearchResultCountAll:2},{SearchResultCount:2}]){
  const payload=structuredClone(porsche);Object.assign(payload.SearchResult,patch);
  assert.throws(()=>automotiveList(payload,'porsche-de'));
 }
 assert.throws(()=>automotiveList(porsche,'daimler-truck-de'));
});
test('Daimler jobs check legal entity, structured deadline and external application number',async()=>{
 const s=source('daimler-truck','daimler-truck-de'),title='Praktikum Social Media';
 const payload=gjb('Daimler Buses GmbH','Neu-Ulm',title,'https://jobsearch.daimlertruck.com//index.php?ac=jobad&id=42');
 const h=ld([{'@type':'JobPosting',title,directApply:true,datePosted:'2026-01-01',validThrough:'2026-06-01',identifier:{value:111},
    hiringOrganization:{name:'Daimler Buses GmbH'},jobLocation:[{address:{addressCountry:'DE',addressLocality:'Neu-Ulm'}}],
    description:'DAS ERWARTET DICH Community und Social Media DAS BRINGST DU MIT'}])+'<input name="jobad_id" value="42"><a href="https://example.org/job/111/apply/email">';
 const {jobs}=await run(s,payload,h);
 const j=normalizeJob(jobs[0],s,'2026-06-02T00:00:00Z');
 assert.equal(j.company_id,'daimler-buses');assert.equal(j.status,'closed');
 assert.equal(j.valid_through,'2026-06-01T21:59:59.999Z');
 assert.equal(expiry('2026-01-23'),'2026-01-23T22:59:59.999Z');
 await assert.rejects(run(s,payload,h.replace('/111/apply/','/112/apply/')));
});
const bUrl='https://jobs.smartrecruiters.com/BoschGroup/123-internship';
const bs={id:'bosch',company_id:'bosch-rexroth',ats:'native-approved',detail_template:'bosch-postings',endpoint:bUrl,
 reviewed_postings:[{id:'123',uuid:'abc',url:bUrl,locality:'Ulm',evidence:'https://jobs.bosch.com/de/job/REF10D-marketing'}]};
const bj={uuid:'abc',company:{name:'Bosch Group'},jobFields:[{label:'Legal Entity',value:'Bosch Rexroth AG'}],isApplyAvailable:true,
 applyUrl:bUrl,jobAdLanguageCode:'de',postedDate:'2026-01-11',jobTitle:'Praktikum Marketing für Trainings',
 content:{sections:{jobDescription:{text:'Marketing zur Bewerbung von Trainings über Social Media und Newsletter'},additionalInformation:{text:'Google Ads'}}},
 jobAdLocation:'Testweg, 89081 Ulm, BW, Deutschland'};
test('Bosch requires verified IDs, employer, live application and German work address',async()=>{
 const {jobs}=await run(bs,bj);
 const j=normalizeJob(jobs[0],bs);
 assert.equal(j.locations[0].city,'Ulm');
 assert.equal(j.classification.decision,'publish');
 assert(j.tags.includes('Newsletter'));assert(!j.tags.includes('Google Ads'));
 assert.deepEqual((await run(bs,{...bj,isApplyAvailable:false})).closed_ids,['123']);
 for(const patch of [{uuid:'xyz'},{applyUrl:bUrl+'-other'},{jobAdLocation:'Vienna, Österreich'},{jobFields:[]}])
   await assert.rejects(run(bs,{...bj,...patch}));
});
