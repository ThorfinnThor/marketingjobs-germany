import test from 'node:test';
import assert from 'node:assert/strict';
import {illerList,illerDetail,estaCards,fetchEsta,reviewList,aplantisList,aplantisDetail,fetchAplantis} from '../src/ingest/adapters/iller-careers.js';
import {HttpClient} from '../src/ingest/http.js';
import {normalizeJob} from '../src/lib/normalize.js';

const make=(company_id,url)=>({id:company_id,company_id,ats:'native-approved',board_url:url,endpoint:url,allowed_hosts:[new URL(url).hostname]});
const shell=(name,body)=>'<html><title>'+name+'</title>'+body+'</html>';
test('Aplantis negotiates HTML, checks exact list membership, place and application, excludes benefits',async()=>{
 const origin='https://aplantis-ingredients.de',path='/pages/marketing-manager-m-w-d';
 const s=make('aplantis',origin+'/pages/karriere');
 const canonical=p=>'<link rel="canonical" href="https://aplantis-ingredients.de'+p+'">';
 const link='<li><a href="'+path+'" title="Marketing Manager (m/w/d)">Marketing Manager (m/w/d)</a></li>';
 const list=canonical('/pages/karriere')+'<p><strong>Wir suchen engagierte Talente für unser Team:</strong></p><ul>'+link+'</ul></html>';
 const body=canonical(path)+'<p>Marketing Manager (m/w/d)</p>Zur Verstärkung unseres Teams in Weilheim suchen wir Sie als Marketing Manager (m/w/d). '+
   'Das erwartet Dich: Du verantwortest E-Mail-Marketing, Kampagnen und SEO. Das bringst Du mit: Erfahrung in der Kampagnenoptimierung. '+
   'Darauf kannst Du Dich freuen: Google Ads Workshops. Neugierig geworden? <a href="mailto:jobs@aplantis-ingredients.de">Kontakt</a></html>';
 const requested=[],checked=[];
 const client=new HttpClient({spacing:0,resolve:async()=>[{address:'1.1.1.1',family:4}],transport:async(u,records,headers)=>{
   requested.push(u.href);
   assert.match(headers.accept,/^text\/html/);
   return {status:200,body:u.href===s.endpoint?list:body,headers:{}};
 }});
 const result=await fetchAplantis(s,client,async(_,u)=>checked.push(u));
 assert.deepEqual(requested,[s.endpoint,origin+path]);
 assert.deepEqual(checked,[origin+path]);
 assert.equal(result.jobs[0].locations[0].city,'Weilheim in Oberbayern');
 assert.doesNotMatch(result.jobs[0].description,/Google Ads/);
 const [r]=aplantisList(list);
 for(const change of ['Weilheim','mailto:','Das bringst Du mit:',path])assert.throws(()=>aplantisDetail(body.replace(change,'-'),r));
 assert.throws(()=>aplantisList(list.replace(link,link+link)));
 assert.throws(()=>aplantisList(list.replace(path,'https://different.example/job')));
 assert.throws(()=>aplantisList('{"page":{"body_html":""}}'));
});
test('Ulm company lists with a general application form or unverified descriptions stay in review',()=>{
 const s=make('staib-ulm','https://www.baeckerei-staib.de/');
 const body=shell('Bäckerei Staib','<h2><span>AKTUELLE STELLENANGEBOTE</span></h2><h3>CRM Manager</h3>'+
   '<a href="https://baeckerei-staib.de/arbeitsplatz/">Bewerben</a><h2>Staib Vielfalt</h2>');
 const [item]=illerList(body,s);
 assert.equal(item.needs_detail_review,true);
 assert.throws(()=>illerList(body.replace('arbeitsplatz','extern'),s));
 const v=make('vibe-digital','https://www.vibe-digital.de/jobs-karriere');
 const h=shell('Vibe Digital','<a href="/jobs-karriere/sea" class="jl-job"><span class="jl-job-title">SEA Manager</span></a>');
 assert.equal(illerList(h,v)[0].needs_detail_review,true);
 assert.throws(()=>illerList(h.replace('/jobs-karriere/sea','/news/sea'),v));
});
test('Regional cards keep verified public links and never assume the head office is the workplace',()=>{
 const s=make('bohnet-ulm','https://bohnet.de/unternehmen/stellenangebote/');
 const item='<h2><a href="'+s.endpoint+'stellenangebot-marketing/">Performance Marketing Manager</a></h2>';
 const h=shell('Bohnet',item+item+'<h2><a href="/news">Marketing</a></h2>');
 const list=reviewList(illerList(h,s));
 assert.equal(list.raw_count,1);
 assert.equal(normalizeJob(list.jobs[0],s).classification.decision,'review');
 assert.deepEqual(list.jobs[0].locations,[]);
 for(const change of [h.replace('bohnet.de','other.example'),h.replace('Performance','CRM'),
      h.replace('</html>',''),h.replace('Bohnet','Other'),h.replace('<h2>','<link rel="next"><h2>')]){
   assert.throws(()=>illerList(change,s));
 }
});
test('Regional PDF boards never accept external files or silently publish from a headline',()=>{
 const s=make('teco-neu-ulm','https://www.tecogmbh.de/de/karriere/');
 const h=shell('TECO GmbH','<h4 class="he">Growth Marketing Manager</h4><a href="/default-wAssets/docs/Karriere/202602-stellenausschreibung-marketing.pdf">PDF</a>');
 assert.equal(illerList(h,s)[0].needs_detail_review,true);
 assert.throws(()=>illerList(h.replace('/default-wAssets','https://example.org/default-wAssets'),s));
 assert.throws(()=>illerList(h.replace('<h4','<h5'),s));
});
test('BURKA accepts an open detail only for the exact employer, job and application path',()=>{
 const s=make('burka-metallbau','https://www.burka-metallbau.de/karriere/');
 const title='Performance Marketing Manager';
 const h=shell('Burka Metallbau','<article class="card card--job"><h3>'+title+'</h3><a class="card__link" href="/karriere/performance/">Details</a></article>');
 const [r]=illerList(h,s);
 const j={'@type':'JobPosting',title,url:r.url,hiringOrganization:{name:'Burka Metallbau GmbH'},description:'Deine Aufgaben: Kampagnen und Google Ads',
   datePosted:'2026-03-04',validThrough:'2026-04-04',jobLocation:{address:{addressLocality:'Ummendorf',addressCountry:'DE'}}};
 const body='<link rel="canonical" href="'+r.url+'"><script type="application/ld+json">'+JSON.stringify(j)+'</script><a href="/karriere/schnellbewerbung/">Direkt bewerben</a></html>';
 const parsed=illerDetail(body,r,s);
 assert.equal(parsed.needs_detail_review,false);
 assert.equal(normalizeJob(parsed,s,'2026-04-05T00:00:00Z').status,'closed');
 for(const bad of ['Burka Metallbau GmbH','Direkt bewerben','Ummendorf',title,'canonical'])assert.throws(()=>illerDetail(body.replace(bad,' '),r,s));
});
test('ESTA keeps only the configured channel and never persists a widget key',async()=>{
 const hash='e'.repeat(40),key='a'.repeat(40);
 const row={hash,title:'CRM Manager',url:{href:'https://karriere.esta.com/jobposting/'+hash},custom_field1:'Stellen'};
 const feed={advertisements:[row],pagination:''};
 const s={company_id:'esta-apparatebau',endpoint:'https://cs-assets.b-ite.com/esta/jobs-api/main-listing.min.js',board_url:'https://www.esta.com/de/stellenangebote/'};
 const first={body:'var e,t,n="'+key+'";l(e,"#stellen","Stellen","customField2");filters:{channel:0,language:"de",customField1:l}'};
 let checked=false;
 const out=await fetchEsta(s,{get:async u=>{
   assert.equal(checked,true);
   assert.equal(new URL(u).searchParams.get('custom_field1[filter][value]'),'Stellen');
   return {body:JSON.stringify(feed)};
 }},first,async()=>{checked=true});
 assert.ok(!JSON.stringify(out).includes(key));
 assert.equal(out.jobs[0].needs_detail_review,true);
 assert.throws(()=>estaCards({...feed,pagination:'2'}));
 assert.throws(()=>estaCards({...feed,advertisements:[row,row]}));
 assert.throws(()=>estaCards({...feed,advertisements:[{...row,custom_field1:'Studium'}]}));
 await assert.rejects(fetchEsta(s,{}, {body:''},async()=>{}));
});
