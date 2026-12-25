import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRehmPage,parseRehmDetail,fetchRehm,rehmBoard,rehmConfig} from '../src/ingest/adapters/rehm.js';
import {fetchUlm,parseUlmList,parseUlmDetail,ulmBoards} from '../src/ingest/adapters/ulm-employers.js';
import {listRexx,parseRexxDetail,rexxBoards} from '../src/ingest/adapters/rexx-collections.js';
import {parseAxiansFeed} from '../src/ingest/adapters/southern-expansion.js';
import {normalizeJob} from '../src/lib/normalize.js';

function source(detail_template){
 const [company_id,endpoint]=(ulmBoards[detail_template]||rexxBoards[detail_template]);
 return {id:company_id,company_id,endpoint,detail_template,allowed_hosts:[new URL(endpoint).hostname,'media.rayher.com','hr-portal-02.pi-asp.de']};
}
const ld=j=>'<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',...j})+'</script>';
const posting=(name,title,city='Ulm')=>({title,hiringOrganization:{name},jobLocation:{address:{addressLocality:city,addressCountry:'DE',postalCode:'89081'}}});
const duties='Modelliere und optimiere Performance Marketing Kampagnen mit Google Ads.';
const profile='Erfahrung in der Zusammenarbeit mit Agenturen und Kunden.';

const root='a'.repeat(40);
const rehm={id:root,rootHash:root,title:'Growth Marketing Manager',custom:{unternehmen:'rts',reiter:['stellenangebote']},
 employer:{name:'Rehm Thermal Systems GmbH'},address:{city:'Blaubeuren',country:'de'},
 url:'https://karriere.rehm-group.com/jobposting/'+root+'0',applyUrl:'https://karriere.rehm-group.com/de/jobposting/'+root+'0/apply'};
const page={jobPostings:[rehm],page:{offset:0,total:1}};
const rehmDetail='<link href="'+rehm.url.slice(0,-1)+'" rel="canonical"><h1>'+rehm.title+'</h1><a href="'+rehm.applyUrl+'">Bewerben</a>'+
 ld({title:rehm.title,identifier:{value:root},hiringOrganization:{name:rehm.employer.name},jobLocation:{address:{addressLocality:'Blaubeuren',addressCountry:'de'}}})+
 '<div bite-job-posting-identifier="tasks">'+duties+'</div><div bite-job-posting-identifier="profile">'+profile+'</div><div>Meta Ads</div></html>';
test('Rehm follows only the verified company and Stellenangebote widget, without persisting the widget value',async()=>{
 const s={company_id:'rehm',endpoint:rehmConfig,board_url:rehmBoard};
 const first={body:'o="stellenangebote",r="rts",l=0;createClient({key:"transient-fixture"});createSearchConfig({channel:l,locale:"de",sort:{by:"title",order:"asc"},filter:{"custom.reiter":{in:[o]},"custom.unternehmen":{in:[r]}}})'};
 const seen=[],client={post:async(u,body)=>{
  assert.equal(u,seen.at(-1));assert.equal(body.origin,rehmBoard);assert.equal(body.key,'transient-fixture');
  assert.deepEqual(body.filter,{'custom.reiter':{in:['stellenangebote']},'custom.unternehmen':{in:['rts']}});
  return {body:JSON.stringify(page)};
 },get:async u=>{assert.equal(u,seen.at(-1));return {body:rehmDetail};}};
 const result=await fetchRehm(s,client,first,async(_,u)=>seen.push(u));
 assert.equal(result.jobs[0].locations[0].city,'Blaubeuren');
 assert.ok(!JSON.stringify(result).includes('transient-fixture'));
 assert.ok(!result.jobs[0].description.includes('Meta Ads'));
 await assert.rejects(fetchRehm(s,client,{body:first.body.replace('rts','other')},async()=>{}));
});
test('Rehm fails closed on mixed tenants, invalid paging, location mismatch and wrong application',()=>{
 assert.throws(()=>parseRehmPage(page,1));
 assert.throws(()=>parseRehmPage({...page,jobPostings:[]},0));
 assert.throws(()=>parseRehmPage({...page,jobPostings:[{...rehm,custom:{unternehmen:'rbs'}}]},0));
 const [r]=parseRehmPage(page,0);
 assert.throws(()=>parseRehmDetail(rehmDetail.replace('Blaubeuren','Ulm'),r));
 assert.throws(()=>parseRehmDetail(rehmDetail.replace('/apply','/wrong'),r));
});

const eura=source('eura-rexx');
const rexxLink=id=>eura.endpoint+'Marketing-de-j'+id+'.html';
const rexxCard=id=>'<article class="joboffer_container"><a href="'+rexxLink(id)+'">Marketing Manager</a><span class="job_standort">Sprendlingen</span></article>';
const rexxHtml='<script>var WEB_PATH = \'/stellenangebote/\'</script><script src="/vacancies/js/jobs_load_more.js"></script>'+
 '<form name="list_filter"><input value="job_filter_advanced"><input name="filter[volltext]" value=""></form>'+
 '<section id="joboffer_table_container" data-count="11" data-all-count="11" data-current-language="de">'+
 Array.from({length:10},(_,i)=>rexxCard(i+1)).join('')+'<div count-job-per-page="10" data-next-page="2"></div></section></html>';
test('Rexx verifies the read-only load-more contract and every cumulative page prefix',async()=>{
 const items=Array.from({length:11},(_,i)=>({stellen_id:i+1,sprache:'de',stellenbezeichnung:'Marketing Manager',job_plh:rexxCard(i+1)}));
 const checked=[];
 const call=rows=>listRexx(rexxHtml,eura,{get:async(url,options)=>{
   assert.equal(checked.at(-1),url);assert.equal(options.method,'POST');
   const p=new URLSearchParams(options.body);assert.equal(p.get('f'),'load_vacancy_xhr');assert.equal(p.get('p0'),'2');
   return {body:JSON.stringify({countitems:11,next_page:3,items:rows})};
 }},async(_,url)=>checked.push(url));
 const rows=await call(items);assert.equal(rows.length,11);
 await assert.rejects(call(items.slice(1)));await assert.rejects(call(items.toReversed()));
 await assert.rejects(call([...items.slice(0,-1),items[0]]));
 await assert.rejects(listRexx(rexxHtml.replace('data-count="11"','data-count="5"'),eura));
});
test('Rexx checks live role, employer and application including expiry',()=>{
 const r={url:rexxLink(4),id:'4',place:'Sprendlingen',title:'Marketing Manager'};
 const h='<link rel="canonical" href="'+r.url+'"><h1>'+r.title+'</h1><a href="'+r.url.replace('-j4','-f4')+'">Bewerben</a>'+
 ld({...posting('Eura Mobil GmbH',r.title,r.place),responsibilities:duties,qualifications:profile,validThrough:'2020-01-01'})+'</html>';
 assert.equal(normalizeJob(parseRexxDetail(h,r,eura),eura).status,'closed');
 assert.throws(()=>parseRexxDetail(h.replace('-f4','-f3'),r,eura));
 assert.throws(()=>parseRexxDetail(h.replace('Eura Mobil','Somebody'),r,eura));
 assert.throws(()=>parseRexxDetail(h,{...r,place:'Ulm'},eura));
});

test('Discovery-only lists create review candidates, never live jobs',async()=>{
 const examples=[
  ['rayher-list','<h2><strong>Stellenangebote</strong></h2>Unsere aktuellen Stellenangebote <a href="https://media.rayher.com/content/jobs/crm.pdf">CRM Manager</a><h2><strong>Ausbildung</strong></h2>'],
  ['sportsohn-list','<h1 class="page-header">Karriere</h1><h2>CRM Manager</h2><h1>Ausbildung</h1><h2>So erreichst Du uns:</h2>'],
  ['itsure-list','Offene Stellen<h3 class="post-ref-0"><a href=" https://www.it-sure.de/crm/" class="full-slide-link">CRM Manager</a></h3>FAQs zur Karriere'],
  ['radio7-list','<h2>Offene Stellen</h2><article class="job"><h3>CRM Manager</h3><div class="contentItem-link text"><a href="/job">mehr lesen</a></div></article>Hinweis zu unseren Praktikaangeboten'],
  ['seifert-list','<a href="https://hr-portal-02.pi-asp.de/bewerber-web?company=*-FIRMA-ID&tenant=LOGA1502&lang=D#position,id=00000000-0000-0000-0000-000000000000,jobportalid=7d51b858-e466-400d-8696-5e01d3b26140"><h2 class="headline-grey-size-2 stellenangebot-headline"><span class="stelle uppercase">CRM Manager</span></h2></a>']
 ];
 for(const [type,body] of examples){
   const s=source(type),html=body+'</html>';
   const result=await fetchUlm(s,{}, {body:html},async()=>assert.fail());
   assert.equal(result.raw_count,1);
   assert.equal(normalizeJob(result.jobs[0],s).classification.decision,'review');
   assert.throws(()=>parseUlmList(html+'<a rel="next">',s));
   assert.throws(()=>parseUlmList('<html></html>',s));
 }
});

test('Local employers require a structured matching detail and visible tasks',()=>{
 const title='Performance Marketing Manager',id='00000000-0000-0000-0000-000000000000';
 const examples=[
  ['walther-cards','Aktuelle Stellenangebote<h2 class="h5 mb-1">'+title+'</h2><span><i class="fa-map-marker-alt"></i>89081 Ulm</span>Carl Walther GmbH<a href="/unternehmen/karriere/detail/'+id+'">Job</a>','Carl Walther GmbH','Deine Aufgaben: '+duties+' Überzeugend - Dein Profil: '+profile+' Spannend - Unser Angebot'],
  ['bader-cards','Stellenangebote nach Standorten<h3 class="listEntryTitle"><a href="/karriere/stellenangebote/BAK-4.php">'+title+'</a></h3>Dein Einstieg bei der Bader Gruppe','Bader Gruppe','Ihre Aufgaben '+duties+' Ihr Profil '+profile+' Wir bieten'],
  ['ingenics-list','<div id="job-list" data-type="jobs-list"><div data-type="job"><a href="/de/jobboerse/job/1/ads"><h3 class="name">'+title+'</h3><div class="locations">Ulm</div></a></div></div>','Ingenics AG','Hier können wir auf Dich zählen '+duties+' Das bringst Du mit '+profile+' Unsere Benefits']
 ];
 for(const [type,html,name,sections] of examples){
   const s=source(type);
   const [r]=parseUlmList(html+'</html>',s);
   const h='<link rel="canonical" href="'+r.url+'"><h1>'+title+'</h1>'+sections+' Meta Ads Jetzt bewerben'+ld(posting(name,title))+'</html>';
   const n=normalizeJob(parseUlmDetail(h,r,s),s);
   assert.equal(n.locations[0].city,'Ulm');assert.equal(n.classification.decision,'publish');
   assert.ok(n.tags.includes('Google Ads'));assert.ok(!n.tags.includes('Meta Ads'));
   assert.throws(()=>parseUlmDetail(h.replace('Jetzt bewerben',''),r,s));
   assert.throws(()=>parseUlmDetail(h.replace(name,'Other'),r,s));
   assert.throws(()=>parseUlmList(html+html+'</html>',s));
 }
});

test('Axians verifies its own DataFeed and excludes SAP migration and benefit text',()=>{
 const board_url='https://jobs.axians.de/',s={board_url,allowed_hosts:['jobs.axians.de']};
 const url=board_url+'jobs/1/Manager/';
 const item={'@type':'JobPosting','@id':url+'#jobposting',identifier:{value:1},directApply:true,url,
  ...posting('Axians Deutschland','Performance Marketing Manager'),
  description:'DAS ERWARTET DICH '+duties+' DAS BRINGST DU MIT '+profile+' DARAUF DARFST DU DICH FREUEN Meta Ads'};
 const feed={'@type':'DataFeed',meta:{source:board_url,schema:'https://schema.org/JobPosting'},numberOfItems:1,dataFeedElement:[{'@type':'DataFeedItem',item}]};
 assert.ok(!parseAxiansFeed(feed,s)[0].description.includes('Meta Ads'));
 assert.throws(()=>parseAxiansFeed({...feed,numberOfItems:2},s));
 item.title='SAP Basis und Technologie Berater mit Fokus auf S/4 Conversions';
 assert.equal(parseAxiansFeed(feed,s)[0].description,'');
});
