import test from 'node:test';
import assert from 'node:assert/strict';
import {mediaCards,mediaJob,fetchMediaJobs} from '../src/ingest/adapters/media-jobs.js';

const source=(key,url)=>({board_url:url,endpoint:url,company_id:key,board_identifier:key,allowed_hosts:[new URL(url).hostname]});
const shell=(title,url,body)=>'<title>'+title+'</title><link rel="canonical" href="'+url+'">'+body+'</html>';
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
