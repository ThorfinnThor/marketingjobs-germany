import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBergzeitFeed,parseLodenfreyList,parseLodenfreyDetail,parseTeamviewerList,parseTeamviewerDetail,fetchSouthern} from '../src/ingest/adapters/southern-expansion.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify,extractSkills} from '../src/lib/taxonomy.js';
import {matches,inLocalRegion,inMunichRegion,munichRegion} from '../src/lib/search.js';

const berg={id:'bergzeit',company_id:'bergzeit',board_url:'https://jobs.bergzeit.de/',endpoint:'https://jobs.bergzeit.de/jobs.feed.json',allowed_hosts:['jobs.bergzeit.de'],detail_template:'bergzeit-feed'};
const post=(id,title)=>({'@type':'DataFeedItem',item:{'@type':'JobPosting',identifier:{value:id},title,url:`https://jobs.bergzeit.de/jobs/${id}/role/`,hiringOrganization:{name:'Bergzeit GmbH'},description:'So sieht Dein Aufgabengebiet aus: Eigene CRM-Kampagnen, SEA und Paid Social steuern und optimieren. Das bringst Du mit: Erfahrung mit Tracking und CRM. Das erwartet Dich bei Bergzeit: GA4- und Salesforce-Kurse, Hybrides Arbeitsmodell.',jobLocation:{address:{addressLocality:'Otterfing',addressCountry:'Deutschland',addressRegion:'Bayern'}},datePosted:'2026-10-01',employmentType:'FULL_TIME'}});
const feed=()=>({'@type':'DataFeed',meta:{source:berg.board_url,schema:'https://schema.org/JobPosting'},numberOfItems:3,dataFeedElement:[post(11,'Teamlead Customer Acquisition & Performance'),post(12,'Teamlead CRM'),post(13,'Product Manager/Owner CRM & Loyalty Platforms')]});
test('official complete Bergzeit feed yields actual Performance and CRM roles, not a CRM software Product Owner',()=>{
 const raw=parseBergzeitFeed(feed(),berg),jobs=raw.map(r=>normalizeJob(r,berg,'2026-10-28T12:00:00Z'));
 assert.equal(raw.length,3);assert.equal(jobs.filter(j=>j.classification.decision==='publish').length,2);
 const j=jobs[0];assert.equal(j.category,'performance-marketing');assert.equal(j.focus,'specialist');assert.equal(j.locations[0].city,'Otterfing');assert.equal(j.remote_type,'Hybrid');assert.equal(j.date_posted,'2026-10-01T00:00:00.000Z');
 assert.ok(j.tags.includes('Tracking'));assert.ok(!j.tags.includes('GA4'));assert.ok(!j.tags.includes('Salesforce'));
 assert.equal(jobs[2].classification.decision,'reject');assert.equal(classify('Teamlead Campaign Operations','Deine Aufgaben:\nKanalübergreifende Marketingkampagnen planen und ausspielen.').category,'media-campaign-strategy');
});
test('Bergzeit rejects truncated counts, duplicate identities, wrong employer, foreign links and URL-ID conflicts',()=>{
 let d=feed();d.numberOfItems=4;assert.throws(()=>parseBergzeitFeed(d,berg),/Feed/);
 d=feed();d.dataFeedElement[1]=d.dataFeedElement[0];assert.throws(()=>parseBergzeitFeed(d,berg),/doppelte/);
 d=feed();d.dataFeedElement[0].item.hiringOrganization.name='Other';assert.throws(()=>parseBergzeitFeed(d,berg),/Arbeitgeber/);
 d=feed();d.dataFeedElement[0].item.url='https://example.org/jobs/11/role/';assert.throws(()=>parseBergzeitFeed(d,berg),/Stellenreferenz/);
 d=feed();d.dataFeedElement[0].item.identifier.value=99;assert.throws(()=>parseBergzeitFeed(d,berg),/Konflikt/);
});
test('feed publication dates and coherent deadlines remain binding',()=>{
 const d=feed();d.dataFeedElement[0].item.validThrough='2026-10-15';
 assert.equal(normalizeJob(parseBergzeitFeed(d,berg)[0],berg,'2026-10-28T12:00:00Z').status,'closed');
});

const loden={id:'lodenfrey',company_id:'lodenfrey',board_url:'https://www.lodenfrey.com/Karriere-l-aktuelle-Jobboerse/',allowed_hosts:['www.lodenfrey.com']};
const card=(title='E-COMMERCE MARKETING MANAGER (M/W/D)',path='/karriere/e-commerce-marketing-manager-muenchen/')=>`<div class="dd-background"><b>${title}</b><a href="${path}">ZUM JOB</a></div>`;
const list=()=>`<html>KARRIERE BEI LODENFREY STELLENANGEBOTE ${card()}${card()}</html>`;
const detail=()=>'<html><link rel="canonical" href="https://www.lodenfrey.com/karriere/e-commerce-marketing-manager-muenchen/"><h1>E-Commerce Marketing Manager (m/w/d)</h1>Wir suchen für unseren Onlineshop in Vollzeit. Deine Aufgaben: CRO-Maßnahmen, A/B-Tests, CRM-Funnels und Marketing Automation für einen Schweizer Ländershop umsetzen. Dein Profil: Erfahrung mit Marketingstrategie und CRM-Systemen. Darauf darfst du dich freuen: GA4-Fortbildung. Arbeitsplatz im Herzen von München. JETZT BEWERBEN</html>';
test('LODENFREY responsive cards count once; Swiss shop target does not replace the explicit Munich workplace',()=>{
 const rows=parseLodenfreyList(list(),loden);assert.equal(rows.length,1);
 const job=normalizeJob(parseLodenfreyDetail(detail(),rows[0],loden),loden);
 assert.equal(job.classification.decision,'publish');assert.equal(job.focus,'specialist');assert.equal(job.locations[0].city,'München');assert.equal(job.locations[0].country,'DE');assert.equal(job.employment_type,'Vollzeit');assert.equal(job.date_posted,null);assert.equal(job.remote_type,null);
 assert.ok(job.tags.includes('CRM'));assert.ok(job.tags.includes('Conversion-Optimierung'));assert.ok(!job.tags.includes('GA4'));
});
test('LODENFREY refuses changed marketing cards, incomplete lists and mismatched/unlocated details',()=>{
 assert.throws(()=>parseLodenfreyList(list().replace(card()+card(),card()+card('SOCIAL MEDIA MANAGER (M/W/D)')),loden),/widersprüchliche/);
 assert.throws(()=>parseLodenfreyList(list().replace('</html>',''),loden),/vollständige/);
 const r=parseLodenfreyList(list(),loden)[0];assert.throws(()=>parseLodenfreyDetail(detail().replace('im Herzen von München','in der Zentrale'),r,loden),/Arbeitsplatz/);
 assert.throws(()=>parseLodenfreyDetail(detail().replace('<h1>E-Commerce Marketing Manager','<h1>Other'),r,loden),/identität/i);
});

const tv={id:'teamviewer',company_id:'teamviewer',board_url:'https://careers.teamviewer.com/jobs?department=Marketing',allowed_hosts:['careers.teamviewer.com']};
const tvURL='https://careers.teamviewer.com/jobs/8126360-retention-marketing';
const tvList=()=>`<html><select name="department"><option value="Marketing" selected="selected">Marketing</option></select>1 job (out of 172)<ul id="jobs_list_container"><li><a href="${tvURL}"><span title="Vice President Retention Marketing">Vice President Retention Marketing</span></a></li></ul></html>`;
const tvDetail=()=>`<html><meta property="og:url" content="${tvURL}"><h1>Vice President Retention Marketing</h1><h1>Vice President Retention Marketing</h1>Remote status Hybrid<script type="application/ld+json">${JSON.stringify({'@type':'JobPosting',identifier:{value:'8126360'},title:'Vice President Retention Marketing',hiringOrganization:{name:'TeamViewer Germany GmbH'},description:'Responsibilities: Own CRM and Lifecycle Marketing campaigns, Marketing Automation and Braze. Requirements: HubSpot and team leadership experience. What we offer: Free GA4 courses.',employmentType:'FULL_TIME',datePosted:'2026-07-24T21:30:22+02:00',jobLocation:[['London','GB','EC2M4YJ'],['München','DE','80639'],['Göppingen','DE','73033'],['Porto','PT','4100-320'],['Berlin','DE','10243']].map(([city,country,postalCode])=>({address:{addressLocality:city,addressCountry:country,postalCode,addressRegion:'EMEA'}}))})}</script></html>`;
test('TeamViewer counts one multi-location role, keeps only schema-proven DE towns and excludes benefits from skills',()=>{
 const rows=parseTeamviewerList(tvList(),tv);assert.equal(rows.length,1);
 const j=normalizeJob(parseTeamviewerDetail(tvDetail(),rows[0],tv),tv);
 assert.deepEqual(j.locations.map(l=>l.city),['Berlin','Göppingen','München']);assert.ok(j.locations.every(l=>l.country==='DE'&&l.region!=='EMEA'));
 assert.equal(j.remote_type,'Hybrid');assert.equal(j.employment_type,'Vollzeit');assert.equal(j.date_posted,'2026-07-24T19:30:22.000Z');assert.equal(j.valid_through,null);
 assert.ok(j.tags.includes('Braze'));assert.ok(!j.tags.includes('GA4'));assert.ok(inLocalRegion(j));assert.ok(inMunichRegion(j));
});
test('TeamViewer rejects a reset filter, count drift, foreign identity and absent German location evidence',()=>{
 assert.throws(()=>parseTeamviewerList(tvList().replace(' selected="selected"',''),tv),/Marketingfilter/);
 assert.throws(()=>parseTeamviewerList(tvList().replace('1 job','2 jobs'),tv),/Stellenzahl/);
 const r=parseTeamviewerList(tvList(),tv)[0];assert.throws(()=>parseTeamviewerDetail(tvDetail().replace('"8126360"','"123"'),r,tv),/identität/i);
 assert.throws(()=>parseTeamviewerDetail(tvDetail().replaceAll('"DE"','"GB"'),r,tv),/Deutschlandbezug/);
 assert.throws(()=>parseTeamviewerDetail(tvDetail().replace(tvURL,'https://example.org/8126360'),r,tv),/Stellenreferenz/);
});
test('unapproved southern endpoint/template cannot be imported',async()=>{
 await assert.rejects(fetchSouthern({...berg,endpoint:'https://jobs.bergzeit.de/other'},null,{body:'{}'},null,{},new Date().toISOString()),/Ungeprüfte/);
});
test('Munich region is an exact DE/Bavaria workplace preset, independent from Ulm/Stuttgart and employer headquarters',()=>{
 const make=(city,region='Bayern',country='DE')=>({locations:[{city,region,country}],tags:[]});const p=new URLSearchParams({region:munichRegion});
 assert.ok(matches(make('Otterfing'),p));assert.ok(matches(make('München'),p));assert.ok(!inLocalRegion(make('Otterfing')));
 assert.ok(!matches(make('Ulm','Baden-Württemberg'),p));assert.ok(!matches(make('München','Bayern','US'),p));assert.ok(!matches(make('Otterfing','Hessen'),p));assert.ok(!matches({locations:[],tags:[],company:'Munich HQ'},p));
});
test('German GTM strategy/decision language is not Google Tag Manager evidence, explicit tracking tools still qualify',()=>{
 assert.deepEqual(extractSkills('Product Marketing Manager','Deine Aufgaben:\nGTM-Entscheidungen und GTM-Strategien weiterentwickeln.\nDein Profil:\nProduktkenntnisse.').map(x=>x.tag),[]);
 assert.ok(extractSkills('Product Marketing Manager','Deine Aufgaben:\nGTM-Strategien und Tracking mit Google Tag Manager aufbauen.').some(x=>x.tag==='GTM'));
});
