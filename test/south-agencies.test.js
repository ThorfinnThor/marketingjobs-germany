import test from 'node:test';
import assert from 'node:assert/strict';
import {southAgencyCards,southAgencyJob,fetchSouthAgency,karlsruheJobs} from '../src/ingest/adapters/south-agencies.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';

const endpoint='https://www.analyticaa.com/online-marketing-karriere/';
test('Bayerwaldzahn verifies the Tittling workplace and excludes other practice locations and benefits',()=>{
 const board='https://bayerwaldzahn-mvz.de/karriere/stellenangebote/',url='https://bayerwaldzahn-mvz.de/job/beispiel/';
 const s={company_id:'bayerwaldzahn',id:'bayerwaldzahn',endpoint:board,board_url:board},title='Social Media & Online Marketing Manager (m/w/d)';
 const card='<h5><a href="'+url+'" id="job-title-123" target="_self"><span>'+title+'</span></a></h5>';
 const list='<title>Jobs bei Bayerwaldzahn</title>'+card+'</html>';
 const [row]=southAgencyCards(list,s);
 const job={'@type':'JobPosting',title,hiringOrganization:{name:'Bayerwaldzahn MVZ GmbH'},employmentType:['FULL_TIME'],
   jobLocation:{address:{addressLocality:'Tittling',addressCountry:'Deutschland',addressRegion:'Bayern',postalCode:'94104'}},datePosted:'2026-04-28'};
 const html='<link rel="canonical" href="'+url+'"><script type="application/ld+json">'+JSON.stringify(job)+'</script>'+
   'Stellenbezeichnung '+title+' Beschreibung Dein Profil: Erfahrung in der Konzeption kreativer Formate und im Reporting '+
   'Deine Aufgaben: Erstelle Kampagnen für Social Ads und Inhalte für die Kanäle der Praxis '+
   'Gute Gründe, warum Du bei Bayerwaldzahn arbeiten solltest! SQL Tittling, Bayern, 94104, Deutschland Arbeitspensum Vollzeit '+
   'Jetzt bewerben <form id="jobs-modal-form" method="post">Weitere Standorte München</form></html>';
 const n=normalizeJob(southAgencyJob(html,row,s),s);
 assert.deepEqual(n.locations.map(l=>[l.city,l.region]),[['Tittling','Bayern']]);
 assert.ok(!n.tags.includes('SQL'));
 for(const part of ['94104','Tittling','jobs-modal-form','Stellenbezeichnung','Deine Aufgaben:','FULL_TIME'])
   assert.throws(()=>southAgencyJob(html.replace(part,'changed'),row,s));
});
test('Karlsruhe ties a remote option, city and Meta skills to the exact open role',()=>{
 const board='https://we-make-marketing.com/karriere',title='Social Media Advertising Manager';
 const s={company_id:'we-make-marketing',id:'wmm',board_url:board,endpoint:board,allow_source_sections:true};
 const html='<link rel="canonical" href="'+board+'"><h2>Offene Stellen</h2><details class="wk-job" id="social-media-advertising-manager">'+
   '<span class="wk-job-title block">'+title+' (m/w/d)</span> Vollzeit oder Teilzeit · Remote möglich SQL '+
   'Was Du bei uns machst Du erstellst Kampagnen im Meta Werbeanzeigenmanager und prüfst das Tracking. '+
   'Was Du mitbringst Erfahrung in der Kampagnenplanung Gehalt nach Qualifikation Arbeitsort Remote oder im Büro in Karlsruhe Start Ab sofort '+
   '<a href="#bewerbung" data-wk-job="'+title+'">Bewerben</a></details>'+
   '<div id="bewerbung" data-input="Stelle" data-value="'+title+'"></div></html>';
 const [row]=karlsruheJobs(html,s);
 const n=normalizeJob(row,s);
 assert.equal(n.category,'paid-social');
 assert.equal(n.locations[0].city,'Karlsruhe');
 assert.equal(n.remote_type,'Remote');
 assert.equal(n.source_section,'social-media-advertising-manager');
 assert.ok(n.tags.includes('Meta Ads')&&!n.tags.includes('SQL'));
 for(const part of ['data-input','Büro in Karlsruhe','Was Du mitbringst','id="bewerbung"','</details>','Remote möglich'])
   assert.throws(()=>karlsruheJobs(html.replace(part,'changed'),s));
});
test('The Boutique Agency requires a visible role with location and an application link, excluding speculative applications',async()=>{
 const board='https://www.the-boutique-agency.de/de/karriere',title='Trainee SEO &amp; GEO',slug='seo-geo-trainee';
 const s={company_id:'boutique-agency',board_url:board,endpoint:board,allowed_hosts:['www.the-boutique-agency.de']};
 const link=(id,text)=>'<a href="/de/karriere/stellenangebote/'+id+'" class="level-3 "> · '+text+'</a>';
 const body='<title>The Boutique Agency</title>'+link(slug,title)+link('initiativbewerbung-online-marketing','Initiativbewerbung Online Marketing')+'</html>';
 const [card]=southAgencyCards(body,s);
 const detail='<link rel="canonical" href="'+board+'/stellenangebote/'+slug+'"><h1>'+title+' (m/w/d)</h1> in München | Vollzeit '+
   'Das erwartet dich in der Rolle: Mit Tools wie SISTRIX optimierst du selbstständig das Ranking für unsere Kunden. '+
   'was wir suchen Das bringst du mit: Freude an der analytischen Arbeit mit Webseiten und der Auswertung von Kampagnen '+
   'WARUM ZU THE BOUTIQUE AGENCY? SQL Jetzt bewerben! <div class="job-apply__button"><a href="mailto:jobs@the-boutique-agency.de?subject=Example">Bewerben</a></div></html>';
 const seen=[];
 const result=await fetchSouthAgency(s,{get:async u=>{seen.push(u);return {body:detail}}},{body},async()=>{});
 assert.deepEqual(seen,[card.url]);assert.equal(result.jobs.length,1);
 assert.doesNotMatch(result.jobs[0].description,/SQL/);
 for(const part of ['mailto:',title,'in München','Das bringst du mit','canonical'])
   assert.throws(()=>southAgencyJob(detail.replace(part,'changed'),card,s));
});
test('IronShark requires active listed role, local posting, period, and application form',()=>{
 const board='https://www.ironshark.de/karriere/',url=board+'online-marketing-managerin-m-w-d/';
 const s={company_id:'ironshark',endpoint:board,board_url:board},title='Online Marketing Manager (m/w/d)';
 const card='<h2 style="font-size: 18px;text-align: center" class="vc_custom_heading">Role</h2> <a class="ubtn-link more" href="'+url+'">Mehr</a>';
 const list='<title>IronShark</title>'+card.replace('Role',title)+'</html>';
 const [row]=southAgencyCards(list,s);
 assert.equal(row.url,url);
 for(const x of [list.replace(url,'https://example.com/role/'),list.replace('18px','8px'),list+card])assert.throws(()=>southAgencyCards(x,s));
 const job={'@type':'JobPosting',title,hiringOrganization:{name:'IronShark GmbH'},employmentType:'FULL_TIME, PART_TIME',
   jobLocation:{address:{addressLocality:'Jena',addressCountry:'DE'}},datePosted:'2026-11-25',validThrough:'2027-06-30'};
 const html='<link rel="canonical" href="'+url+'"><h1>'+title+'</h1><script type="application/ld+json">'+JSON.stringify(job)+'</script>'+
   '<p>Voll- oder Teilzeit Büro in Jena oder Homeoffice Dein Aufgabenbereich bei uns SEO und Kampagnen für unterschiedliche Kunden Das solltest du mitbringen Erfahrung mit Google Analytics Weiterbildungsbudget SQL So sieht der Bewerbungsprozess aus</p>'+
   '<form action="'+new URL(url).pathname+'#wpcf7-test"><input type="file"></form></html>';
 const j=southAgencyJob(html,row,s);
 assert.equal(j.valid_through,'2027-06-30');
 assert.equal(j.employment_type,'Voll- oder Teilzeit');
 assert.equal(j.locations[0].city,'Jena');
 assert.doesNotMatch(j.description,/SQL/);
 for(const part of ['Jena','validThrough','type="file"','Büro in Jena','IronShark GmbH','<h1>','Weiterbildungsbudget'])
   assert.throws(()=>southAgencyJob(html.replace(part,'changed'),row,s));
});
test('OneTwoSocial checks the published list, exact role and Munich job location',()=>{
  const url='https://www.1-2-social.de/jobs/example/',title='Performance Marketing';
  const endpoint='https://www.1-2-social.de/karriere/',s={company_id:'onetwosocial',endpoint,board_url:endpoint};
  const list='<title>OneTwoSocial</title><article class="job type-job status-publish"><a class="darken embed-responsive-item" href="'+url+'"><div class="entry-summary"><h3 class="entry-title">'+title+'<span class="gender">all</span></h3></div></a></article></html>';
  const [card]=southAgencyCards(list,s);
  const detail='<link rel="canonical" href="'+url+'"><h1>Job im Social Media '+title+'</h1>WAS DU BEI UNS MACHST Verantworte den Aufbau von neuen Paid-Social-Kampagnen. WAS DU MITBRINGST Du arbeitest gerne im Team. WAS DICH BEI UNS ERWARTET Bonus. Wir freuen uns auf deine Bewerbung! Standort: München <a href="mailto:working@1-2-social.de">Kontakt</a></html>';
  assert.equal(southAgencyJob(detail,card,s).locations[0].city,'München');
  assert.throws(()=>southAgencyJob(detail.replace('München','Berlin'),card,s));
  assert.throws(()=>southAgencyCards(list.replace('entry-summary','changed'),s));
});
test('YAEZ uses Stuttgart job metadata, checks the hiring organisation and separates benefits',()=>{
  const endpoint='https://yaez.com/jobs',s={company_id:'yaez',endpoint,board_url:endpoint},url=endpoint+'/test',title='Praxissemester Content (Social Media)';
  const [card]=southAgencyCards('<title>Agentur YAEZ</title><a href="'+url+'"><span class="p-t-p1">'+title+'</span></a></html>',s);
  const record={'@type':'JobPosting',title,datePosted:'2026-01-15',hiringOrganization:{name:'YAEZ GmbH'},jobLocation:{address:{addressLocality:'Stuttgart',addressCountry:'DE'}}};
  const h='<link rel="canonical" href="'+url+'"><h1>'+title+'</h1> · Stuttgart Pflichtpraktikum Das sind deine Aufgaben: Erstelle Inhalte und betreue unsere Social Media Kanäle. Das bringst du mit: Freude am kreativen Schreiben. Das bieten wir dir: Bonus. <a href="mailto:jobs@yaez.com">Jetzt bewerben</a><script type="application/ld+json">'+JSON.stringify(record)+'</script></html>';
  const job=southAgencyJob(h,card,s);
  assert.equal(job.employment_type,'Praktikum');
  assert.ok(!job.description.includes('Bonus'));
  assert.throws(()=>southAgencyJob(h.replace('YAEZ GmbH','Other'),card,s));
});
test('Content and general marketing require actual duties, never qualifications alone',()=>{
  const tasks='Aufgabenbereich:\nSocial Media mit Redaktionsplänen, Auswertung der Performance. Abstimmung mit der Performance-Agentur zu CTR und Conversion.';
  for(const name of ['Praktikant Content Creation','Werkstudent Marketing','Videographer & Social Content Producer']){
    assert.equal(classify(name,tasks).decision,'publish');
    assert.notEqual(classify(name,tasks.replace(':\n',':\nOrganisation.\nVoraussetzungen:\n')).decision,'publish');
  }
});
test('Ajaska requires a live Munich card, application and verified hiring company',()=>{
  const endpoint='https://ajaska.de/karriere/',title='Online Marketing Manager (m/w/d)';
  const source={company_id:'ajaska',id:'ajaska-test',board_url:endpoint,endpoint,detail_template:'agency-south',agency_companies:{'Einfach zum Angebot GmbH':'einfach-zum-angebot'}};
  const list='<html><title>Ajaska</title><div class="jobcard__title">'+title+'</div><div class="jobcard__meta"><span class="jobcard__chip is-live">Live</span><span class="jobcard__chip">München</span><span class="jobcard__chip">Vollzeit</span></div></div><div class="jobcard__cta"><a href="/karriere/ads/">Ansehen</a></div></html>';
  const [tile]=southAgencyCards(list,source);
  const html='<html><link rel="canonical" href="'+endpoint+'ads/"><h1>'+title+'</h1>Aktiv · live 📍 München Vollzeit Einfach zum Angebot GmbH Das sind deine Aufgaben Planung und Monitoring von Google Ads Kampagnen. Das erwarten wir von dir Erfahrung im Bereich SEA. Tech-Stack Jetzt bewerben <a href="mailto:jobs@ajaska.de">Bewerbung</a></html>';
  const raw=southAgencyJob(html,tile,source);
  assert.equal(normalizeJob(raw,source).company_id,'einfach-zum-angebot');
  assert.throws(()=>normalizeJob(raw,{...source,company_id:'other'}));
  assert.throws(()=>southAgencyCards(list.replace('Live','Old'),source));
  for(const t of ['Aktiv','mailto','Einfach zum Angebot GmbH','München'])
    assert.throws(()=>southAgencyJob(html.replace(t,'X'),tile,source));
});
const s={company_id:'analyticaa',id:'example',board_url:endpoint,endpoint};
const title='SEA Consultant (m/w/d)',url='https://www.analyticaa.com/sea-consultant-ads/';
const list='<html><title>AnalyticaA Karriere</title><a class="job" href="'+url+'"><span>'+title+'</span></a></html>';
const [card]=southAgencyCards(list,s);
const schema={'@type':'JobPosting',title:'SEA Manager (m/w/d)',hiringOrganization:{name:'AnalyticaA GmbH'},
  datePosted:'2026-10-19',validThrough:'2027-01-30',jobLocation:{address:{addressLocality:'München',addressCountry:'DE'}}};
const html='<html><link rel="canonical" href="'+url+'"><h1>'+title+'</h1>'+
  '<script type="application/ld+json">'+JSON.stringify(schema)+'</script>Jetzt bewerben. Die Aufgaben '+
  'Du entwickelst Paid Search Kampagnen und steuerst Google Ads. Was die Arbeit bei uns ausmacht Freiräume. '+
  'Ideale Voraussetzungen Mehrjährige Erfahrung im SEA. Was für die Arbeit bei uns spricht Social Media</html>';
test('Agency lists must be complete, on the verified domain and free of duplicate cards',()=>{
  assert.equal(card.title,title);
  assert.throws(()=>southAgencyCards(list,{...s,endpoint:'https://example.org/'}));
  for(const changed of [list+list,list+'<a class="job">',list.replace(url,'https://example.org/ads/'),list.replace('AnalyticaA','Other'),list+'<link rel="next">'])
    assert.throws(()=>southAgencyCards(changed,s));
});
test('München SEA listing uses the employer heading, date and duties, excluding benefits',async()=>{
  const seen=[];
  const result=await fetchSouthAgency(s,{get:async u=>{assert.equal(u,url);return {body:html};}},{body:list},(_,u)=>seen.push(u));
  assert.deepEqual(seen,[url]);
  const [job]=result.jobs;
  assert.equal(job.title,title);
  assert.equal(job.locations[0].city,'München');
  assert.match(job.description,/Google Ads/);
  assert.doesNotMatch(job.description,/Social Media/);
  assert.equal(normalizeJob(job,s,'2027-02-01T10:00:00Z').status,'closed');
  for(const token of ['München','Jetzt bewerben','JobPosting','AnalyticaA','canonical','Ideale Voraussetzungen','SEA Manager','2027-01-30'])
    assert.throws(()=>southAgencyJob(html.replace(token,'X'),card,s),token);
});
test('Do not infer a posting date from a Proficio listing without schema',()=>{
  const url='https://proficio.de/karriere/sea/',endpoint='https://proficio.de/karriere/';
  const source={company_id:'proficio',board_url:endpoint,endpoint};
  const page='<html><link rel="canonical" href="'+url+'"><h1>'+title+'</h1>Ort: München. Jetzt bewerben als <a href="mailto:hr@example.org">SEA</a>'+
    'Deine Aufgaben Du optimierst für Kunden regelmäßig die Google Ads Kampagnen. Deine Qualifikationen Erfahrung mit Geboten. Was wir bieten</html>';
  assert.equal(southAgencyJob(page,{title,url,id:'sea'},source).date_posted,null);
  assert.throws(()=>southAgencyJob(page.replace('München','Berlin'),{title,url,id:'sea'},source));
});
