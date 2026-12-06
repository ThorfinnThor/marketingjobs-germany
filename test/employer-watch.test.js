import test from'node:test';import assert from'node:assert/strict';
import{parseWatchList,parseWatchDetail,fetchWatch}from'../src/ingest/adapters/employer-watch.js';import{normalizeJob}from'../src/lib/normalize.js';
import{inLocalRegion}from'../src/lib/search.js';
const source=type=>({id:type,company_id:type.split('-')[0],detail_template:type,board_url:type==='wiedenmann-watch'?'https://wiedenmann.com/karriere/':type==='centrotherm-watch'?'https://www.centrotherm.de/de/karriere/offene-stellen':'https://career.suedpack.com/de?reset_search=1',allowed_hosts:['wiedenmann.com','www.centrotherm.de','jobdb.softgarden.de','career.suedpack.com']});
const card=(id,title='Social Media Manager',city='Blaubeuren')=>`<a class="ResultCard_Root__1" href="/de/karriere/job/${id}"><div class="Typography_type-headline-100__1">${title}</div><div class="Typography_type-text-90__1">${city}</div></a>`;
test('empty marketing collection retains technical employer identities and never infers workplace from HQ',()=>{
 const s=source('wiedenmann-watch'),html='<html>Karriere Stellenangebote<div class="et_pb_module et_pb_accordion et_pb_accordion_0"><h5 class="et_pb_toggle_title">Monteur</h5><div class="et_pb_toggle_content clearfix"><a href="https://wiedenmann.com/a.pdf">PDF</a><a href="https://wiedenmann.com/a.pdf">Download</a></div></div><div class="et_pb_accordion_1"></div></html>';
 const rows=parseWatchList(html,s);assert.equal(rows.length,1);assert.deepEqual(rows[0].locations,[]);assert.equal(normalizeJob(rows[0],s).classification.decision,'reject');
 const future=parseWatchList(html.replace('Monteur','Performance Marketing Manager'),s)[0];assert.deepEqual(future.locations,[]);assert.equal(future.url,'https://wiedenmann.com/a.pdf');
 assert.throws(()=>parseWatchList(html.replaceAll('a.pdf','other.html'),s),s=>/PDF/.test(s.message));
});
test('centrotherm consumes full unfiltered cards and rejects duplicates, missing city and new pagination',()=>{
 const s=source('centrotherm-watch'),h='<html>Stellenangebote'+card(1)+card(2,'Mechaniker')+'</html>';
 assert.equal(parseWatchList(h,s).length,2);for(const bad of [h.replace(card(2,'Mechaniker'),card(1)),h.replace('Blaubeuren',''),h.replace('</html>','Mehr laden</html>'),h.replace('</html>','')])assert.throws(()=>parseWatchList(bad,s));
});
test('centrotherm checks canonical/title/application identity and scopes benefits out of role skills',()=>{
 const s=source('centrotherm-watch'),j=parseWatchList('<html>Stellenangebote'+card(1)+'</html>',s)[0],h=`<html><link rel="canonical" href="${j.url}"><h1>Social Media Manager</h1><h2>Ihre Aufgaben</h2><p>Kampagnen planen und Reporting erstellen.</p><h2>Ihr Profil</h2><p>Erfahrung in Kommunikation.</p><h2>Was wir bieten</h2><p>Benefits Google Ads.</p><a href="https://jobdb.softgarden.de/jobdb/public/jobposting/applyonline/click?jp=1&amp;ADP">Bewerben</a></html>`;
 const d=parseWatchDetail(h,j,s);assert.ok(!d.description.includes('Google Ads'));assert.ok(normalizeJob(d,s).tags.includes('Reporting'));assert.equal(d.date_posted,null);
 for(const bad of [h.replace('?jp=1','?jp=2'),h.replace('canonical','other'),h.replace('<h1>Social Media Manager','<h1>Other')])assert.throws(()=>parseWatchDetail(bad,j,s));
});
const rexx=(total=1,extra='')=>`<html><section id="joboffer_table_container" data-count="${total}" data-all-count="${total}"><article class="joboffer_container"><a href="https://career.suedpack.com/Marketing-de-j1.html">Marketing Manager</a><span class="job_standort">Ochsenhausen (D)</span></article></section><div class="hidden load_more css_button"></div>${extra}</html>`;
test('Suedpack requires exact full counts and closed pagination; no duplicate or truncated page',()=>{
 const s=source('suedpack-watch');assert.equal(parseWatchList(rexx(),s).length,1);assert.throws(()=>parseWatchList(rexx(2),s));assert.throws(()=>parseWatchList(rexx().replace('hidden load_more','load_more'),s));assert.throws(()=>parseWatchList(rexx().replace('data-all-count="1"','data-all-count="2"'),s));
});
test('Rexx structural tasks/profile bypass malformed generic description and preserve actual country/deadline',()=>{
 const s=source('suedpack-watch'),j=parseWatchList(rexx(),s)[0],d={'@type':'JobPosting',title:j.title,hiringOrganization:{name:'SÜDPACK Verpackungen SE & Co. KG'},responsibilities:'Eigene Kampagnen und Marketingstrategie entwickeln.',qualifications:'Marketing-Erfahrung.',description:'Wrong script-like generic benefits Google Ads',jobLocation:{address:{addressLocality:'Ochsenhausen (D)',addressCountry:'DE'}},validThrough:'2027-01-15',datePosted:'2026-12-01',employmentType:'FULL_TIME'};
 const h=`<html><link rel="canonical" href="${j.url}"><script type="application/ld+json">${JSON.stringify(d)}</script><h1>${j.title}</h1><a href="https://career.suedpack.com/Marketing-de-f1.html">Bewerben</a></html>`;
 const out=parseWatchDetail(h,j,s);assert.equal(out.locations[0].label,'Ochsenhausen');assert.equal(out.valid_through,'2027-01-15');assert.ok(!out.description.includes('Google Ads'));assert.throws(()=>parseWatchDetail(h.replace('Marketing-de-f1','Marketing-de-f2'),j,s));assert.throws(()=>parseWatchDetail(h.replace('SÜDPACK Verpackungen SE','Other SE'),j,s));
});
test('watch adapter rejects unapproved employer/endpoint before performing detail requests',async()=>{
 await assert.rejects(()=>fetchWatch({...source('centrotherm-watch'),company_id:'other',endpoint:'https://other.invalid'},null,{body:''},null),/Quellenkette/);
});
test('new PDF marketing discovery raises review without claiming an HQ workplace or downloading originals',async()=>{
 const s={...source('wiedenmann-watch'),endpoint:'https://wiedenmann.com/karriere/'},html='<html>Karriere<div class="et_pb_module et_pb_accordion et_pb_accordion_0"><h5 class="et_pb_toggle_title">Marketing Manager</h5><div class="et_pb_toggle_content clearfix"><a href="https://wiedenmann.com/new.pdf">PDF</a></div></div><div class="et_pb_accordion_1"></div></html>';
 await assert.rejects(()=>fetchWatch(s,{get:()=>assert.fail('PDF must not be downloaded')},{body:html},()=>{}),/Neue Marketing-PDF/);
});
test('actual Blaubeuren workplace belongs to Ulm surroundings without inferring unknown locations',()=>{
 assert.equal(inLocalRegion({locations:[{country:'DE',city:'Blaubeuren'}]}),true);
 assert.equal(inLocalRegion({locations:[{country:'DE',city:null}]}),false);
});
