import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {inLocalRegion} from '../src/lib/search.js';
import {parsePersonioDetail} from '../src/ingest/adapters/personio-html.js';

const root='https://example.org/karriere';
const s={endpoint:root,board_url:root,ats:'native-approved',focus_fulltime:true,
  id:'careers',company_id:'beyond-products',allowed_hosts:['example.org'],detail_template:'south-acquisition'};
const load=(list,detail,source=s)=>fetchBoard(source,{get:async u=>({body:u===root?list:detail})});

test('Waghäusel: reconcile two office addresses only for the verified municipality and postcode',()=>{
  const source={...s,company_id:'lebenskraftpur',ats:'personio-html'};
  const raw={id:'2575164',title:'Senior Performance Marketing Manager',url:'https://lebenskraftpur.jobs.personio.com/job/2575164'};
  const address={addressLocality:'Waghäusel',postalCode:'68753',addressCountry:'DE'};
  const data={'@type':'JobPosting',title:raw.title,identifier:{value:'2575164-439598'},hiringOrganization:{name:'Lebenskraftpur GmbH'},description:'Deine Aufgaben Du verantwortest bezahlte Kampagnen für SEA und Paid Social. Dein Profil',employmentType:['FULL_TIME'],jobLocation:[{address},{address:{...address,addressRegion:'Brandenburg'}}]};
  const html='<script type="application/ld+json">'+JSON.stringify(data)+'</script> Hybrid, Waghäusel Vollzeit Festanstellung <a href="/job/2575164/apply">Bewerben</a>';
  const n=normalizeJob(parsePersonioDetail(html,raw,source),source);
  assert.deepEqual(n.locations.map(l=>l.region),['Baden-Württemberg']);
  assert.equal(n.remote_type,'Hybrid');
  assert.throws(()=>parsePersonioDetail(html.replace('68753','10115'),raw,source),/Standort/);
  assert.throws(()=>parsePersonioDetail(html.replace('Vollzeit','Teilzeit'),raw,source),/Standort/);
});

test('Schönebach: match municipal address and German deadline for the combined CRM role',async()=>{
  const source={...s,company_id:'welzhofer'};
  const title='Kundenservice & CRM im E-Commerce';
  const list='Aktuelle Stellenangebote <a href="/jobs/e-commerce-crm-manager">'+title+'</a> Jobs bei Welzhofer</html>';
  const data={'@type':'JobPosting',title,url:'https://example.org/jobs/e-commerce-crm-manager',directApply:true,employmentType:['FULL_TIME'],jobLocation:{address:{addressLocality:'Ziemetshausen',postalCode:'86473',addressCountry:'DE'}},hiringOrganization:{name:'Welzhofer GmbH'},validThrough:'2031-12-31T23:59'};
  const job='<h1>'+title+'</h1> 86473 Schönebach (Landkreis Günzburg) · Vollzeit · Vor Ort mit 1 bis 2 Homeoffice-Tagen Kundenbindung: Newsletter, WhatsApp und Kampagnen mit Brevo. Automatische E-Mails So arbeiten wir zusammen Jetzt per E-Mail bewerben <script type="application/ld+json">'+JSON.stringify(data)+'</script></html>';
  const n=normalizeJob((await load(list,job,source)).jobs[0],source);
  assert.equal(n.valid_through,'2031-12-31T22:59:59.999Z');
  assert.equal(n.category,'crm-lifecycle');
  assert.equal(n.locations[0].city,'Ziemetshausen');
  assert.ok(inLocalRegion(n));
  await assert.rejects(load(list,job.replace('Ziemetshausen','Ulm'),source),/Welzhofer/);
  await assert.rejects(load(list,job.replace('Jetzt per E-Mail bewerben',''),source),/Bewerbungsoption/);
});

test('Holzgünz: a navigation link alone cannot establish an active vacancy',async()=>{
  const source={...s,company_id:'huebner-lee'};
  const nav='Karriere bei HÜBNER-LEE <a href="/digitales-marketing-management.html">Digitales Marketing-Management</a>';
  const list=nav+' Aktuelle Stellenausschreibung: Digital Marketing Manager</html>';
  const job='<h1>Digital Marketing Manager</h1> Vollzeit Standort: Holzgünz bei Memmingen Vollzeit Digitales Marketing SEO & SEM / Performance Marketing Google Ads Marketing Automation Marketing-Management & Team-Assistenz <a href="mailto:bewerbung@huebner-lee.de">Kontakt</a></html>';
  const n=normalizeJob((await load(list,job,source)).jobs[0],source);
  assert.ok(inLocalRegion(n));
  assert.equal(n.locations[0].city,'Holzgünz');
  assert.equal((await load(nav+'</html>',null,source)).jobs.length,0);
  await assert.rejects(load(list,job.replace('Memmingen Vollzeit','Memmingen Teilzeit'),source),/HÜBNER/);
});

test('Ravensburg: exact open role, application form and on-page hours required',async()=>{
  const listing='Offene Stellen am Standort Ravensburg <a href="/karriere/performance-marketing-manager">Performance Marketing Manager (m/w/d) Vertrieb Vollzeit</a></html>';
  const job='<h1>Performance Marketing Manager</h1> Anstellung Vollzeit, unbefristet Standort Ravensburg Deine Aufgaben Du planst Werbung auf Google Ads. Dein Profil <form>Jetzt bewerben</form></html>';
  const [j]=(await load(listing,job)).jobs;
  const n=normalizeJob(j,s);
  assert.equal(n.locations[0].city,'Ravensburg');
  assert.equal(n.category,'performance-marketing');
  assert.deepEqual((await load(listing,job.replace('Jetzt bewerben','Stelle bereits vergeben'))).closed_ids,['performance']);
  await assert.rejects(load(listing,job.replace('Vollzeit','Teilzeit')),/Arbeitszeit/);
  await assert.rejects(load(listing.replace('/karriere/','https://other.example/'),job),/Stellenlink/);
  assert.equal((await load('Offene Stellen am Standort Ravensburg </html>',job)).jobs.length,0);
});

test('Lang: two distinct full-time assignments on one careers list',async()=>{
  const source={...s,company_id:'feed-75c2585bb415e951'};
  const roles=[['performance-marketer--in','Performance Marketer','SEA'],['e-mail-marketing-manager-in','E-Mail Marketing Manager','E-Mail-Marketing']];
  const list='Karriere bei Lang Consulting Freiburg im Breisgau '+roles.map(([id,title])=>'<a href="/karriere/'+id+'-vollzeit-m-w-d">'+title+'</a>').join('')+'</html>';
  const result=await fetchBoard(source,{get:async u=>{
    if(u===root)return {body:list};
    const [,title,kind]=roles.find(([id])=>u.includes(id));
    return {body:'Freiburg im Breisgau, Deutschland <h1>'+title+' Vollzeit</h1> Arbeitszeit: Vollzeit Jobbeschreibung Deine Aufgabenbereiche: Du steuerst Kampagnen für '+kind+' Wir bieten: <a href="/bewerbungsformular">Jetzt bewerben</a></html>'};
  }});
  assert.deepEqual(result.jobs.map(j=>normalizeJob(j,source).category),['performance-marketing','email-automation']);
});

test('Growsta: DACH remote requires explicit German applicant eligibility',async()=>{
  const source={...s,company_id:'growsta'};
  const list='Karriere bei Growsta – Diese Rollen sind offen <a href="/karriere/senior-sea-manager/">Senior SEA Manager</a></html>';
  const detail='<h1>Senior SEA Manager</h1> Anstellung Vollzeit Ort Remote (DACH) Deine Mission Du steuerst Kampagnen für Google Ads. Das bringst du mit <form>Jetzt bewerben</form>'+
    '<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',title:'Senior SEA Manager',url:root+'/senior-sea-manager/',hiringOrganization:{name:'Growsta'},jobLocationType:'TELECOMMUTE',employmentType:'FULL_TIME',applicantLocationRequirements:[{'@type':'Country',name:'DE'}]})+'</script></html>';
  const n=normalizeJob((await load(list,detail,source)).jobs[0],source);
  assert.equal(n.classification.decision,'publish');
  assert.equal(n.locations[0].city,null);
  assert.equal(n.remote_type,'Remote');
  await assert.rejects(load(list,detail.replace('"DE"','"AT"'),source),/Deutschland/);
});

test('Everlast: remote vacancy must match current card and published ID, never assign HQ',async()=>{
  const source={...s,company_id:'everlast-consulting',location_evidence:[{job_id:'1506500',label:'Remote',country:'DE',verified_at:'2026-12-25',evidence_url:'https://example.org/job/1506500'}]};
  const card='Karriere bei Everlast Consulting <script>{"title":"Performance Marketing Manager","slug":"performance-marketer-v2","type":"Vollzeit","location":"Remote","tags":[]}</script></html>';
  const page='<title>Performance Marketing Manager (m/w/d) | 100 % Remote | Vollzeit</title> JETZT BEWERBEN <script>{"slug":"performance-marketer-v2","personioPositionIds":[1506500],"tags":["Meta Ads","Google Ads","Performance"]}</script></html>';
  const n=normalizeJob((await load(card,page,source)).jobs[0],source);
  assert.equal(n.remote_type,'Remote');
  assert.deepEqual(n.eligible_countries,['DE']);
  assert.equal(n.locations[0].city,null);
  await assert.rejects(load(card,page.replace('1506500','123'),source),/Stellenkennung/);
  await assert.rejects(load(card.replace('Vollzeit','Teilzeit'),page,source),/Zeit/);
});

test('LEVIAPAY: Stuttgart und remote sind beide explizit ausgeschrieben',async()=>{
  const source={...s,company_id:'leviapay'};
  const list='Karriere bei LEVIAPAY <a href="/karriere/growth-marketing-manager">Growth Marketing Manager (m/w/d)</a> Marketing Standort: Remote / Stuttgart Anstellung: Vollzeit Stelle ansehen</html>';
  const detail='<h1>Growth Marketing Manager (m/w/d)</h1> Bereich Marketing Standort Remote / Stuttgart Anstellung Vollzeit '+
    '<a href="mailto:kontakt@leviapay.com?subject=Bewerbung">Jetzt bewerben</a>'+
    '<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',title:'Growth Marketing Manager',url:root+'/growth-marketing-manager',hiringOrganization:{name:'LEVIAPAY'},employmentType:'FULL_TIME',jobLocationType:'TELECOMMUTE',jobLocation:{address:{addressLocality:'Stuttgart',addressCountry:'DE'}},description:'Du steuerst Paid- und Organic-Kampagnen.'})+'</script></html>';
  const n=normalizeJob((await load(list,detail,source)).jobs[0],source);
  assert.equal(n.remote_type,'Remote');
  assert.equal(n.locations[0].city,'Stuttgart');
  assert.equal(n.category,'growth-marketing');
  assert.equal(n.classification.decision,'publish');
  await assert.rejects(load(list.replace('Vollzeit','Teilzeit'),detail,source),/LEVIAPAY/);
});

test('WIRDUZEN: office and hours agree with structured posting',async()=>{
  const source={...s,company_id:'wirduzen'};
  const list='WIRDUZEN <a href="/karriere/performance-marketing/">Performance Marketing Manager (w/m/d) Gößweinstein & remote Vollzeit</a></html>';
  const detail='<h1>Performance Marketing Manager</h1> Gößweinstein & remote Vollzeit Start Jetzt bewerben'+
    '<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',title:'Performance Marketing Manager',url:root+'/performance-marketing/',hiringOrganization:{name:'WIRDUZEN.DIGITAL GmbH'},employmentType:['FULL_TIME'],jobLocation:{address:{addressLocality:'Gößweinstein',addressCountry:'DE'}},description:'Du steuerst Kampagnen für Industriekunden.'})+'</script></html>';
  assert.equal(normalizeJob((await load(list,detail,source)).jobs[0],source).locations[0].city,'Gößweinstein');
  await assert.rejects(load(list,detail.replace('Vollzeit','Teilzeit'),source),/WIRDUZEN/);
});

test('Moby Digg: only use hours, contact and tasks inside the matching block',async()=>{
  const source={...s,id:'moby-digg-direct'};
  const list='Moby Digg <details>Design Vollzeit (40 Std./Woche) · München</details><details>Senior B2B Performance Marketing Manager Vollzeit (40 Std./Woche) · München Deine Aufgaben Kampagnen für LinkedIn und Meta-Ads steuern. Dein Profil <a href="mailto:job@mobydigg.de">Jetzt bewerben</a></details></html>';
  assert.equal((await load(list,null,source)).jobs.length,1);
  assert.equal((await load(list.replace('Senior B2B','Junior'),null,source)).jobs.length,0);
  await assert.rejects(load(list.replace('Manager Vollzeit','Manager Teilzeit'),null,source),/Arbeitszeit/);
});

test('Heidelberg: reject conflicts between Growth listing and structured address',async()=>{
  const source={...s,company_id:'dcyphr'};
  const list='Offene Stellen bei dcyphr <a href="/stelle-growth-marketing.html">Growth Marketing Manager – Paid Acquisition (m/w/d) Vollzeit Heidelberg, hybrid</a></html>';
  const data={'@type':'JobPosting',title:'Growth Marketing Manager – Paid Acquisition',url:'https://example.org/stelle-growth-marketing.html',employmentType:'FULL_TIME',jobLocation:{address:{addressLocality:'Heidelberg',addressCountry:'DE'}},hiringOrganization:{name:'dcyphr.® GmbH'}};
  const detail='<h1>'+data.title+'</h1> Vollzeit Heidelberg, hybrid Deine Mission Du entwickelst bezahlte Werbekampagnen. Das bringst Du mit Jetzt bewerben <script type="application/ld+json">'+JSON.stringify(data)+'</script></html>';
  assert.equal((await load(list,detail,source)).jobs[0].remote_type,'Hybrid');
  await assert.rejects(load(list,detail.replace('"DE"','"AT"'),source),/Arbeitszeit/);
});

test('S&P: a DACH role requires an explicit DE applicant location and closing date',async()=>{
  const source={...s,company_id:'sp-consulting'};
  const list='Karriere bei Jonas Strambach <a href="/karriere/fullstack-performance-marketer/">Fullstack Performance Marketer Remote · DACH Vollzeit</a></html>';
  const data={'@context':'https://schema.org','@type':'JobPosting',title:'Fullstack Performance Marketer (m/w/d)',url:'https://jonas-strambach.de/karriere/fullstack-performance-marketer/',employmentType:'FULL_TIME',jobLocationType:'TELECOMMUTE',applicantLocationRequirements:{name:'DE'},validThrough:'2031-01-15',hiringOrganization:{name:'Jonas Strambach'},skills:'Steuerung von Meta Ads und Google Ads'};
  const detail='<h1>'+data.title+'</h1> Ort Remote · DACH Arbeitszeit Vollzeit Meta Ads UND Google Ads Jetzt bewerben <script>self.__next_f.push('+JSON.stringify([1,JSON.stringify(data)])+')</script></html>';
  assert.equal((await load(list,detail,source)).jobs[0].remote_type,'Remote');
  await assert.rejects(load(list,detail.replace('DE','CH'),source),/Stellenfrist/);
  await assert.rejects(load(list,detail.replace('2031-01-15',''),source),/Stellenfrist/);
});
