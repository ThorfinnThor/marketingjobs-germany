import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {parseSouthernList,parseSouthernDetail,reviewedVfbPosting,southernBoards} from '../src/ingest/adapters/southern-careers.js';
import {parseUlmList,ulmBoards} from '../src/ingest/adapters/ulm-employers.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';
import {decodeResponseBody} from '../src/ingest/http.js';

const source=detail_template=>{
 const [company_id,endpoint]=southernBoards[detail_template]||ulmBoards[detail_template];
 return {company_id,endpoint,detail_template,id:company_id,allowed_hosts:[new URL(endpoint).hostname]};
};
const job=j=>'<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',datePosted:'2025-11-02',...j})+'</script>';
const tasks='Du gestaltest die eigenen Social Media Kampagnen und wertest den Erfolg aus.';
const profile='Du besitzt mehrjährige Erfahrung mit digitalen Kommunikationskanälen und hast ein gutes Sprachgefühl.';

test('binary response mode preserves exact PDF contents through decompression',()=>{
 const bytes=Buffer.from([37,80,68,70,45,255,128,242]);
 assert.deepEqual(decodeResponseBody(bytes,undefined,true),bytes);
 assert.deepEqual(decodeResponseBody(gzipSync(bytes),'gzip',true),bytes);
 assert.equal(decodeResponseBody(Buffer.from('öä')),'öä');
 assert.throws(()=>decodeResponseBody(gzipSync(Buffer.alloc(8388609)),'gzip',true));
});
test('VfB freshness binds list, title, URL and original bytes to the same reviewed posting',()=>{
 const s=source('vfb-pdf'),title='Mitarbeiter (m/w/d) Growth Marketing, Social Media & Sales';
 const h='<h2>Stellenangebote</h2><strong>Team:</strong> '+title+'<br /><a href="/?proxy=redaktion/downloads/verein/jobs/2026/test.pdf" data-icon="download">Ausschreibung Marketing</a><h2>Stellenangebote VfB Reha-Welt</h2></html>';
 const [r]=parseSouthernList(h,s),bytes=Buffer.from('%PDF-1.6 test');
 const evidence='Kampagnen auf Instagram, Online-Kampagnen, Mailings für Leadgenerierung und CRM.';
 s.reviewed_pdfs=[{url:r.url,sha256:createHash('sha256').update(bytes).digest('hex'),title,list_title:title,tasks:evidence}];
 assert.equal(normalizeJob(reviewedVfbPosting(bytes,r,s),s).category,'growth-marketing');
 assert.equal(classify(title,'Deine Aufgaben:\nKundenbetreuung im Vertrieb.').decision,'reject');
 for(const [doc,row]of [[Buffer.from('%PDF-1.7 changed'),r],[bytes,{...r,title:'CRM Manager'}],[bytes,{...r,url:r.url+'1'}]])
   assert.equal(normalizeJob(reviewedVfbPosting(doc,row,s),s).classification.decision,'review');
 assert.throws(()=>reviewedVfbPosting(Buffer.from('Expired'),r,s));
 assert.throws(()=>parseSouthernList(h.replace('Reha-Welt','other'),s));
});

test('Klassik Radio includes positions beyond initial cards, filters empty locations and checks direct apply IDs',()=>{
 const s=source('klassik-hrworks'),title='Marketing Manager';
 const html='Klassik Radio Stellenportal <a href=\'/de?id=123abc\' class=\'job-offer-content\' title=\'Marketing Manager\'>Marketing Manager</a>'+
   '<a href=\'/de?id=123abc\' class=\'job-offer-content\' id=\'btn\'>Mehr</a>bereitgestellt von HRworks</html>';
 const loc=id=>'<url><loc>https://jobs.klassikradio.de/?id='+id+'</loc><changefreq>weekly</changefreq><lastmod>2026-10-12</lastmod></url>';
 const xml='<urlset>'+loc('123abc')+loc('456def')+'</urlset>';
 const rows=parseSouthernList(html,s,xml);
 assert.equal(rows.length,2);
 assert.equal(rows[1].title,'');
 assert.throws(()=>parseSouthernList(html,s,xml.replace('123abc','123000')));
 const detail='<link href=\''+rows[0].url+'\' rel=\'canonical\'><h1>Marketing Manager</h1>86150 Augsburg, Deutschland '+
  'Deine Aufgaben: '+tasks+' Dein Profil: '+profile+' Unser Angebot: SEO <a href=\'de/apply?id=123abc\'>Bewerben</a>'+
  job({title,hiringOrganization:{name:'Klassik Radio'},jobLocation:[{address:{addressLocality:'Augsburg',postalCode:'86150',addressRegion:'DE-BY'}}]})+'</html>';
 const parsed=parseSouthernDetail(detail,rows[0],s);
 assert.equal(parsed.locations[0].city,'Augsburg');
 assert.doesNotMatch(parsed.description,/SEO/);
 assert.throws(()=>parseSouthernDetail(detail.replace('apply?id=123abc','apply?id=111111'),rows[0],s));
 assert.throws(()=>parseSouthernDetail(detail.replace('86150 Augsburg','86151 Augsburg'),rows[0],s));
});

test('Ravensburg requires an actual matching job, working location, application and visible role sections',()=>{
 const s=source('columbus-roles'),title='Performance Marketing Manager';
 const canonical=u=>'<link rel="canonical" href="'+u+'">';
 const list=canonical(s.endpoint)+'Aktuelle Stellenangebote</div><div class="title">'+title+'</div></div>'+
  '<a href="/ueber-uns/stellenangebote/ads" class="link-box"></a><h2>Ebenso wichtig: Angebote</h2></html>';
 const [r]=parseSouthernList(list,s);
 const h=canonical(r.url)+'<h1>'+title+'</h1>Diese Aufgaben warten auf dich: '+tasks+' Das bringst du mit: '+profile+
  ' Was du von uns erwarten darfst: Hybrid work im Büro nach Ravensburg Bewerbung senden '+
  job({title,hiringOrganization:{name:'Columbus Interactive GmbH'},jobLocation:{address:{addressLocality:'Ravensburg',addressCountry:'DE'}}})+'</html>';
 assert.equal(parseSouthernDetail(h,r,s).remote_type,'Hybrid');
 assert.throws(()=>parseSouthernDetail(h.replace('Bewerbung senden','closed'),r,s));
 assert.throws(()=>parseSouthernList(list.replace('link-box','other'),s));
});

test('HKK excludes commented jobs and employee profiles, SWU requires the actual list footer',()=>{
 const hkk=source('hkk-list'),swu=source('swu-list');
 const post='<article class="elementor-post elementor-grid-item post-123 jobs type-jobs status-publish hentry">'+
  '<h3 class="elementor-post__title"><a href="https://hkk-bionics.de/karriere/ads/">Paid Media</a></h3></article>';
 const h='<link rel="canonical" href="'+hkk.endpoint+'">HKK Bionics Karriere Marketing Manager <!--'+post+'-->'+post+'</html>';
 assert.deepEqual(parseUlmList(h,hkk).map(r=>r.id),['123']);
 const row='<h2>Aktuelle Stellenangebote SWU Stadtwerke Ulm/Neu-Ulm</h2><a data-job-id=42 data-testid=job-item href=/privatkunden/karriere/stellenangebote/stellenanzeige/seo>'+
 '<span data-testid=job-title>SEO Manager</span></a>Wie sieht der Bewerbungsprozess bei uns aus?';
 assert.throws(()=>parseUlmList(row,swu));
 assert.equal(parseUlmList(row+'<script src=/build/assets/Footer-test.js?44 type=module></script>',swu).length,1);
});
