import test from 'node:test';import assert from 'node:assert/strict';
import{parseEmilFeed,parseStihlPage,parseHamaList,parseWalzList,checkWalzAtom,parseWalzDetail,parseSchwoererList,parseSchwoererDetail,fetchTrade}from'../src/ingest/adapters/trade-industry.js';
import{normalizeJob,activeJobs}from'../src/lib/normalize.js';import{classify}from'../src/lib/taxonomy.js';
const s={id:'trade',company_id:'trade',ats:'trade-industry',board_url:'https://employer.example/jobs/',endpoint:'https://employer.example/jobs/?limit=30',allowed_hosts:['employer.example']};
const ld=j=>'<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',...j})+'</script>';
test('Emil first-party feed requires declared complete count, unique IDs and matching real URLs',()=>{
 const item={identifier:{value:'42'},'@type':'JobPosting',title:'Assistenz Marketing',url:'https://employer.example/jobs/42/marketing',jobLocation:{address:{addressLocality:'Neu-Ulm',addressCountry:'DE'}},description:'Ihre Aufgaben: Social-Media-Kampagnen und Newsletter planen. Ihr Profil: Mehrjährige Excel Erfahrung und Organisationstalent. Ihre Perspektive bei uns: Google Ads Benefits.',employmentType:'PART_TIME'},f={'@type':'DataFeed',numberOfItems:1,dataFeedElement:[{'@type':'DataFeedItem',item}]};
 const j=normalizeJob(parseEmilFeed(f,s)[0],s);assert.equal(j.locations[0].city,'Neu-Ulm');assert.equal(j.employment_type,'Teilzeit');assert.equal(j.date_posted,null);assert.ok(!j.tags.includes('Google Ads'));
 assert.throws(()=>parseEmilFeed({...f,numberOfItems:2},s),/unvollständig/);assert.throws(()=>parseEmilFeed({...f,numberOfItems:2,dataFeedElement:[...f.dataFeedElement,...f.dataFeedElement]},s),/doppelte/);assert.throws(()=>parseEmilFeed({...f,dataFeedElement:[{'@type':'DataFeedItem',item:{...item,url:'https://employer.example/jobs/43/marketing'}}]},s),/URL\/Job-ID/);
});
const stihlRow=id=>({jobId:id,jobTitle:'Sales Manager',jobApplyUrl:'https://employer.example/apply?jobId='+id+'&company=TEST',jobLocation:'Waiblingen',jobLevel:'Berufserfahren',jobWorkingTimes:'Vollzeit'});
test('Emil Frey accepts a distinct landing ID only from its verified structured feed',()=>{
 const origin='https://jobs.emilfrey.de/', url=origin+'jobs/83/Kampagnen/';
 const source={...s,board_url:origin,allowed_hosts:['jobs.emilfrey.de']};
 const item={'@type':'JobPosting','@id':url+'#jobposting',title:'Marketing Manager',directApply:true,
  identifier:{name:'Beispiel',value:'42'},hiringOrganization:{name:'Beispiel'},
  jobLocation:{address:{addressLocality:'Stuttgart',addressCountry:'DE'}},
  description:'Ihre Aufgaben: Kampagnen und Newsletter planen und gestalten. Ihr Profil: Mehrjährige einschlägige Erfahrung und Organisationstalent. Ihre Perspektive bei uns: Urlaub.'};
 const feed=(...items)=>({'@type':'DataFeed',meta:{source:origin,schema:'https://schema.org/JobPosting'},numberOfItems:items.length,
  dataFeedElement:items.map(item=>({'@type':'DataFeedItem',item}))});
 const [row]=parseEmilFeed(feed(item),source);
 assert.equal(row.url,url);
 assert.equal(row.id,'42');
 for(const change of [{'@id':url},{'@id':url.replace('emilfrey.de','example.org')+'#jobposting'},
  {'@id':url+'#other'},{hiringOrganization:{name:'Andere'}},{directApply:false},{url:origin+'jobs/42/Test/'}]){
  assert.throws(()=>parseEmilFeed(feed({...item,...change}),source),/Zielseite/);
 }
 assert.throws(()=>parseEmilFeed({...feed(item),meta:{}},source),/ungeprüft/);
 assert.throws(()=>parseEmilFeed(feed(item,{...item,identifier:{name:'Beispiel',value:'43'}}),source),/doppelte/);
});
test('STIHL traverses all pages and rejects missing, duplicate or changing pagination',async()=>{
 const source={...s,detail_template:'stihl-public'},first={body:JSON.stringify({total:31,count:30,results:Array.from({length:30},(_,i)=>stihlRow(String(i)))})},page=(total,id,count=1)=>({body:JSON.stringify({total,count,results:[stihlRow(id)]})}),calls=[];
 const r=await fetchTrade(source,{get:async u=>{calls.push(u);return page(31,'30');}},first,async()=>{},{});assert.equal(r.raw_count,31);assert.equal(new URL(calls[0]).searchParams.get('offset'),'30');assert.ok(r.jobs[0].url.includes('company=TEST'));
 for(const response of[page(32,'30'),page(31,'1'),page(31,'30',2)])await assert.rejects(()=>fetchTrade(source,{get:async()=>response},first,async()=>{},{}));
 assert.throws(()=>parseStihlPage({total:1,count:1,results:[{...stihlRow('42'),jobApplyUrl:null}]},source),/Stellenreferenz fehlt/);
});
test('STIHL administrative creationDate is not freshness; IT knowledge-management CRM is withheld',()=>{
 const row={...stihlRow('58330'),jobTitle:'Werkstudent Wissensmanagement CRM',creationDate:'2026-10-27',jobDescription:'Das ist die Aufgabe: Confluence und ServiceNow Wissensdatenbanken pflegen. Das wünschen wir uns: IT-Support. Weitere Details zur Stelle: Google Ads Benefit.'},raw=parseStihlPage({total:1,count:1,results:[row]},s).jobs[0],j=normalizeJob(raw,{...s,withheld_job_ids:['58330'],withheld_job_reasons:{58330:'IT-Support, kein CRM-Marketing'}});
 assert.equal(j.date_posted,null);assert.equal(j.classification.decision,'review');assert.equal(activeJobs([j]).length,0);assert.ok(!j.tags.includes('Google Ads'));
});
test('Hama BY is explicit Bayern state evidence; benefits do not create skills and training is excluded',async()=>{
 const role={id:'42',initialized:true,description:'Teamleitung Social Media',canonicalLink:'https://employer.example/jobs/42',link:'https://employer.example/apply/42',officeCountry:{id:'BY',value:'Bayern'},offices:[{value:'Monheim'}],employmentLevels:[{employmentLevel:'Vollzeit'}],demandDate:'2026-10-27',profileType:{yourTasks:[{task:'Social-Media-Kampagnen steuern.'}],yourProfile:[{profileItem:'Führungserfahrung.'}],ourOffering:[{offeringItem:'Google Ads Benefits, hybrides Arbeitsmodell.'}]}},data={jobListViewModel:{initialized:true,jobViewModels:[role,{...role,id:'43',description:'Duales Studium BWL Marketingmanagement'}]}};
 const j=normalizeJob(parseHamaList(data,s)[0],s);assert.equal(j.locations[0].country,'DE');assert.equal(j.locations[0].region,'Bayern');assert.equal(j.date_posted,null);assert.equal(j.remote_type,'Hybrid');assert.ok(!j.tags.includes('Google Ads'));
 const r=await fetchTrade({...s,detail_template:'hama-public'},{},{body:JSON.stringify(data)},async()=>{},{});assert.equal(r.raw_count,2);assert.equal(r.jobs.length,1);assert.throws(()=>parseHamaList({jobListViewModel:{...data.jobListViewModel,hasMore:true}},s));
});
const walzHtml='<html><div id="joboffer_table_container" data-count="1" data-all-count="1"></div><a href="/rss_generator-rss0.php?unit=employer&amp;lang=de">Atom</a><article class="joboffer_container"><a href="/Performance-Marketing-de-j42.html">Performance Marketing Manager</a></article></html>',atom='<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Performance Marketing Manager</title><link href="https://employer.example/Performance-Marketing-de-j42.html"/><updated>2026-10-27</updated><summary>Copyrighted original summary</summary></entry></feed>';
test('Walz advertised Atom must exactly corroborate complete HTML identities; no feed summary reuse',()=>{
 const r=parseWalzList(walzHtml,s);checkWalzAtom(atom,r.jobs,s);assert.equal(r.jobs[0].description,'');assert.equal(r.jobs[0].date_posted,null);assert.throws(()=>parseWalzList(walzHtml.replace('data-all-count="1"','data-all-count="2"'),s));assert.throws(()=>checkWalzAtom(atom.replace('de-j42','de-j43'),r.jobs,s));assert.throws(()=>checkWalzAtom(atom.replace('Performance Marketing Manager','Different title'),r.jobs,s));assert.throws(()=>checkWalzAtom(atom.replace('</feed>',''),r.jobs,s));
});
test('Walz keeps actual posting/deadline and underlying position ID; full original copy stays private',()=>{
 const raw=parseWalzList(walzHtml,s).jobs[0],h=ld({title:raw.title,identifier:'33/26',responsibilities:'Google Ads Kampagnen optimieren.',qualifications:'SEA Erfahrung.',jobLocation:{address:{addressLocality:'Bad Waldsee',addressCountry:'DE'}},datePosted:'2026-07-29',validThrough:'2027-04-01',jobBenefits:'40% mobiles Arbeiten',employmentType:'FULL_TIME'})+'<link rel="canonical" href="'+raw.url+'">',j=normalizeJob(parseWalzDetail(h,raw,s),s);
 assert.equal(j.source_position_id,'33/26');assert.equal(j.remote_type,'Hybrid');assert.equal(j.date_posted,'2026-07-29T00:00:00.000Z');assert.equal(j.valid_through,'2027-04-01T00:00:00.000Z');assert.ok(!j.description_or_summary.includes('Google Ads Kampagnen optimieren'));assert.throws(()=>parseWalzDetail(h.replace('de-j42','de-j43'),raw,s));
});
test('Walz current-list HTTP410 closes the actual ad and never synthesizes a replacement',async()=>{
 const r=await fetchTrade({...s,detail_template:'walz-atom'},{get:async u=>{if(u.includes('rss_generator'))return{body:atom};throw Error('HTTP 410');}},{body:walzHtml},async()=>{},{});assert.equal(r.jobs.length,1);assert.equal(r.jobs[0].id,'42');assert.equal(r.jobs[0].closed,true);
});
const card=(href,title)=>'<h3 class="elementor-heading-title elementor-size-default"><a href="'+href+'">'+title+'</a></h3><div class="elementor-icon-box-title"><span>Hohenstein-Oberstetten</span></div>';
test('Schwörer includes each actual published path spelling without inventing URL fragments',()=>{
 const h='<html>Stellenangebote'+['/arbeiten-bei-schworerhaus/jobs/one/','/arbeiten-bei-schwoererhaus/jobs/two','/jobs/arbeiten-bei-schworerhaus-jobs/three/'].map(v=>card(v,'Marketing Manager')).join('')+'</html>',r=parseSchwoererList(h,s);assert.equal(r.length,3);assert.ok(r.every(j=>j.locations[0].label==='Hohenstein-Oberstetten'&&!j.url.includes('#')));assert.throws(()=>parseSchwoererList(h+'<a class="page-numbers" href="?p=2">2</a>',s));
});
test('Schwörer exact empty epoch deadline becomes unknown; real expiry remains binding and benefits excluded',()=>{
 const raw=parseSchwoererList('<html>Stellenangebote'+card('/jobs/one/','Online Marketing Manager / Content Creator')+'</html>',s)[0],body='<p>Was Sie schaffen werden: Werbeanzeigen und Social-Media-Inhalte konzipieren und analysieren. Worauf Sie bauen können: Google Ads Benefits. Können ist Ihr Fundament: WordPress Erfahrung und Content-Erfolge. Jetzt bewerben</p>',detail=deadline=>ld({title:raw.title,url:raw.url,datePosted:'2026-10-07',validThrough:deadline})+body;
 const j=normalizeJob(parseSchwoererDetail(detail('1970-01-01'),raw,s),s);assert.equal(j.valid_through,null);assert.equal(j.classification.decision,'publish');assert.equal(j.locations[0].city,'Hohenstein-Oberstetten');assert.ok(!j.tags.includes('Google Ads'));assert.equal(normalizeJob(parseSchwoererDetail(detail('2026-10-08'),raw,s),s,'2026-10-27T00:00:00Z').status,'closed');
});
test('German Werbeanzeigen task evidence qualifies a general online-marketing role; benefits alone do not',()=>{
 assert.equal(classify('Online Marketing Manager','Deine Aufgaben: Werbeanzeigen erstellen und deren Wirkung analysieren. Dein Profil: Erfahrung.').decision,'publish');assert.equal(classify('Online Marketing Manager','Deine Aufgaben: Daten pflegen. Benefits: Werbeanzeigen.').decision,'review');
});
