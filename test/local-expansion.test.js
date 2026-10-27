import test from'node:test';import assert from'node:assert/strict';
import{HttpClient}from'../src/ingest/http.js';import{parseBitePage,fetchBite}from'../src/ingest/adapters/bite.js';
import{parseRegionalList,parseRegionalDetail}from'../src/ingest/adapters/regional-native.js';
import{parseAshby}from'../src/ingest/adapters/ashby.js';import{normalizeJob,activeJobs}from'../src/lib/normalize.js';
import{classify,extractSkills,seniority}from'../src/lib/taxonomy.js';import{inLocalRegion,matches,localRegion}from'../src/lib/search.js';
const source={id:'source',company_id:'company',board_url:'https://example.com/jobs/',endpoint:'https://example.com/jobs/'};
test('bounded POST reads retain method/body on retry and reject redirects, oversized input and unapproved hosts',async()=>{
 const calls=[];const c=new HttpClient({spacing:0,sleep:async()=>{},resolve:async()=>[{address:'8.8.8.8',family:4}],transport:async(u,d,h,t,options)=>{calls.push(options);return{status:calls.length===1?503:200,headers:{},body:'{}'};}});
 await c.post('https://example.com/search',{query:'marketing'},{hosts:['example.com']});assert.equal(calls.length,2);assert.ok(calls.every(x=>x.method==='POST'&&x.body==='{"query":"marketing"}'));assert.equal(c.metrics().requests,2);
 await assert.rejects(()=>c.post('https://other.example/search',{}, {hosts:['example.com']}),/Host/);
 await assert.rejects(()=>c.post('https://example.com/search',{text:'x'.repeat(65536)},{hosts:['example.com']}),/Anfrage/);
 const redirect=new HttpClient({resolve:async()=>[{address:'8.8.8.8',family:4}],transport:async()=>({status:303,headers:{location:'https://other.example/'},body:''})});
 await assert.rejects(()=>redirect.post('https://example.com/search',{}, {hosts:['example.com']}),/Weiterleitung/);assert.equal(redirect.requests,1);
});
const biteJob=(n,title='Verkäufer (m/w/d)')=>({id:'id'+n,rootHash:'id'+n,title,url:'https://karriere.mueller.de/jobposting/id'+n+'0',applyUrl:'https://karriere.mueller.de/de/jobposting/id'+n+'0/apply',address:{city:'Ulm-Jungingen',country:'de'},custom:{zeitmodell:['teilzeit'],siewollenmehr:'Google Ads Kampagnen steuern.',siekoennenmehr:'SEA Erfahrung.'},activatedOn:'2026-10-27'});
test('BITE traverses complete observed pages and never stores the runtime public widget key',async()=>{
 const s={company_id:'mueller',endpoint:'https://cs-assets.b-ite.com/mueller/jobs-api/main-listing-2.min.js',board_url:'https://www.mueller.de/unternehmen/karriere/stellenangebote/',allowed_hosts:['jobs.b-ite.com']},bodies=[],robots=[];
 const client={post:async(url,body)=>{bodies.push(body);const offset=body.page.offset;return{body:JSON.stringify({page:{offset,total:501},jobPostings:offset?[biteJob(500,'SEA Manager')]:Array.from({length:500},(_,i)=>biteJob(i))})};}};
 const r=await fetchBite(s,client,{body:'createClient({key:"public-widget-marker"})'},async(s,u)=>robots.push(u));
 assert.equal(r.jobs.length,501);assert.deepEqual(bodies.map(x=>x.page.offset),[0,500]);assert.equal(robots.length,1);assert.ok(!JSON.stringify(r).includes('public-widget-marker'));
 const job=r.jobs.at(-1);assert.equal(job.date_posted,null);assert.ok(job.description.includes('Google Ads'));assert.equal(r.jobs[0].description,'');
 await assert.rejects(()=>fetchBite(s,{post:async()=>({body:JSON.stringify({page:{offset:0,total:501},jobPostings:[]})})},{body:'createClient({key:"public-widget-marker"})'},async()=>{}),/abgeschnitten/);
});
test('BITE rejects missing pagination, changed employer URLs and incomplete marketing tasks',()=>{
 const j=biteJob(1,'SEA Manager');assert.equal(parseBitePage({page:{offset:0,total:1},jobPostings:[j]},0)[0].employment_type,'Teilzeit');
 for(const value of [{jobPostings:[j]},{page:{offset:1,total:1},jobPostings:[j]},{page:{offset:0,total:1},jobPostings:[{...j,url:'https://other.example/jobposting/id10'}]},{page:{offset:0,total:1},jobPostings:[{...j,custom:{}}]}])assert.throws(()=>parseBitePage(value,0));
});
test('INTERSEM ignores malformed schema headings and reads visible role, canonical identity, tasks and Bad Waldsee',()=>{
 const s={...source,detail_template:'intersem-native'},raw={id:'werkstudent',title:'Werkstudent Online-Marketing',url:'https://example.com/jobs/werkstudent/'},html='<link rel="canonical" href="'+raw.url+'"><script type="application/ld+json">invalid literal <h1>Wrong hidden job</h1></script><h2>Werkstudent</h2><h1>Werkstudent*in Online-Marketing (m/w/d) ggf. Praktikum</h1><p>Bad Waldsee</p><h3>Deine Aufgaben</h3><p>Suchmaschinenmarketing und Suchmaschinenoptimierung: SEO, Keywordanalyse und Webanalyse. Webseiten optimieren und auswerten.</p><h3>Dein Profil</h3><p>Marketingstudium.</p><h3>Unser Angebot</h3><p>Benefits TikTok Ads.</p>';
 const j=parseRegionalDetail(html,raw,s);assert.match(j.title,/Werkstudent/);assert.equal(j.locations[0].city,'Bad Waldsee');assert.ok(!j.description.includes('TikTok'));assert.equal(normalizeJob(j,s).classification.decision,'publish');
 assert.throws(()=>parseRegionalDetail(html.replace('Bad Waldsee','Other'),raw,s));assert.throws(()=>parseRegionalDetail(html.replace(raw.url,'https://example.com/jobs/other/'),raw,s));
});
test('SFX uses current visible part-time and detail title, not an old schema creation date or generic identifier',()=>{
 const s={...source,detail_template:'sfx-native'},raw={id:'SEA-Manager',title:'Senior SEA Manager',url:'https://example.com/jobs/SEA-Manager'},schema={'@type':'JobPosting',title:'Online / SEA / Performance Marketing Manager',identifier:'generic-company',datePosted:'2020-01-01',employmentType:['FULL_TIME','PART_TIME','INTERN'],description:'Weingarten 16-32 Wochenstunden. Deine Aufgaben: Google Ads und GA4 Kampagnen steuern, Budget planen und Tracking auswerten. Deine Qualifikationen: SEA Erfahrung. Wir bieten: Benefits.'};
 const html='<script type=application/ld+json>'+JSON.stringify(schema)+'</script>',j=parseRegionalDetail(html,raw,s);assert.equal(j.title,schema.title);assert.equal(j.id,'SEA-Manager');assert.equal(j.employment_type,'Teilzeit');assert.equal(j.date_posted,null);assert.equal(j.locations[0].city,'Weingarten');
 assert.throws(()=>parseRegionalDetail(html.replace('16-32 Wochenstunden','unknown schedule'),raw,s));
});
test('Ehningen is a role-specific workplace; Ulm SEO landing-page metadata cannot replace it',()=>{
 const s={...source,detail_template:'itlogware-native'},j={id:'student',title:'Werkstudent im Marketing',url:'https://example.com/student'};
 const html='<title>Agentur Ulm</title><h1>'+j.title+'</h1><p>Unser Team mit Standort in Ehningen.</p><h2>Deine Aufgaben</h2><p>Google Ads Kampagnen umsetzen und Landingpages pflegen. Marketingaktionen auswerten und gezielt optimieren.</p><h2>Dein Profil</h2><p>Marketingstudium.</p><h2>Das bieten wir Dir</h2>';
 assert.equal(parseRegionalDetail(html,j,s).locations[0].city,'Ehningen');assert.throws(()=>parseRegionalDetail(html.replace('Standort in Ehningen','Standort unbekannt'),j,s));
});
test('Mihalca keeps role-specific mission, stable CMS ID and manual review of mixed automation work',()=>{
 const s={...source,detail_template:'mihalca-native'},html='Unsere Stellenanzeigen<div data-id="abc123"><h2>Content Creator &amp; Marketing Manager (m/w/d).</h2><p>Wir suchen zum nächstmöglichen Zeitpunkt für unser Büro in Ulm. Du baust unser Social-Media-Marketing auf.</p><h3>Deine Aufgaben</h3><p>Kanäle aufbauen und Inhalte für Zielgruppen entwickeln.</p><h3>Was wir suchen</h3><p>Erfahrung.</p><h3>Was wir bieten</h3><p>Google Ads Vorteile.</p></div>Mihalca Homes GmbH';
 const j=parseRegionalList(html,s)[0];assert.equal(j.id,'heading-abc123');assert.ok(!j.description.includes('Google Ads'));assert.equal(normalizeJob(j,s).classification.decision,'publish');
 const held=normalizeJob(j,{...s,withheld_job_ids:[j.id],withheld_job_reasons:{[j.id]:'Mixed role requires review'}});assert.equal(held.classification.decision,'review');assert.ok(held.classification.reasons.includes('Mixed role requires review'));
});
test('Flip bilingual headings preserve real marketing duties, office attendance and one opening',()=>{
 const ids=['a','b'],s={...source,role_sections:Object.fromEntries(ids.map(id=>[id,{tasks:'TASKS',profile:'PROFILE',end:'BENEFITS',language:'de',remote_type:'Hybrid'}])),position_aliases:{a:'same',b:'same'}};
 const payload={jobs:ids.map((id,i)=>({id,title:i?'Director / VP of Marketing (m/w/d)':'Director / VP of Marketing (m/f/d)',jobUrl:'https://example.com/'+id,location:'Stuttgart',address:{postalAddress:{addressLocality:'Stuttgart',addressCountry:'DE'}},isRemote:true,descriptionPlain:'Company boilerplate TikTok Ads. TASKS Marketing Pipeline und Paid Media Kampagnen steuern. PROFILE CRO und Tracking Erfahrung. BENEFITS Google Ads.'}))};
 const raw=parseAshby(payload,s),rows=raw.map(j=>normalizeJob(j,s));assert.equal(activeJobs(rows).length,1);assert.ok(rows.every(j=>j.remote_type==='Hybrid'));assert.ok(rows.every(j=>!j.tags.includes('Google Ads')&&!j.tags.includes('TikTok Ads')));
 assert.throws(()=>parseAshby({jobs:[{...payload.jobs[0],descriptionPlain:'Changed template'}]},s));
});
test('local preset includes precise Biberach area and Ehningen; an ambiguous Biberach label stays unassigned',()=>{
 for(const city of['Biberach an der Riß','Bad Waldsee','Laupheim','Ehningen'])assert.ok(inLocalRegion({locations:[{city,country:'DE'}]}));
 assert.ok(!inLocalRegion({locations:[{city:'Biberach',country:'DE'}]}));assert.ok(!inLocalRegion({locations:[{city:'Ummendorf',country:'DE',region:'Sachsen-Anhalt'}]}));
 const j={title:'SEO Manager',company:'Employer',tags:['SEO'],category:'seo-organic',locations:[{city:'Bad Waldsee',country:'DE'}]};assert.ok(matches(j,new URLSearchParams({region:localRegion,skill:'SEO'})));
});
test('SEO duties establish general online marketing scope; boilerplate and go-to-market acronyms do not invent evidence',()=>{
 assert.equal(classify('Werkstudent Online-Marketing','Deine Aufgaben: Suchmaschinenmarketing, SEO und Webanalyse. Dein Profil: Studium.').decision,'publish');
 assert.equal(classify('Werkstudent Online-Marketing','About us: We offer SEO. Benefits: Ads.').decision,'review');
 assert.ok(!extractSkills('Marketing Director','Your tasks: Partner with international GTM lead on strategy.').some(x=>x.tag==='GTM'));
 assert.ok(extractSkills('SEA Manager','Your tasks: GA4 und GTM einrichten und Google Tag Manager nutzen.').some(x=>x.tag==='GTM'));
 assert.equal(seniority('Online Marketing Manager Junior / Senior'),null);
});
