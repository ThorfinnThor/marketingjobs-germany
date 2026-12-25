import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';

const root='https://example.org/karriere';
const s={endpoint:root,board_url:root,ats:'native-approved',focus_fulltime:true,
  id:'careers',company_id:'beyond-products',allowed_hosts:['example.org'],detail_template:'south-acquisition'};
const load=(list,detail,source=s)=>fetchBoard(source,{get:async u=>({body:u===root?list:detail})});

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
