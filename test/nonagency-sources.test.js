import test from 'node:test';import assert from 'node:assert/strict';
import{parseEmployerList,parseEmployerDetail,fetchEmployer}from'../src/ingest/adapters/employer-native.js';
import{normalizeJob,activeJobs}from'../src/lib/normalize.js';import{classify,shouldFetchMarketingDetail,extractSkills}from'../src/lib/taxonomy.js';
const s={id:'employer',company_id:'employer',ats:'employer-native',board_url:'https://employer.example/jobs',endpoint:'https://employer.example/jobs',allowed_hosts:['employer.example']};
test('Commerce roles need their own demonstrated acquisition/SEO/CRO work, not company marketing prose',()=>{
 assert.equal(classify('E-Commerce Manager','About us: SEO and conversion rate optimization. Deine Aufgaben: Bestellungen und Lagerbestände verwalten.').decision,'reject');
 assert.equal(classify('E-Commerce Manager','Deine Aufgaben: A/B Tests durchführen, um die CR zu verbessern. Dein Profil: Erfahrung.').category,'cro-experimentation');
 assert.equal(classify('E-Commerce Automation & AI Manager','Deine Aufgaben: SEO-Strategien entwickeln und A/B Tests steuern, um die Conversion Rate zu steigern. Dein Profil: Shopify.').category,'seo-organic');
 assert.equal(classify('E-Commerce Software Engineer','Deine Aufgaben: SEO entwickeln.').decision,'reject');
 assert.equal(shouldFetchMarketingDetail('E-Commerce Automation & AI Manager'),true);
 assert.equal(classify('Senior Social Commerce Specialist','Deine Aufgaben: Kampagnen mit Creators entwickeln und deren Wirkung auswerten.').decision,'publish');
 assert.equal(classify('E-Commerce Manager','Deine Aufgaben: Conversion-Optimierung im Online-Shop verantworten.').category,'cro-experimentation');
 assert.ok(extractSkills('E-Commerce Manager','Deine Aufgaben: Shop optimieren. Dein Profil: Conversion-Optimierung und Webanalyse.').some(s=>s.tag==='Conversion-Optimierung'));
});
const hammer={...s,detail_template:'hammer-inline',inline_positions:{ABCDEFG:{title:'Werkstudent Social Media/Marketing (m/w/d)',cities:['Neu-Ulm']},HIJKLMN:{title:'E-Commerce Manager (m/w/d)',cities:['Neu-Ulm','München']}}};
const block=(id,title,place,tasks)=>`<div data-pb-style="${id}"><h3 data-content-type="heading">${title}</h3><p>${place}</p><p>Deine Aufgaben:</p><p>${tasks}</p><p>Das bringst du mit:</p><p>Erfahrung und Studium.</p><p>Das erwartet dich bei uns:</p><p>Google Ads als Benefit. Kontaktadresse: Neu-Ulm.</p></div>`;
test('HAMMER uses distinct verified CMS records on one real URL without fabricated anchors',()=>{
 const h='Unsere offenen Stellen:'+block('ABCDEFG',hammer.inline_positions.ABCDEFG.title,'vor Ort in Neu-Ulm und Home-Office','Social-Media-Kampagnen gestalten und verbessern.')+block('HIJKLMN',hammer.inline_positions.HIJKLMN.title,'Einsatzort:\nNeu-Ulm, München','A/B Tests steuern, um die CR zu verbessern.')+'</html>';
 const rows=parseEmployerList(h,hammer).jobs.map(j=>normalizeJob(j,hammer));assert.equal(activeJobs(rows).length,2);assert.ok(rows.every(j=>j.source_url===s.board_url&&!j.source_url.includes('#')));assert.ok(rows.every(j=>!j.tags.includes('Google Ads')));
 const again=normalizeJob({...parseEmployerList(h,hammer).jobs[0],id:'alias'},hammer);assert.equal(activeJobs([...rows,again]).length,2);
 assert.throws(()=>parseEmployerList(h.replace('vor Ort in Neu-Ulm','vor Ort in Berlin'),hammer),/Einsatzort/);
 const rebuilt=h.replace('ABCDEFG','AA00000').replace('HIJKLMN','BB00000');
 const revised=parseEmployerList(rebuilt,hammer).jobs.map(j=>normalizeJob(j,hammer));
 assert.equal(activeJobs(revised).length,2);
 assert.deepEqual(revised.map(j=>j.source_inline_id),['ABCDEFG','HIJKLMN']);
 assert.throws(()=>parseEmployerList(rebuilt.replace('Neu-Ulm, München','München'),hammer),/Einsatzort/);
 assert.throws(()=>parseEmployerList(rebuilt+h,hammer),/uneindeutige/);
 const forged=normalizeJob({id:'bad',title:'Another marketing manager',url:s.board_url,inline_id:'HIJKLMN',description:'Deine Aufgaben: Kampagnen.',locations:[{city:'Ulm',country:'DE'}]},hammer);assert.equal(forged.source_inline_id,undefined);
});
test('A HAMMER contact address alone is never a workplace',()=>{
 const h='Unsere offenen Stellen:'+block('XXXXXXX','Social Media Manager','Bewerbung an HAMMER Sport AG, Neu-Ulm','Paid Social Kampagnen steuern.')+'</html>',raw=parseEmployerList(h,hammer).jobs[0];assert.deepEqual(raw.locations,[]);assert.equal(normalizeJob(raw,hammer).classification.decision,'reject');
});
test('Seeberger checks exact JSON identity and publishes neither benefits nor administrative creation dates',()=>{
 const source={...s,detail_template:'seeberger-native',location_evidence:[{label:'Ulm',city:'Ulm',country:'DE',verified_at:'2026-10-27',evidence_url:s.board_url}]},raw={id:'42',title:'E-Commerce Automation & AI Manager',url:'https://employer.example/jobs/42'},d={id:42,position:raw.title,jobPublicationURL:raw.url,applicationFormURL:raw.url+'/apply',language:'de',tasks:'SEO-Strategien entwickeln.',profile:'Shopify Erfahrung.',benefits:[{name:'Google Ads'}],jobOpening:{locations:[{name:'Ulm'}],workingTimes:[{name:'Vollzeit'}],createdDate:'2026-10-01'}};
 const j=parseEmployerDetail(JSON.stringify(d),raw,source),n=normalizeJob(j,source);assert.equal(n.classification.decision,'publish');assert.equal(n.date_posted,null);assert.ok(!n.tags.includes('Google Ads'));assert.equal(n.locations[0].city,'Ulm');
 assert.throws(()=>parseEmployerDetail(JSON.stringify({...d,id:43}),raw,source));assert.throws(()=>parseEmployerDetail(JSON.stringify({...d,jobPublicationURL:'https://unrelated.example/job'}),raw,source));
});
test('Diehl published Marketing/DE filter requires the exact complete row count and rejects hidden pagination',()=>{
 const source={...s,detail_template:'diehl-marketing'},row='<a href="/vacancies/student"><h3>Werkstudent Marketing</h3><p class="date">12.08.2026</p></a>',h='Es wurden 1 Jobs gefunden'+row;assert.equal(parseEmployerList(h,source).jobs.length,1);assert.throws(()=>parseEmployerList(h.replace('1 Jobs','2 Jobs'),source),/unvollständig/);assert.throws(()=>parseEmployerList(h+'<a href="?p=2">2</a>',source),/unvollständig/);
});
test('EHG count must cover every current card, regardless of whether marketing is among them',()=>{
 const source={...s,detail_template:'ehg-native'},h='<span id="results-count-value">1</span><a class="job-offer" href="/jobs/marketing~j~42"><span class="job-offer__title">Praktikant Marketing</span><span class="job-offer__location">Leutkirch im Allgäu</span></a>';assert.equal(parseEmployerList(h,source).jobs[0].id,'42');assert.throws(()=>parseEmployerList(h.replace('value">1','value">2'),source),/unvollständig/);
});
const krow=id=>`<tr class="data-row"><td><a href="/job/test/${id}/" class="jobTitle-link">Sales Manager</a></td><td class="colLocation hidden-phone">Winnenden, DE, 71364</td></tr>`;
test('Kärcher validates all linked page ranges, stable total and unique positions',async()=>{
 const source={...s,detail_template:'kaercher-native'},first={body:'Results 1 – 50 of 51'+Array.from({length:50},(_,i)=>krow(i)).join('')},calls=[];
 const r=await fetchEmployer(source,{get:async u=>{calls.push(u);return{body:'Results 51 – 51 of 51'+krow(50)};}},first,async()=>{},{});assert.equal(r.raw_count,51);assert.ok(calls[0].includes('startrow=50'));
 await assert.rejects(()=>fetchEmployer(source,{get:async()=>({body:'Results 51 – 51 of 51'+krow(1)})},first,async()=>{},{}),/doppelte/);
 await assert.rejects(()=>fetchEmployer(source,{get:async()=>({body:'Results 51 – 51 of 52'+krow(50)})},first,async()=>{},{}),/Pagination/);
 assert.throws(()=>parseEmployerList('Results 1 – 50 of 51'+krow(0),source),/abgeschnittene/);
 assert.equal(parseEmployerList('Results 1 – 1 of 1'+krow(0).replace('Winnenden, DE, 71364','Chelmsford, GB'),source).jobs[0].locations[0].country,'GB');
});
test('Kärcher current filled detail closes; WOW benefits do not create skills or remote office locations',()=>{
 const source={...s,detail_template:'kaercher-native'},raw={id:'42',title:'SEO Specialist',url:'https://employer.example/job/42/'};assert.equal(parseEmployerDetail('Diese Stelle ist bereits besetzt.',raw,source).closed,true);
 const h='<h1>SEO Specialist</h1><meta itemprop="streetAddress" content="Winnenden, DE, 71364"><meta itemprop="datePosted" content="2026-10-25"><p>Das werden Deine WOW-Momente: SEO-Strategien entwickeln und Kampagnen prüfen. Es wäre WOW, wenn Du das hier mitbringst: SEO Erfahrung. Unser Kärcher WOW-Paket: Google Ads Benefits. Jetzt bewerben</p>';
 const n=normalizeJob(parseEmployerDetail(h,raw,source),source);assert.ok(n.tags.includes('SEO'));assert.ok(!n.tags.includes('Google Ads'));assert.equal(n.locations[0].city,'Winnenden');assert.equal(n.remote_type,null);
});
test('UZIN follows actual pagination anchors and refuses unexplained new pages',async()=>{
 const source={...s,detail_template:'uzin-native'},page=(id,links)=>'<html>Jobportal<div class="card card-job "><a href="/karriere/jobportal/detail/'+id+'/sales"><h3>Sales Manager</h3></a></div>'+links.map(n=>'<a class="page-link" href="/karriere/jobportal/'+n+'">'+n+'</a>').join('')+'</html>';
 const r=await fetchEmployer(source,{get:async()=>({body:page(2,[1,2])})},{body:page(1,[1,2])},async()=>{},{});assert.equal(r.raw_count,2);
 assert.throws(()=>parseEmployerList(page(1,[1,6]),source),/Pagination/);
 await assert.rejects(()=>fetchEmployer(source,{get:async()=>({body:page(1,[1,2])})},{body:page(1,[1,2])},async()=>{},{}),/doppelte/);
});
