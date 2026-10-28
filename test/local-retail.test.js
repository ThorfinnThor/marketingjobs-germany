import test from 'node:test';
import assert from 'node:assert/strict';
import {parseScheelList,parseScheelDetail,parseFahrrad,parseUnimessList,parseUnimessDetail} from '../src/ingest/adapters/local-retail.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';
import {inLocalRegion} from '../src/lib/search.js';
const scheel={id:'betten-scheel-round4',company_id:'betten-scheel',board_url:'https://www.betten-scheel.de/karriere/',allowed_hosts:['www.betten-scheel.de']};
const title='Online-Marketing-Manager (m/w/d) – Performance & Creative',url='https://www.betten-scheel.de/online-marketing-manager/';
const list=`<html>OFFENE STELLEN BEWERBE DICH JETZT FÜR EINE DER OFFENEN POSITIONEN<p>${title}</p><a href="${url}"><span class="fusion-button-text">Job ansehen</span></a>DAS SIND DEINE BENEFITS BEI UNS</html>`;
const detail=`<html><link rel="canonical" href="${url}"><h1>${title} – Vollzeit in Geislingen</h1>Direkt zur Bewerbung Deine Aufgaben: Google Ads und Meta Ads Kampagnen steuern und optimieren. Dein Profil: Erfahrung mit Tracking und Google Tag Manager sowie Kampagnenanalysen. Wir bieten dir: GA4 Weiterbildung. Stellenort: Überkinger Str. 52, 73312 Geislingen</html>`;
test('Betten-Scheel proves Paid skills and actual73312 workplace without delivery-area leakage',()=>{
 const r=parseScheelList(list,scheel)[0],j=normalizeJob(parseScheelDetail(detail,r,scheel),scheel);
 assert.equal(j.classification.decision,'publish');assert.equal(j.focus,'specialist');assert.equal(j.employment_type,'Vollzeit');assert.equal(j.date_posted,null);assert.equal(j.locations[0].city,'Geislingen an der Steige');assert.ok(inLocalRegion(j));assert.ok(j.tags.includes('Google Ads'));assert.ok(j.tags.includes('Meta Ads'));assert.ok(j.tags.includes('GTM'));assert.ok(!j.tags.includes('GA4'));
});
test('Betten-Scheel rejects changed canonical, title, workplace and truncated collections',()=>{
 const r=parseScheelList(list,scheel)[0];
 assert.throws(()=>parseScheelList(list.replace('</html>',''),scheel));
 assert.throws(()=>parseScheelList(list.replace(url,'https://example.com/job'),scheel));
 for(const h of [detail.replace('73312 Geislingen','Ulm'),detail.replace(title,'Different role'),detail.replace('href="'+url,'href="https://example.com/job')])assert.throws(()=>parseScheelDetail(h,r,scheel));
});
const fahrrad={id:'fahrradprofis-round4',company_id:'fahrradprofis',board_url:'https://www.fahrradprofis.de/Karriere/',allowed_hosts:['www.fahrradprofis.de'],allow_source_sections:true};
const card=(id,title,badges,body)=>`<div class="sa-item accordion-item"><div>${badges}</div><h2 class="accordion-header" id="saHeading${id}"><h5 class="mb-0">${title}</h5></h2><div aria-labelledby="saHeading${id}">${body}</div></div>`;
const bicycle=`<html><meta property="og:url" content="${fahrrad.board_url}"><div id="stellenanzeigenAccordion">${card(6,'Marketing Allrounder (m/w/d)','Voll- oder Teilzeit Ravensburg','Die Fahrradprofis in Ravensburg suchen ab sofort einen kreativen Marketing-Allrounder mit Erfahrung in Markenarbeit. DIE AUFGABEN: Entwicklung und Umsetzung von Marketingstrategien und Werbematerialien. DIE FREUDE AUF: Weiterbildung in GA4.')}${card(7,'Werkstudent für Stammdatenpflege/E-Commerce','Teilzeit Biberach','Produktdaten und Bilder pflegen.')}</div></html>`;
test('Fahrradprofis reads this card’s preceding badges and real anchor, excludes student metadata work',()=>{
 const rows=parseFahrrad(bicycle,fahrrad);assert.equal(rows.length,2);assert.equal(rows[1].description,'');
 const j=normalizeJob(rows[0],fahrrad);assert.equal(j.classification.decision,'publish');assert.equal(j.focus,'broader');assert.equal(j.employment_type,'Vollzeit / Teilzeit');assert.equal(j.locations[0].city,'Ravensburg');assert.equal(j.source_section,'saHeading6');assert.ok(j.source_url.endsWith('#saHeading6'));assert.ok(!j.tags.includes('GA4'));assert.ok(!inLocalRegion(j));
});
test('Fahrradprofis rejects duplicate/forged sections or missing actual Ravensburg evidence',()=>{
 assert.throws(()=>parseFahrrad(bicycle.replaceAll('saHeading7','saHeading6'),fahrrad));
 assert.throws(()=>parseFahrrad(bicycle.replace('aria-labelledby="saHeading6"','aria-labelledby="unrelated"'),fahrrad));
 assert.throws(()=>parseFahrrad(bicycle.replace('Die Fahrradprofis in Ravensburg suchen ab sofort','Unsere Firma sucht'),fahrrad));
});
const project='Projektmanager / Projektassistenz (m/w/d)',projectUrl='https://www.unimess.de/karriere/projektmanager-projektassistenz-(mwd)-1140.html';
const unimess={id:'unimess-round4',company_id:'unimess',board_url:'https://www.unimess.de/karriere/index.php',allowed_hosts:['www.unimess.de'],metadata_conflicts:{1140:{date_posted:'2022-11-15',valid_through:'2022-11-14',reviewed_at:'2026-10-28',reason:'Exact inverted dates reviewed against current list and visible role.'}}};
const projects=`<html><div id="StelleListe"><div class="stelle"><a class="bg-light d-block p-4 p-md-5 mb-1" href="${projectUrl}"><h4>${project}</h4><!-- <h4>old hidden role</h4> --></a></div></div></html>`;
const projectDetail=(through='2022-11-14')=>`<html><meta property="og:url" content="${projectUrl}"><h1>${project}</h1><h4>Wir suchen Projektunterstützung Voll-/Teilzeit, in Ulm.</h4><script type="application/ld+json">${JSON.stringify({'@type':'JobPosting',title:project,datePosted:'2022-11-15',validThrough:through})}</script><div id="StelleDetail">Ihre Aufgaben: Betreuung von SEO / SEA Kampagnen; Betreuung / Beratung von Social-Media-Themen; Webprojekte organisieren. Ihr Profil: WordPress und Projektmanagement-Methoden sicher anwenden. Das bieten wir: Home Office / Remote-Arbeiten, an einzelnen Tagen in der Woche nach der Einarbeitung, möglich. GA4 Weiterbildung.</div><a href="index.php">Übersicht</a></html>`;
test('unimess admits task-proven mixed campaign role as broader, with visible city and exact reviewed date conflict',()=>{
 const r=parseUnimessList(projects,unimess)[0],j=normalizeJob(parseUnimessDetail(projectDetail(),r,unimess),unimess);
 assert.equal(j.classification.decision,'publish');assert.equal(j.focus,'broader');assert.equal(j.locations[0].city,'Ulm');assert.equal(j.remote_type,'Hybrid');assert.equal(j.date_posted,null);assert.equal(j.valid_through,null);assert.ok(j.tags.includes('SEO'));assert.ok(j.tags.includes('SEA / Paid Search'));assert.ok(!j.tags.includes('GA4'));
});
test('unimess rejects unreviewed inverted dates and wrong identity; coherent real expiry remains effective',()=>{
 const r=parseUnimessList(projects,unimess)[0];assert.throws(()=>parseUnimessDetail(projectDetail(),r,{...unimess,metadata_conflicts:{}}));
 assert.throws(()=>parseUnimessDetail(projectDetail().replace('content="'+projectUrl,'content="https://www.unimess.de/karriere/wrong-1007.html'),r,unimess));
 const closed=normalizeJob(parseUnimessDetail(projectDetail('2025-01-01'),r,unimess),unimess,'2026-10-28T12:00:00Z');assert.equal(closed.status,'closed');assert.equal(closed.date_posted,'2022-11-15T00:00:00.000Z');
});
test('generic project administration or campaign words in benefits do not establish marketing work',()=>{
 for(const body of ['Deine Aufgaben: Websites und Zeitpläne betreuen. Dein Profil: Erfahrung mit Projekten. Was wir bieten: Betreuung von SEO / SEA Kampagnen und Betreuung / Beratung von Social-Media-Themen lernen.','Deine Aufgaben: SEO Berichte ablegen und Termine koordinieren. Dein Profil: Office.'])assert.notEqual(classify(project,body).decision,'publish');
});
