import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';
import {reusableDetail} from '../detail-cache.js';

export const ulmBoards={
 'walther-cards':['carl-walther','https://carl-walther.de/unternehmen/karriere'],
 'bader-cards':['bader-gruppe','https://badergruppe.com/karriere/offene-stellen/'],
 'ingenics-list':['ingenics','https://career.ingenics.com/de/jobboerse/'],
 'radio7-list':['radio-7','https://www.radio7.de/radio-7/jobs-bei-radio-7'],
 'rayher-list':['rayher-hobby','https://www.rayher.com/de/karriere'],
 'seifert-list':['seifert-logistics','https://seifert-logistics.com/de/arbeitswelt/stellenangebote/'],
 'sportsohn-list':['sport-sohn','https://www.sportsohn.de/karriere/'],
 'itsure-list':['it-sure','https://www.it-sure.de/karriere/']
};
const text=v=>plain(v).replace(/\s+/g,' ').trim();
const visible=h=>h.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
const fail=m=>{throw new PartialError('Region Ulm: '+m);};
function row(id,title,href,s){
 if(!id||!text(title)||!href)fail('Stellenidentität fehlt');
 const link=new URL(decode(href.trim()),s.endpoint);
 if(link.protocol!=='https:'||link.username||link.password||!s.allowed_hosts.includes(link.hostname))fail('Fremde Detailseite');
 return {id,title:text(title),url:link.href,description:'',date_posted:null};
}
export function parseUlmList(html,s){
 const h=visible(html),body=text(h);
 const [company,site]=ulmBoards[s.detail_template]||[];
 if(!company||s.company_id!==company||s.endpoint!==site||!h.includes('</html>')||
    /rel="next"|class="(?:[^"]*\s)?(?:pagination|page-numbers|load-more)\b/i.test(h))fail('Unbekannte oder unvollständige Quelle');
 let jobs,count;
 switch(s.detail_template){
 case 'walther-cards':
   if(!/Aktuelle Stellenangebote/i.test(body))fail('Walther: Überschrift fehlt');
   count=(h.match(/<h2 class="h5 mb-1">/g)||[]).length;
   jobs=[...h.matchAll(/<h2 class="h5 mb-1">([\s\S]*?)<\/h2>([\s\S]*?)<a href="(\/unternehmen\/karriere\/detail\/([0-9a-f-]{36}))"/g)]
     .map(([,title,info,href,id])=>{
       const address=text(info.match(/fa-map-marker-alt"><\/i>([\s\S]*?)<\/span>/)?.[1]);
       if(!address||!text(info).includes('Carl Walther GmbH'))fail('Walther: Ort oder Arbeitgeber fehlt');
       return {...row(id,title,href,s),address};
     });
   break;
 case 'bader-cards':
   if(!body.includes('Stellenangebote nach Standorten')||!body.includes('Dein Einstieg bei der Bader Gruppe'))fail('Bader: Liste fehlt');
   count=(h.match(/class="listEntryTitle"/g)||[]).length;
   jobs=[...h.matchAll(/<h3 class="listEntryTitle"><a href="(\/karriere\/stellenangebote\/([^"/]+)\.php)"[^>]*>([\s\S]*?)<\/a>/g)]
     .map(([,href,id,title])=>row(id,title,href,s));
   break;
 case 'ingenics-list':
   if(!h.includes('id="job-list"')||!h.includes('data-type="jobs-list"'))fail('Ingenics: Liste fehlt');
   count=(h.match(/data-type="job"/g)||[]).length;
   jobs=[...h.matchAll(/<a href="(\/de\/jobboerse\/job\/(\d+)\/[^"]+)">([\s\S]*?)<\/a>/g)]
     .map(([,href,id,card])=>{
       const title=card.match(/<h3 class="name">([\s\S]*?)<\/h3>/)?.[1];
       const place=text(card.match(/<div class="locations">([\s\S]*?)<\/div>/)?.[1]);
       if(!place&&text(title)!=='Freelancer (m/w/d) - verschiedene Bereiche')fail('Ingenics: Standort fehlt');
       return {...row(id,title,href,s),place};
     });
   break;
 case 'rayher-list': {
   const area=h.match(/<h2><strong>Stellenangebote<\/strong><\/h2>([\s\S]*?)<h2><strong>Ausbildung<\/strong><\/h2>/)?.[1];
   if(!area||!text(area).includes('aktuellen Stellenangebote'))fail('Rayher: Rubrik fehlt');
   count=(area.match(/<a\s/g)||[]).length;
   jobs=[...area.matchAll(/<a href="(https:\/\/media\.rayher\.com\/content\/jobs\/[^"/]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/g)]
     .map(([,href,title])=>row(hash(href).slice(0,20),title,href,s));
   break;
 }
 case 'radio7-list': {
   const area=h.match(/>Offene Stellen<\/h2>([\s\S]*?)Hinweis zu unseren Praktikaangeboten/)?.[1];
   if(!area)fail('Radio 7: Rubrik fehlt');
   count=(area.match(/class="contentItem-link /g)||[]).length;
   jobs=[...area.matchAll(/<article [^>]+>([\s\S]*?)<\/article>/g)].map(([,card])=>{
     const title=card.match(/<h3>([\s\S]*?)<\/h3>/)?.[1],href=card.match(/<a href="(\/[^"]+)"/)?.[1];
     return row(href&&hash(href).slice(0,20),title,href,s);
   });
   break;
 }
 case 'seifert-list':
   count=(h.match(/class="stelle uppercase"/g)||[]).length;
   jobs=[...h.matchAll(/<a href="(https:\/\/hr-portal-02\.pi-asp\.de\/bewerber-web\?company=\*-FIRMA-ID&tenant=LOGA1502&lang=D#position,id=([a-f0-9-]{36}),jobportalid=7d51b858-e466-400d-8696-5e01d3b26140)"[^>]*>\s*<h2 class="headline-grey-size-2 stellenangebot-headline">\s*<span class="stelle uppercase">([\s\S]*?)<\/span>/g)]
     .map(([,href,id,title])=>row(id,title,href,s));
   break;
 case 'sportsohn-list': {
   const area=h.match(/<h1 class="page-header">Karriere<\/h1>([\s\S]*?)<h2>So erreichst Du uns:/)?.[1];
   if(!area||!text(area).includes('Ausbildung'))fail('Sport-Sohn: Stellenabschnitt fehlt');
   const heads=[...area.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)];
   count=heads.length;
   jobs=heads.map(([tag,title],i)=>{
     const training=area.slice(0,heads[i].index).includes('<h1>Ausbildung</h1>');
     const label=(training?'Ausbildung: ':'')+text(title);
     return row(hash(label).slice(0,20),label,site,s);
   });
   break;
 }
 case 'itsure-list':
   if(!body.includes('Offene Stellen')||!body.includes('FAQs zur Karriere'))fail('IT sure: Stellenabschnitt fehlt');
   count=(h.match(/<h3 class="post-ref-/g)||[]).length;
   jobs=[...h.matchAll(/<h3 class="post-ref-\d+"><a href="\s*(https:\/\/www\.it-sure\.de\/[^"]+)" class="full-slide-link">([\s\S]*?)<\/a>/g)]
     .map(([,href,title])=>row(hash(href).slice(0,20),title,href,s));
   break;
 }
 if(!count||count!==jobs.length||new Set(jobs.map(j=>j.id)).size!==count)fail('Stellenliste leer, abgeschnitten oder doppelt');
 return jobs;
}

export function parseUlmDetail(html,r,s){
 const h=visible(html),body=text(h);
 const records=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
   .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const j=records[0],name=j?.hiringOrganization?.name;
 const href=h.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1]||
   h.match(/<link rel="alternate" hreflang="de" href="([^"]+)"/)?.[1];
 if(!h.includes('</html>')||records.length!==1||href!==r.url||!body.includes('Jetzt bewerben')||
    text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==r.title||text(j.title)!==r.title)fail('Unklare Stellenidentität');
 const locations=[j.jobLocation].flat().map(l=>{
   const a=l?.address,city=a?.addressLocality;
   if(!city||(a.addressCountry?.name||a.addressCountry)!=='DE'||!/^\d{5}$/.test(a.postalCode))fail('Unklarer Arbeitsort');
   if(r.address&&r.address!==a.postalCode+' '+city||r.place&&!r.place.split(' | ').includes(city))fail('Ort widersprüchlich');
   return {city,country:'DE',region:a.addressRegion};
 });
 const section=({
   'walther-cards':[/^Carl Walther GmbH/,/Deine Aufgaben:(.+?)Überzeugend - Dein Profil:(.+?)Spannend - Unser Angebot/],
   'bader-cards':[/^Bader\b/,/Ihre Aufgaben(.+?)Ihr Profil(.+?)Wir bieten/],
   'ingenics-list':[/^Ingenics AG$/,/Hier können wir auf Dich zählen(.+?)Das bringst Du mit(.+?)Unsere Bene(?:fi|ﬁ)ts/]
 })[s.detail_template];
 const match=section?.[1].exec(body);
 if(!match||!section[0].test(name)||match[1].length<30||match[2].length<30||!locations.length)
   fail('Geänderte Aufgaben-/Profilabschnitte oder Arbeitgeber');
 return {...r,locations,description:'Deine Aufgaben:\n'+match[1]+'\nDein Profil:\n'+match[2],valid_through:j.validThrough||null};
}

export async function fetchUlm(s,client,first,robots,previous={},now){
 const jobs=parseUlmList(first.body,s),observed_ids=jobs.map(r=>r.id),reused_ids=[],detail_cache={};
 for(const [i,r] of jobs.entries()){
   if(!shouldFetchMarketingDetail(r.title)&&!/content creator|head of growth|social strategist/i.test(r.title))continue;
   if(!['walther-cards','bader-cards','ingenics-list'].includes(s.detail_template)){
     // Discovery boards include PDFs, deep links into an application portal
     // and inline job cards. Do not equate any of these with a verified job.
     jobs[i]={...r,needs_detail_review:true};continue;
   }
   if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
   await robots(s,r.url);
   const detail=await client.get(r.url,{hosts:s.allowed_hosts});
   jobs[i]=parseUlmDetail(detail.body,r,s);
   detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return {status:'complete',jobs:jobs.filter(r=>!reused_ids.includes(r.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
