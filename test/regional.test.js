import test from 'node:test';import assert from 'node:assert/strict';
import {gzipSync,brotliCompressSync,deflateSync} from 'node:zlib';
import {decodeResponseBody} from '../src/ingest/http.js';
import {parseRegionalList,parseRegionalDetail,fetchRegional} from '../src/ingest/adapters/regional-native.js';
import {normalizeJob,dedupeJobs} from '../src/lib/normalize.js';
import {matches,inLocalRegion,localRegion,regionalOrder} from '../src/lib/search.js';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
const source={id:'regional',company_id:'regional',board_url:'https://example.com/jobs/',endpoint:'https://example.com/jobs/',detail_template:'unitex-accordion',allow_source_sections:true};
const accordion=(id,title)=>`<div class="elementor-accordion-item"><h4 id="elementor-tab-title-${id}">${title}</h4><div id="elementor-tab-content-${id}"><p>Vor Ort | Neu-Ulm | Vollzeit</p><p>Deine Aufgaben</p><p>Kampagnen mit Google Ads steuern und zielgerichtet auswerten, Reports und Optimierungen erstellen.</p><p>Dein Profil</p><p>Marketing-Erfahrung.</p><p>Das erwartet Dich bei uns</p><p>Benefits TikTok Ads</p></div></div>`;
const ld=j=>`<script type="application/ld+json">${JSON.stringify(j)}</script>`;
test('compressed responses decode safely and reject malformed or oversized expanded bodies',()=>{
 for(const [encoding,encode]of [['gzip',gzipSync],['br',brotliCompressSync],['deflate',deflateSync]])assert.equal(decodeResponseBody(encode(Buffer.from('<h1>Stellen in Ulm</h1>')),encoding),'<h1>Stellen in Ulm</h1>');
 assert.throws(()=>decodeResponseBody(Buffer.from('invalid'),'gzip'));
 assert.throws(()=>decodeResponseBody(Buffer.from('x'),'unknown'));
 assert.throws(()=>decodeResponseBody(Buffer.from('x'),'constructor'));
 assert.throws(()=>decodeResponseBody(gzipSync(Buffer.alloc(8*1024*1024+1)),'gzip'));
});
test('inline openings preserve actual section IDs without mixing duties or collapsing different jobs',()=>{
 const raw=parseRegionalList(accordion(1,'SEA Manager')+accordion(2,'CRM Manager'),source);
 assert.equal(raw.length,2);assert.ok(raw.every(j=>!j.description.includes('Benefits TikTok')));
 const normalized=raw.map(j=>normalizeJob(j,source));
 assert.equal(dedupeJobs(normalized).length,2);assert.equal(dedupeJobs([...normalized,normalized[0]]).length,2);
 assert.equal(normalized[0].source_url,'https://example.com/jobs/#elementor-tab-title-1');
 assert.equal(dedupeJobs(raw.map(j=>normalizeJob(j,{...source,allow_source_sections:false}))).length,1);
 assert.throws(()=>parseRegionalList(accordion(1,'SEA Manager').replace('Neu-Ulm','Other'),source));
 assert.throws(()=>parseRegionalList(accordion(1,'SEA Manager').replace('Das erwartet Dich bei uns','changed'),source));
});
test('regional selection requires an actual local German workplace, combines with skills, and sorts local jobs first',()=>{
 const job={focus:'specialist',title:'SEA Manager',company:'Employer',category:'paid-search',tags:['Google Ads'],locations:[{city:'Nersingen',country:'DE',region:'Bayern'}]};
 assert.ok(matches(job,new URLSearchParams({region:localRegion,skill:'Google Ads'})));
 assert.ok(!matches(job,new URLSearchParams({region:localRegion,skill:'Meta Ads'})));
 for(const locations of [[],[{city:'München',country:'DE'}],[{city:'Ulm',country:'AT'}],[{city:null,country:'DE'}]])assert.ok(!inLocalRegion({...job,locations}));
 assert.ok(inLocalRegion({...job,locations:[{city:'Kirchentellinsfurt',country:'DE'}]}));
 assert.equal(regionalOrder(job),0);assert.equal(regionalOrder({...job,focus:'broader'}),1);assert.equal(regionalOrder({...job,locations:[]}),2);
});
test('Lucent requires the counted complete list, schema identity, workplace and expiry, leaving creative nonmarketing roles out',()=>{
 const j={'@type':'JobPosting',title:'Performance Marketing Manager',url:'https://example.com/jobs/performance/',description:'Deine Aufgaben: Google Ads Kampagnen.',jobLocation:{address:{addressLocality:'Nersingen',addressCountry:'DE'}},validThrough:'2026-12-02'};
 const list={'@type':'ItemList',itemListElement:[{position:1,name:j.title,url:j.url}]};const html='Aktuell 1 offene Positionen'+ld({'@graph':[list,j]});const s={...source,detail_template:'lucent-schema'};
 assert.equal(parseRegionalList(html,s)[0].locations[0].city,'Nersingen');
 assert.equal(parseRegionalList(html,s)[0].valid_through,'2026-12-02');
 assert.throws(()=>parseRegionalList(html.replace('Aktuell 1','Aktuell 2'),s));assert.throws(()=>parseRegionalList('Aktuell 1 offene Positionen'+ld({'@graph':[list]}),s));
});
test('native detail identity and bounded tasks fail closed on changed layouts or different jobs',()=>{
 const s={...source,detail_template:'baetter-cards'},raw={id:'p',title:'Performance Marketing Managerin',url:'https://example.com/jobs/p',description:''};
 const body='<h1>'+raw.title+'</h1><h3>Deine Aufgaben</h3><p>Google Ads Kampagnen steuern, analysieren und optimieren. Eigenständig Budget und Tests planen.</p><h3>Dein Profil</h3><p>Meta Ads Kenntnisse.</p><h3>Deine Benefits</h3><p>TikTok Ads</p>';
 assert.ok(!parseRegionalDetail(body,raw,s).description.includes('TikTok Ads'));
 assert.throws(()=>parseRegionalDetail(body,{...raw,title:'Other role'},s));assert.throws(()=>parseRegionalDetail(body.replace('Deine Benefits','Changed'),raw,s));
});
test('regional details obey robots; transport errors never become an empty complete board',async()=>{
 const s={...source,detail_template:'baetter-cards'},body='<h2>Offene Stellen</h2><div data-slot="card"><div data-slot="card-title">Performance Marketing Managerin</div><p>Stuttgart / Berlin / Remote Vollzeit</p><a href="/jobs/p">Details</a></div>';
 let calls=0;await assert.rejects(()=>fetchRegional(s,{get:async()=>{calls++;throw new Error('HTTP 503');}},{body},async()=>{throw new Error('robots disallow');},{},'2026-10-27T12:00:00Z'),/robots/);assert.equal(calls,0);
 await assert.rejects(()=>fetchRegional(s,{get:async()=>{throw new Error('HTTP 503');}},{body},async()=>{},{},'2026-10-27T12:00:00Z'),/503/);
});
test('reviewed Personio aliases count overlapping titles only once while preserving both live locations and links',()=>{
 const xml='<workzag-jobs>'+['1','2'].map((id,i)=>`<position><id>${id}</id><name>${i?'E-Commerce CRM Manager':'Content CRM Manager'}</name><office>Stuttgart</office><jobDescriptions><jobDescription><name>Deine Aufgaben</name><value>CRM Kampagnen steuern.</value></jobDescription></jobDescriptions></position>`).join('')+'</workzag-jobs>';
 const s={...source,position_aliases:{1:'same-opening',2:'same-opening'}},raw=parsePersonio(xml,s),rows=raw.map(j=>normalizeJob(j,s));
 assert.equal(dedupeJobs(rows).length,1);assert.equal(dedupeJobs(rows)[0].alternate_titles.length,1);
});
test('PN21 requires the observed builder sections and never extracts skills from the unrelated footer',()=>{
 const s={...source,detail_template:'pn21-sections'},raw={id:'online-marketing-managerin-mwd',title:'Online-Marketing-Manager/in (m/w/d)',url:'https://example.com/online-marketing-managerin-mwd'};
 const body='<meta property="og:title" content="Online-Marketing-Manager"><section data-id="6adc6e9d-ab5b-42da-b630-4cf1369c6eb6"><div>Wie sieht dein Alltag bei uns aus?</div><p>Google Ads Kampagnen und Budget steuern.</p></section><section data-id="b58de23b-cf17-4d91-a6b9-ce16828fc3a9"><p>Passt du zu uns? Erfahrung in Webanalyse.</p></section><footer id="main-content">TikTok Ads</footer>';
 const parsed=parseRegionalDetail(body,raw,s);assert.ok(parsed.description.includes('Google Ads'));assert.ok(!parsed.description.includes('TikTok'));assert.equal(parsed.apply_url,'https://example.com/bewerbung-online-marketing-manager-mwd');
 assert.throws(()=>parseRegionalDetail(body.replace('Passt du zu uns','Changed'),raw,s));
 const list='<section class="con-kit-section cta"><a href="/online-marketing-managerin-mwd">Details</a></section>';
 assert.equal(parseRegionalList(list,s).length,1);assert.throws(()=>parseRegionalList(list.replace('online-marketing-managerin-mwd','other-new-marketing-job'),s));
});
test('ATTACKE scopes one current marketing opening and rejects an unreviewed new marketing layout',()=>{
 const s={...source,detail_template:'attacke-blocks'},block='<div class="row attreferenzabs" style="display:none"><h3>Ab sofort.</h3><h1>Social Media Manager m/w/a-z</h1><div>wir für dich. Benefits.</div><div>du für uns. Meta Kampagnen steuern, Budgets verantworten und optimieren.</div></div>';
 assert.equal(parseRegionalList(block,s).length,1);assert.ok(!parseRegionalList(block,s)[0].description.includes('Benefits'));
 assert.throws(()=>parseRegionalList(block.replace('Social Media Manager m/w/a-z','Performance Marketing Manager'),s));
});
test('exact municipalities beat city substrings and ambiguous local names require the matching region',async()=>{
 const {locations}=await import('../src/lib/geo.js');
 const neu=locations([{city:'Neu-Ulm',label:'Neu-Ulm',country:'DE'}]);assert.equal(neu[0].city,'Neu-Ulm');assert.equal(neu[0].region,'Bayern');assert.equal(neu[0].lon,null);
 assert.equal(locations([{city:'Frankfurt (Oder)',country:'DE'}])[0].city,'Frankfurt (Oder)');
 assert.equal(locations([{city:'Ulm',country:'DE'}])[0].lon,9.988);
 assert.ok(!inLocalRegion({locations:[{city:'Erbach',country:'DE',region:'Hessen'}]}));
 assert.ok(inLocalRegion({locations:[{city:'Erbach',country:'DE',region:'Baden-Württemberg'}]}));
 assert.ok(!inLocalRegion({locations:[{city:'Vöhringen',country:'DE',region:'Baden-Württemberg'}]}));
});
test('a removed PN21 marketing card remains absent in a complete list rather than being reintroduced from a cached detail',()=>{
 const s={...source,detail_template:'pn21-sections'};
 const other='<section class="con-kit-section cta"><a href="/mitarbeiter-vertriebsinnendienst-mwd">Details</a></section>';
 const rows=parseRegionalList(other,s);assert.equal(rows.length,1);assert.equal(rows[0].id,'mitarbeiter-vertriebsinnendienst-mwd');
 assert.throws(()=>parseRegionalList('<html>changed layout</html>',{...source,detail_template:'unitex-accordion'}));
});
