import test from 'node:test';
import assert from 'node:assert/strict';
import {collections,fetchCollection,parseDvinciList,parseDvinciDetail,parseFlixList,parseCheckList,parseCheckDetail,parseAboutList,parseAboutDetail} from '../src/ingest/adapters/employer-collections.js';
import {normalizeJob,dedupeJobs} from '../src/lib/normalize.js';

function source(detail_template){
 const [company_id,endpoint]=collections[detail_template];
 return {id:company_id+'-test',company_id,endpoint,detail_template,allowed_hosts:[new URL(endpoint).hostname]};
}
const mey=source('mey-dvinci');
const job={id:123,position:'Content Creator',jobPublicationURL:'https://mey.dvinci-hr.com/de/jobs/123/video',
 applicationFormURL:'https://mey.dvinci-hr.com/de/jobs/123/apply',jobOpening:{id:110,company:{name:'Mey GmbH & Co. KG'},orgUnit:{id:2,name:'Headquarter'},
 locations:[{name:'Albstadt-Lautlingen',country:{isoA2:'DE'}}]}};
test('d.vinci binds the specific employer, applicant link, title and location before publication',()=>{
 const [r]=parseDvinciList(JSON.stringify([job]),mey);
 const d={...job,jobOpening:{...job.jobOpening,workingTimes:[{name:'Vollzeit'}]},tasks:'Du bist das Gesicht unserer Marke.',profile:'Sehr gute Videoproduktion.',weOffer:'Google Ads'};
 const n=normalizeJob(parseDvinciDetail(JSON.stringify(d),r,mey),mey);
 assert.equal(n.employment_type,'Vollzeit');assert.equal(n.locations[0].region,'Baden-Württemberg');
 assert.equal(n.classification.decision,'publish');assert.ok(!n.tags.includes('Google Ads'));
 assert.throws(()=>parseDvinciDetail(JSON.stringify({...d,position:'CRM Manager'}),r,mey));
 assert.throws(()=>parseDvinciList(JSON.stringify([job]),source('wanzl-dvinci')));
 assert.throws(()=>parseDvinciList(JSON.stringify([{...job,applicationFormURL:'https://wrong.example/'}]),mey));
 assert.throws(()=>parseDvinciList(JSON.stringify([job,job]),mey));
 assert.throws(()=>parseDvinciList('[]',mey));
});

const flix=source('flix-cards');
const card=(id,city)=>'<div class="city regular card"><a href="/job/?jobid='+id+'"><h6>CRM Manager</h6><span class="location">'+city+'</span></a><div class="hidden-v hide jobSearchContent">Brief description</div></div>';
const body='<strong class="countjobs">3</strong>'+card(12,'Munich')+card(13,'Berlin')+card(14,'Lisbon')+'</html>';
const detail=(url,city)=>'<link rel="canonical" href="'+url+'"><h1>CRM Manager</h1><strong>City:</strong> '+city+'<br><a href="#JobForm">Apply</a><div id="greenhouse-internal-id" data-internal-id="879"></div>About the role CRM campaigns via Braze with reporting. About you : Several years of experience. What we offer Google Ads courses.</html>';
test('Flix separates foreign ads and counts multi-city translations once by position',async()=>{
 const checked=[],client={get:async url=>{
   assert.equal(checked.at(-1),url);
   return {body:detail(url,url.endsWith('12')?'Munich':'Berlin')};
 }};
 const out=await fetchCollection(flix,client,{body},async(s,u)=>checked.push(u),{},'2026-12-25T10:00:00Z');
 assert.equal(checked.length,2);assert.equal(out.raw_count,3);
 const rows=out.jobs.map(j=>normalizeJob(j,flix)).filter(n=>n.classification.decision==='publish');
 assert.equal(rows.length,2);const jobs=dedupeJobs(rows);
 assert.equal(jobs.length,1);assert.deepEqual(jobs[0].locations.map(l=>l.city),['Berlin','München']);
 assert.ok(!jobs[0].tags.includes('Google Ads'));
 const again=await fetchCollection(flix,client,{body},async()=>assert.fail(),{...out,complete_snapshot:true},'2026-12-25T11:00:00Z');
 assert.deepEqual(again.reused_ids,['12','13']);
});
test('Flix rejects missing cards, foreign sources and swapped details',async()=>{
 assert.throws(()=>parseFlixList(body.replace('>3<','>4<'),flix));
 await assert.rejects(fetchCollection({...flix,company_id:'other'},{},{body}));
 await assert.rejects(fetchCollection(flix,{get:async u=>({body:detail(u,'Berlin')})},{body},async()=>{}));
});

test('CHECK24 ties German alternate and application reference to the same vacancy',()=>{
 const s=source('check24-marketing'),path='/de/jobs/marketing-kommunikation/ref123a-social-media';
 const list='<span id="mobile-job-count">1</span> Jobs anzeigen<a href="'+path+'?categories=marketing-kommunikation" class="no-effect ch24-search-single-result"><h3>Praktikum Social Media</h3>Möbel Berlin</a></html>';
 const [r]=parseCheckList(list,s);
 const h='<link rel="alternate" hreflang="de" href="'+path.replace('ref123a','REF123A')+'"><h1>'+r.title+'</h1>CHECK24 Möbel GmbH in Berlin Was Du mitbringst: Erste Erfahrungen mit Videos. Zu Deinen Aufgaben zählen Social Media Kampagnen und Marketing. Was wir Dir bieten: Yoga. <a href="https://jobs.check24.de'+path+'/apply/?jobid=REF123A">Bewerben</a></html>';
 assert.equal(parseCheckDetail(h,r).employment_type,'Praktikum');
 assert.throws(()=>parseCheckDetail(h.replace('jobid=REF123A','jobid=REF432B'),r));
 assert.throws(()=>parseCheckList(list.replace('>1<','>2<'),s));
});

const about=source('aboutyou-marketing');
const team=slug=>'1 Stellen gefunden<a href="/de/career/jobs/'+slug+'"><span class="text-intro block shrink-1">Marketing Manager</span><span class="text-copy block shrink-0 lg:ml-auto">Hamburg</span></a></html>';
test('ABOUT YOU requires a matching corporate detail, workplace and application, ignores render date',()=>{
 const [r]=parseAboutList(team('marketing'),about);
 const ad={'@type':'JobPosting','@id':r.url+'#/schema/job-posting/1',title:r.title,hiringOrganization:{name:'ABOUT YOU'},jobLocation:{address:{addressCountry:'DE',addressLocality:'Hamburg, Germany'}},description:'Kampagnen und Marketingstrategien planen und ausführen.',datePosted:'2020-05-01'};
 const detail='<link rel="canonical" href="'+r.url+'"><h1>'+r.title+'</h1><a href="https://jobs.smartrecruiters.com/oneclick-ui/company/ABOUTYOUGmbH/publication/00000000-0000-0000-0000-000000000000?x=1">Bewerben</a><script type="application/ld+json">'+JSON.stringify({'@graph':[ad]})+'</script></html>';
 assert.equal(parseAboutDetail(detail,r).date_posted,null);
 assert.throws(()=>parseAboutDetail(detail.replace('Hamburg, Germany','Paris, France'),r));
 assert.throws(()=>parseAboutDetail(detail.replace('ABOUTYOUGmbH','other'),r));
});
test('Unconfirmed 404s retain the snapshot except the reviewed broken corporate link',async()=>{
 const run=slug=>fetchCollection(about,{get:async()=>{throw Error('HTTP 404');}},{body:team(slug)},async()=>{});
 await assert.rejects(run('other'),/404/);
 assert.equal((await run('intern-retail-media-all-genders-hamburg-germany')).jobs[0].closed,true);
});
