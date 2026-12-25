import test from 'node:test';
import assert from 'node:assert/strict';
import {mediaCards,mediaJob,fetchMediaJobs} from '../src/ingest/adapters/media-jobs.js';
import {dedupeJobs} from '../src/lib/normalize.js';
test('Deep Media: use role-specific cities and replace a single-city partner copy only where they overlap',()=>{
 const s={...source('deep-media','https://www.deepmedia.de/karriere/'),company_id:'feed-7fe615fb8ba4e1fb'};
 const title='(Junior) Online Marketing Manager:in',url='https://www.deepmedia.de/jobs/young-professionals/junior-online-marketing-managerin/';
 const board=shell('Offene Stellen | Karriere bei Deep Media',s.endpoint,'<a class="title" href="'+url+'">'+title+'</a><div class="post-footer">'+
    '<div class="cats">Professionals</div><div class="tags">Hamburg / Köln / München</div></div>');
 const [card]=mediaCards(board,s);
 const page=shell(title,url,'<h1>'+title+'</h1>Unser Büro in Stuttgart. Was sind deine Aufgaben? '+
   'Entwicklung und Optimierung digitaler Werbekampagnen. Was sind deine Benefits? Möglichkeit für Homeoffice SQL '+
   'Was bringst du idealerweise mit? Du hast Erfahrung mit der Planung redaktioneller Inhalte. Wie arbeiten wir? '+
   'Anfragen an unser People & Culture Team <a href="mailto:jobs@deepmedia.de">Bewerbung</a>');
 const job=mediaJob(page,card,s);
 assert.deepEqual(job.locations.map(l=>l.city),['Hamburg','Köln','München']);
 assert.doesNotMatch(job.description,/SQL/);
 const direct={...job,company_id:s.company_id,source_url:url};
 const partner={...direct,id:'other',source_type:'partner-feed',source_url:'https://example.org/job',title:'(Junior) Online Marketing Manager (all genders)'};
 assert.equal(dedupeJobs([{...partner,locations:[job.locations[0]]},direct]).length,1);
 assert.equal(dedupeJobs([{...partner,locations:[{city:'Stuttgart',country:'DE'}]},direct]).length,2);
 assert.throws(()=>mediaCards(board.replace('class="tags"','class="other"'),s));
});

const source=(key,url)=>({board_url:url,endpoint:url,company_id:key,board_identifier:key,allowed_hosts:[new URL(url).hostname]});
const shell=(title,url,body)=>'<title>'+title+'</title><link rel="canonical" href="'+url+'">'+body+'</html>';
test('mso digital: two listings with identical role and locations count once',async()=>{
 const s=source('mso-digital','https://www.mso-digital.de/karriere/jobs/');
 const title='Paid Advertising Manager (m/w/d)',base='https://www.mso-digital.de/jobs/paid-advertising-manager-m-w-d';
 const board=shell('Online Marketing Jobs – Wir suchen Dich! | mso digital',s.endpoint,[base+'/',base+'-2/'].map(u=>'<a href="'+u+'">'+title+'</a>').join(''));
 const render=url=>shell(title,url,'Wir suchen am Standort Osnabrück oder Hamburg in Vollzeit eine:n <h1>'+title+'</h1>'+
   ' · Hamburg · Osnabrück · Hybrides Arbeiten möglich So bringst Du Dich ein: Du steuerst die Google Ads Kampagnen und das Budget. '+
   'Das bringst Du mit: Erfahrung mit großen internationalen Kampagnen. Das bieten wir Dir: SQL '+
   '<a href="https://noz.onlyfy.jobs/application/apply/abc123">Jetzt bewerben</a>');
 const result=await fetchMediaJobs(s,{get:async u=>({body:render(u)})},{body:board},async()=>{});
 assert.equal(result.raw_count,2);
 assert.equal(dedupeJobs(result.jobs.map(j=>({...j,source_url:j.url,company_id:s.company_id}))).length,1);
 const card=mediaCards(board,s)[0];
 assert.throws(()=>mediaJob(render(card.url).replace('onlyfy.jobs','example.org'),card,s));
});
test('INNOIT ignores repeated image links and checks the vacancy, address and application',async()=>{
 const s=source('innoit','https://www.weareinnoit.com/jobs');
 const id='online-performance-marketer',url='https://www.weareinnoit.com/stellenausschreibung-'+id;
 const page=shell('INNOIT Jobs',s.endpoint,('<a href="'+url+'">Job</a>').repeat(3)+'<a href="/stellenausschreibung-designer">Designer</a>');
 const list=mediaCards(page,s);
 assert.equal(list.length,2);
 const detail=shell('Online Performance Marketer/-in (m/w/d) | Job Augsburg',url,
   '<h1>ONLINE PERFORMANCE MARKETER (M/W/D)</h1><a href="mailto:jobs@weareinnoit.com">Bewerbung</a> im Herzen von Augsburg '+
   'Deine Aufgaben bei INNOIT: Du betreust Google Ads Kampagnen und misst ihren Erfolg. Dein Profil: '+
   'Erfahrung in der Optimierung der Werbekan&auml;le. Was wir dir bei INNOIT bieten: SQL');
 const requested=[];
 const result=await fetchMediaJobs(s,{get:async target=>{requested.push(target);return {body:detail}}},{body:page},async()=>{});
 assert.deepEqual(requested,[url]);
 assert.equal(result.raw_count,2);
 assert.equal(result.jobs[0].locations[0].city,'Augsburg');
 assert.match(result.jobs[0].description,/Werbekanäle/);
 assert.doesNotMatch(result.jobs[0].description,/SQL/);
 for(const label of ['im Herzen von Augsburg','Dein Profil:',url,'mailto:','</html>'])assert.throws(()=>mediaJob(detail.replace(label,'x'),list[0],s));
 assert.throws(()=>mediaCards(page.replace('</html>','<a rel="next">weiter</a></html>'),s));
 assert.throws(()=>mediaCards(page,{...s,company_id:'different'}));
});
test('BMS: one publication for München and Straubing, matched to a specific collection item',()=>{
 const s=source('bms-digital','https://bms-digital.de/karriere');
 const head='<html data-wf-domain="bms-digital.de" data-wf-site="69b83d34d394b58f2a722f17" ';
 const id='social-media-manager-m-w-d';
 const [card]=mediaCards(head+'data-wf-page="69c408c1e329eb6c6595941d"><title>Karriere bei Bayerische Marketing Schmiede</title>'+
    '<a href="/stellenangebote/'+id+'">Job ansehen</a></html>',s);
 const detail=head+'data-wf-item-slug="'+id+'"><h1>Social Media Manager (m/w/d)</h1>München oder Straubing Vollzeit '+
   '<a href="mailto:test@bms-digital.de?subject=Bewerbung">Jetzt bewerben</a>'+
   'Aufgabenbereiche: Du bist für die redaktionelle Planung der Social-Media-Inhalte verantwortlich. Wir bieten: SQL '+
   'Stellenanforderungen: Du hast Erfahrung mit der Planung redaktioneller Inhalte. Werde Teil unseres Teams!</html>';
 const row=mediaJob(detail,card,s);
 assert.deepEqual(row.locations.map(l=>l.city),['München','Straubing']);
 assert.doesNotMatch(row.description,/SQL/);
 assert.throws(()=>mediaJob(detail.replace(id,'different'),card,s));
 assert.throws(()=>mediaJob(detail.replace('München','Berlin'),card,s));
});
test('SPCTR requires matching schema and detail and preserves a real deadline',()=>{
 const s={...source('spctr','https://spctr.agency/karriere/'),company_id:'feed-6d31659ae5e7870b'};
 const [card]=mediaCards(shell('Karriere bei SPCTR.',s.endpoint,'<a href="/karriere/account-manager-performance-marketing/">Offen</a>'),s);
 const title='Account Manager Performance Marketing (m/w/d)';
 const schema={'@type':'JobPosting',title,employmentType:'FULL_TIME',jobLocation:{address:{addressLocality:'Köln'}},
   datePosted:'2026-03-01',validThrough:'2026-04-30',hiringOrganization:{name:'SPCTR. GmbH'}};
 const detail=shell(title,card.url,'<script type="application/ld+json">'+JSON.stringify(schema)+'</script><h1>'+title+'.</h1>'+
   'Arbeitsort Köln, hybrid. Remote möglich <a href="mailto:jobs@spctr.agency">Bewerben</a> Deine Aufgaben . '+
   'Du verantwortest die Konzeption von Kampagnen. Was du mitbringst . Mehrjährige Erfahrung im Digital Marketing. Was wir bieten .');
 assert.equal(mediaJob(detail,card,s).valid_through,schema.validThrough);
 assert.throws(()=>mediaJob(detail.replace('Köln','Hamburg'),card,s));
 assert.throws(()=>mediaJob(detail.replace('SPCTR. GmbH','Other'),card,s));
});
