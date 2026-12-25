import test from 'node:test';
import assert from 'node:assert/strict';
import {parseUlmList,parseUlmDetail,fetchUlm,ulmBoards} from '../src/ingest/adapters/ulm-employers.js';
import {parseMetzlerInline} from '../src/ingest/adapters/regional-commerce.js';
import {parsePersonioDetail} from '../src/ingest/adapters/personio-html.js';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';

function local(detail_template){
 const [company_id,endpoint]=ulmBoards[detail_template];
 return {company_id,detail_template,endpoint,board_url:endpoint,id:company_id,allowed_hosts:[new URL(endpoint).hostname]};
}
const tasks='Du erstellst Inhalte für Website, Social Media und Newsletter und analysierst ihre Wirkung.';
const profile='Du verfügst über berufliche Erfahrung im Marketing und arbeitest gerne im Team.';
const canonical=url=>'<link rel="canonical" href="'+url+'">';
test('VOLLMER: nested slugs and advertised totals, discovery only until applications are confirmed',async()=>{
 const s=local('vollmer-list');
 const body=canonical(s.endpoint)+'1 aktuelle Stellenangebote <a href="/de/unternehmen/karriere/stellenangebote/manager-m/w/d" class="job">'+
  '<div class="job__subtitle text--s"> STANDORT: BIBERACH/ RIß </div><div class="job__title text--l">CRM Manager</div></a></html>';
 const out=await fetchUlm(s,{}, {body});
 assert.equal(out.jobs.length,1);
 assert.equal(normalizeJob(out.jobs[0],s).classification.decision,'review');
 assert.throws(()=>parseUlmList(body.replace('1 aktuelle','2 aktuelle'),s));
 assert.throws(()=>parseUlmList(body.replace('STANDORT','BÜRO'),s));
});

test('Sparkasse Ulm checks employer, title, count, actual posting identifier and local workplace',()=>{
 const s=local('sparkasse-ulm'),title='CRM Manager (m/w/d)';
 const html='1 aktuelle Jobangebote <a class="ausschreibung-container" href="https://jobs.guidecom.de/jobportal/sparkasse-ulm/viewAusschreibung/2026-001.html" aria-label="'+title+'">'+
   '<standort class="tag">Ulm</standort><span>'+title+'</span><span>Sparkasse Ulm</span></a></html>';
 const [r]=parseUlmList(html,s);
 const detail='<h1>'+title+'</h1><input value="2026-001">Machen Sie mit uns das Beste wahr! '+tasks+' Das zeichnet Sie aus '+profile+
  ' Weil’s um mehr als Geld geht Standort: Musterstr. 1, 89073 Ulm Jetzt bewerben Sparkasse Ulm</html>';
 assert.equal(parseUlmDetail(detail,r,s).locations[0].city,'Ulm');
 assert.throws(()=>parseUlmList(html.replace('Sparkasse Ulm','Sparkasse Test'),s));
 assert.throws(()=>parseUlmList(html.replace('1 aktuelle','2 aktuelle'),s));
 assert.throws(()=>parseUlmDetail(detail.replace('2026-001','2026-002'),r,s));
 assert.throws(()=>parseUlmDetail(detail.replace('89073 Ulm','89073'),r,s));
});

test('Settele Neu-Ulm checks both apprenticeship and job links, excludes contact and benefits',()=>{
 const s=local('settele-list');
 const html=canonical(s.endpoint)+'Offene Stellen <h3 class="h5 card-title">SEO Manager</h3>'+
   '<a href="/blog/stellenanzeigen-4/seo-91">Zur Stellenanzeige</a><h3 class="h5 card-title">Azubi</h3>'+
   '<a href="/blog/stellenanzeigen-4/azubi-92">Zur Ausbildung</a>Fragen beantworten wir Ihnen gerne</html>';
 const [r,azubi]=parseUlmList(html,s);
 assert.equal(azubi.id,'92');
 const detail=canonical(r.url)+'<title>SEO Manager in Neu-Ulm | Auto- und Motorradhaus Settele</title>'+
  '<h1 data-blog-id="91">SEO Manager</h1>Ihre Aufgaben '+tasks+' Ihr Profil '+profile+
  ' Wir bieten GA4 Bewerbung mit Lebenslauf per E-Mail an <a href="mailto:test@example.org">E-Mail</a></html>';
 const row=parseUlmDetail(detail,r,s);
 assert.equal(row.locations[0].city,'Neu-Ulm');
 assert.doesNotMatch(row.description,/GA4|example\.org/);
 assert.throws(()=>parseUlmDetail(detail.replace('data-blog-id="91"','data-blog-id="42"'),r,s));
 assert.throws(()=>parseUlmList(html.replace('azubi-92','azubi-91'),s));
});

test('Metzler migration preserves historical ID and links to the real job section',()=>{
 const endpoint='https://metzlergmbh.de/jobs';
 const s={company_id:'metzler',id:'metzler-commerce',endpoint,board_url:endpoint,ats:'regional-commerce',allow_source_sections:true,allowed_hosts:['metzlergmbh.de']};
 const item=(id,title)=>'<details class="mz-job" id="'+id+'"><span class="mz-job__title">'+title+'</span>'+
   '<span class="mz-job__meta">Teilzeit · Reutlingen – Deutschland</span><div class="mz-job__body">'+
   'Ihre Aufgaben '+tasks+' Das bieten wir GA4 Ihr Profil '+profile+' <a class="btn btn-primary" href="mailto:job@example.org">Jetzt per E-Mail bewerben</a></div></details>';
 const h=canonical(endpoint)+'Online bewerben und mit Metzler '+item('werkstudent-content','Werkstudent*in für Content Erstellung / Optimierung (m/w/d)')+item('initiativbewerbung','Initiativbewerbung')+'</html>';
 const r=normalizeJob(parseMetzlerInline(h,s)[0],s);
 assert.equal(r.source_job_id,'c3d991cb91a31a1c');
 assert.equal(r.source_url,endpoint+'#werkstudent-content');
 assert.equal(r.employment_type,'Werkstudent');
 assert.throws(()=>parseMetzlerInline(h.replace('Reutlingen','Stuttgart'),s));
 assert.throws(()=>parseMetzlerInline(h.replace('Jetzt per E-Mail bewerben','Archiv'),s));
});

test('Clesana uses only stated German office and editorial channels from role sections',()=>{
 const s={board_url:'https://clesanaag.jobs.personio.com/',detail_template:'clesana-html',company_id:'clesana',id:'clesana-direct'};
 const r={id:'9',title:'Werkstudent Content & PR',url:s.board_url+'job/9'};
 const h=canonical(r.url)+'<h1 class="job-position-title">'+r.title+'</h1><a href="/job/9/apply">Jetzt</a><script type="application/ld+json">'+JSON.stringify({
  '@type':'JobPosting',title:r.title,hiringOrganization:{name:'Clesana'},identifier:{value:'9-123'},
  jobLocation:{address:{addressLocality:'München',addressCountry:'DE'}},
  description:'Was es anzupacken gilt. '+tasks+' Das bringst du mit. '+profile+' Das erwartet dich. SEO'
 })+'</script>';
 const n=normalizeJob(parsePersonioDetail(h,r,s),s);
 assert.equal(n.locations[0].city,'München');
 assert.equal(n.classification.decision,'publish');
 assert.equal(n.employment_type,'Werkstudent');
 assert.ok(!n.tags.includes('SEO'));
 assert.notEqual(classify(r.title,'Deine Aufgaben:\nInterne Kommunikation').decision,'publish');
 assert.throws(()=>parsePersonioDetail(h.replace('Clesana','Andere'),r,s));
 assert.throws(()=>parsePersonioDetail(h.replace('Das bringst du mit.','Andere'),r,s));
});

test('Combined reviewed Personio section is extracted once, without company copy',()=>{
 const s={board_url:'https://example.jobs.personio.de/',role_sections:{1:{tasks:'Deine Rolle',profile:'Deine Rolle'}}};
 const xml='<workzag-jobs><position><id>1</id><name>Marketing Analyst</name><jobDescription><name>Deine Rolle</name><value>Tracking mit GA4</value></jobDescription>'+
   '<jobDescription><name>Benefits</name><value>SEO</value></jobDescription></position></workzag-jobs>';
 const [r]=parsePersonio(xml,s);
 assert.equal(r.description,'Deine Aufgaben:\nTracking mit GA4');
 assert.throws(()=>parsePersonio(xml.replace('Benefits','Deine Rolle'),s));
});
