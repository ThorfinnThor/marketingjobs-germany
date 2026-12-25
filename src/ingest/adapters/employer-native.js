import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

const text=value=>plain(String(value).replace(/&(auml|ouml|uuml|Auml|Ouml|Uuml|szlig|bdquo|ldquo);/g,(_,n)=>({auml:'ä',ouml:'ö',uuml:'ü',Auml:'Ä',Ouml:'Ö',Uuml:'Ü',szlig:'ß',bdquo:'„',ldquo:'“'}[n])));
const fail=message=>{throw new PartialError(message);};
function url(value,source){const u=new URL(decode(value),source.board_url);if(!source.allowed_hosts.includes(u.hostname)||u.protocol!=='https:')fail('Arbeitgeber: fremde Stellenreferenz');return u.href;}
function raw(id,title,href,source,extra={}){if(!id||!text(title))fail('Arbeitgeber: Stellenidentität fehlt');return{id:String(id),title:text(title),url:url(href,source),description:'',date_posted:null,...extra};}
function sections(body,start,profile,end){const a=start.exec(body);if(!a)fail('Arbeitgeber: Aufgabenabschnitt fehlt');const rest=body.slice(a.index+a[0].length),b=profile.exec(rest);if(!b)fail('Arbeitgeber: Profilabschnitt fehlt');const after=rest.slice(b.index+b[0].length),c=end.exec(after);if(!c||b.index<30)fail('Arbeitgeber: Aufgaben-/Profilgrenzen verändert');return 'Deine Aufgaben:\n'+rest.slice(0,b.index)+'\nDein Profil:\n'+after.slice(0,c.index);}
const date=value=>{const m=value?.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}T23:59:59+01:00`:null;};

export function parseEmployerList(html,source){
 const type=source.detail_template;let jobs=[];
 if(type==='uzin-native'){
  if(!html.includes('card card-job ')||!text(html).includes('Jobportal')||!html.includes('</html>'))fail('UZIN: vollständige Stellenliste fehlt');
  jobs=[...html.matchAll(/<a\b[^>]*href="(\/karriere\/jobportal\/detail\/(\d+)\/[^"?#]+)"[^>]*>\s*<h3[^>]*>([\s\S]*?)<\/h3>/g)].map(m=>raw(m[2],m[3],m[1],source));
  const pages=[...html.matchAll(/class="page-link" href="(\/karriere\/jobportal\/(\d+))"/g)];
  const singlePage=jobs.length<10&&jobs.length===(html.match(/class="card card-job /g)||[]).length&&
    html.includes('data-job-not-found hidden')&&html.includes('Zum internationalen Jobportal')&&
    !/page-link|pagination|rel="next"|mehr laden|\/karriere\/jobportal\/\d+/i.test(html);
  if(!jobs.length||(!pages.length&&!singlePage)||pages.some(m=>Number(m[2])>5))fail('UZIN: neue/leere Pagination prüfen');
  return {jobs,pages:[...new Set(pages.filter(m=>m[2]!=='1').map(m=>url(m[1],source)))]};
 }else if(type==='seeberger-native'){
  if(!html.includes('jobs__list__job__link')||!html.includes('</html>'))fail('Seeberger: vollständige Stellenliste fehlt');
  jobs=[...html.matchAll(/<a\b([^>]*class="jobs__list__job__link"[^>]*)>([\s\S]*?)<\/a>/g)].map(m=>{const href=m[1].match(/href="([^"]+)"/)?.[1],id=href?.match(/\/jobs\/(\d+)\//)?.[1],title=m[2].match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1],city=m[1].match(/data-location="([^"]+)"/)?.[1];if(!city)fail('Seeberger: Stellenort fehlt');return raw(id,title,href,source,{locations:[{label:text(city)}]});});
 }else if(type==='hammer-inline'){
  if(!text(html).includes('Unsere offenen Stellen:')||!html.includes('</html>'))fail('HAMMER: vollständige Inline-Liste fehlt');
  const heads=[...html.matchAll(/<h3\b[^>]*data-content-type="heading"[^>]*>([\s\S]*?)<\/h3>/g)];
  const seen=new Set(),positions=source.inline_positions||{};
  jobs=heads.map((m,i)=>{
   const id=[...html.slice(Math.max(0,m.index-320),m.index).matchAll(/data-pb-style="([A-Z0-9]+)"/g)].at(-1)?.[1];
   if(!id)fail('HAMMER: CMS-Stellenidentität fehlt');
   const body=text(html.slice(m.index,heads[i+1]?.index||html.indexOf('</main>',m.index))),j=raw(id,m[1],source.board_url,source);
   // The page builder regenerates style IDs. Preserve the observed ID for
   // ingestion, but only distinguish reviewed sections on this shared URL.
   const matches=Object.keys(positions).filter(key=>positions[key].title===j.title);
   const key=positions[id]?id:matches[0],known=positions[key];
   if(matches.length>1||known&&seen.has(key))fail('HAMMER: uneindeutige Stellenabschnitte');
   if(known)seen.add(key);
   if(known&&text(known.title)!==j.title)fail('HAMMER: geprüfter Inline-Titel verändert');
   if(!shouldFetchMarketingDetail(j.title))return j;
   const description=sections(body,/Deine Aufgaben\s*:/i,/Das (?:bringst du mit|solltest du mitbringen)\s*:/i,/Das erwartet dich bei uns\s*:/i);
   let cities=[];if(/vor Ort in Neu-Ulm/i.test(body))cities=['Neu-Ulm'];else{const places=body.match(/Einsatzort\s*:\s*\n([^\n]+)/i)?.[1];if(places)cities=places.split(',').map(v=>v.trim());}
   if(known&&(!cities.length||cities.length!==known.cities.length||known.cities.some(c=>!cities.includes(c))))fail('HAMMER: konkreter Einsatzort verändert');
   return {...j,description,...(known?{inline_id:key}:{}),locations:cities.map(city=>({label:city,city,country:'DE'})),remote_type:cities.length&&/Home[ -]?Office/i.test(body)?'Hybrid':null,employment_type:/Werkstudent/i.test(j.title)?'Werkstudent':null};
  });
 }else if(type==='diehl-marketing'){
  const count=text(html).match(/Es wurden (\d+) Jobs gefunden/),anchors=[...html.matchAll(/<a\b[^>]*href="([^"?#]*\/vacancies\/[^"?#]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  if(!count||anchors.length!==Number(count[1])||Number(count[1])>30||/href="\?p=/.test(html))fail('Diehl: unvollständige gefilterte Marketingliste');
  jobs=anchors.map(m=>{const title=m[2].match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1],posted=text(m[2].match(/<p class="date">([\s\S]*?)<\/p>/)?.[1]||'');
   const city=text(m[2].match(/<div class="city">([\s\S]*?)<\/div>/)?.[1]||'');
   return raw(m[1].split('/').at(-1),title,m[1],source,{date_posted:date(posted),listing_city:city});});
 }else if(type==='ehg-native'){
  const count=html.match(/id="results-count-value">(\d+)<\/span>/),anchors=[...html.matchAll(/<a\s+class="job-offer"\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  if(!count||Number(count[1])!==anchors.length)fail('EHG: unvollständige Stellenliste');
  jobs=anchors.map(m=>{const title=m[2].match(/class="job-offer__title">([\s\S]*?)<\/span>/)?.[1],city=text(m[2].match(/class="job-offer__location">([\s\S]*?)<\/span>/)?.[1]||'');return raw(m[1].match(/~j~(\d+)/)?.[1],title,m[1],source,{locations:[{label:city}]});});
 }else if(type==='kaercher-native'){
  const range=text(html).match(/Results (\d+) [–-] (\d+) of (\d+)/),rows=[...html.matchAll(/<tr class="data-row">([\s\S]*?)<\/tr>/g)];
  if(!range||rows.length!==Number(range[2])-Number(range[1])+1)fail('Kärcher: abgeschnittene Suchseite');
  jobs=rows.map(m=>{const a=m[1].match(/<a href="([^"]+)" class="jobTitle-link">([\s\S]*?)<\/a>/),place=text(m[1].match(/<td class="colLocation[^>]*>([\s\S]*?)<\/td>/)?.[1]||''),loc=place.match(/^(.*),\s*([A-Z]{2})(?:,\s*([^,]*))?$/);if(!a||!loc)fail('Kärcher: Stellenidentität/Arbeitsort fehlt');return raw(a[1].match(/\/(\d+)\/$/)?.[1],a[2],a[1],source,{locations:[{label:loc[1],city:loc[1],country:loc[2]}]});});
  return {jobs,total:Number(range[3]),start:Number(range[1]),end:Number(range[2])};
 }else fail('Ungeprüftes Arbeitgebertemplate');
 if(new Set(jobs.map(j=>j.id)).size!==jobs.length)fail('Arbeitgeber: doppelte Stellen-IDs');
 return {jobs};
}

export function parseEmployerDetail(body,j,source){
 const type=source.detail_template,t=text(body),title=text(body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
 if(type==='seeberger-native'){
  const d=JSON.parse(body),location=d.jobOpening?.locations;
  if(String(d.id)!==j.id||text(d.position)!==j.title||d.jobPublicationURL!==j.url||!d.tasks||!d.profile||!location?.length)fail('Seeberger: JSON-Stellenidentität/Aufgaben fehlen');
  const places=location.map(l=>({label:l.name}));if(places.some(l=>!source.location_evidence?.some(e=>e.label===l.label)))fail('Seeberger: Arbeitsort ohne Länderbeleg');
  return {...j,locations:places,description:'Deine Aufgaben:\n'+text(d.tasks)+'\nDein Profil:\n'+text(d.profile),apply_url:url(d.applicationFormURL,source),employment_type:d.jobOpening.workingTimes?.map(w=>w.name).join(' / ')||null,date_posted:null,valid_through:d.endDate||null,language:d.language};
 }
 if(type==='kaercher-native'&&/bereits besetzt|no longer available|position has been filled/i.test(t))return {...j,closed:true};
 if(!title||title!==j.title)fail('Arbeitgeber: abweichender Detailtitel');
 if(type==='uzin-native'){
  const place=body.match(/<th[^>]*>Standort<\/th>\s*<td>([\s\S]*?)<\/td>/)?.[1];if(!place||!text(place).includes('Deutschland'))fail('UZIN: konkreter Arbeitsplatz fehlt');
  const city=text(place).match(/\b\d{5}\s+([^\n]+)/)?.[1],deadline=t.match(/Bewerbungsschluss:\s*(\d{2}\.\d{2}\.\d{4})/)?.[1];if(!city)fail('UZIN: Stadt fehlt');
  if(j.id==='561'&&/CRM PROJEKTMANAGER/i.test(title)){
   if(city!=='Ulm'||!t.includes('Administration, Betreuung und Weiterentwicklung des Aurea CRM-Systems')||!source.withheld_job_ids?.includes(j.id))fail('UZIN: administrative CRM-Stelle erneut prüfen');
   return {...j,description:sections(t,/Ihre Aufgaben & Verantwortlichkeiten/i,/Ihre Kernkompetenzen/i,/Darauf können Sie sich freuen/i),locations:[{city,country:'DE'}],employment_type:'Teilzeit'};
  }
  return {...j,description:sections(t,/Deine Aufgaben & Verantwortlichkeiten\s*:/i,/Deine Kernkompetenzen\s*:/i,/Darauf kannst Du dich freuen\s*:/i),locations:[{label:city,city,country:'DE'}],employment_type:/Werkstudent/i.test(title)?'Werkstudent':null,valid_through:date(deadline)};
 }
 if(type==='diehl-marketing'){
  const city=text(body.match(/Land\/Standort<\/strong>\s*<span>([^<]+)<\/span>/)?.[1]||'');
  const canonical=body.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if(!city||city!==j.listing_city||canonical!==j.url||!t.includes('Jetzt bewerben')||
    !/Funktionsbereich\s*Marketing\/Public Relations/i.test(t)||!/Werkstudent/i.test(title))fail('Diehl: neue Marketing-Vorlage/Arbeitsort prüfen');
  return {...j,description:sections(t,/Das sind deine Aufgaben\s*:/i,/Das bringst du mit\s*:/i,/Wir möchten dich ermutigen|Land\/Standort/i),locations:[{label:city,city,country:'DE',...(city==='Röthenbach a.d. Pegnitz'?{region:'Bayern'}:{})}],employment_type:'Werkstudent',remote_type:/Arbeitsmodus\s*Hybrides Arbeiten/.test(t)?'Hybrid':null};
 }
 if(type==='ehg-native'){
  if(j.id!=='3677294'||!t.includes('Leutkirch im Allgäu'))fail('EHG: neue Marketing-Vorlage/Arbeitsort prüfen');
  return {...j,description:sections(t,/Dein Beitrag zum Erfolg/i,/Das bringst Du mit/i,/Deine Benefits/i),locations:[{label:'Leutkirch im Allgäu',city:'Leutkirch im Allgäu',country:'DE'}],employment_type:'Praktikum'};
 }
 if(type==='kaercher-native'){
  const place=body.match(/itemprop="streetAddress" content="([^"]+)"/)?.[1],p=place?.match(/^(.*),\s*([A-Z]{2}),\s*[^,]+$/);if(!p||!t.includes('Jetzt bewerben'))fail('Kärcher: Arbeitsort/Bewerbung fehlt');
  const description=sections(t,/Das werden (?:Deine|Ihre) WOW-Momente\s*:/i,/Es wäre WOW, wenn (?:Du|Sie) das hier mitbring(?:st|en)\s*:/i,/Unser Kärcher WOW-Paket\s*:/i);
  return {...j,description,locations:[{label:p[1],city:p[1],country:p[2]}],date_posted:body.match(/itemprop="datePosted" content="([^"]+)"/)?.[1]||null,employment_type:/\n\s*Vollzeit\s*\n/.test(t)?'Vollzeit':null,remote_type:/Möglichkeit, im Home-Office zu arbeiten/.test(t)?'Hybrid':null};
 }
 fail('Arbeitgeber: unbekannte Detailvorlage');
}

export async function fetchEmployer(source,client,first,checkRobots,previous,now){
 let page=parseEmployerList(first.body,source),jobs=page.jobs;
 if(source.detail_template==='uzin-native'){
  const pending=[...page.pages],seen=new Set();
  while(pending.length){const link=pending.shift();if(seen.has(link))continue;if(seen.size>=4)fail('UZIN: Seitenbudget überschritten');seen.add(link);await checkRobots(source,link);const p=parseEmployerList((await client.get(link,{hosts:source.allowed_hosts})).body,source);jobs.push(...p.jobs);pending.push(...p.pages.filter(u=>!seen.has(u)));}
  if(new Set(jobs.map(j=>j.id)).size!==jobs.length)fail('UZIN: doppelte/unvollständige Pagination');
 }
 if(source.detail_template==='kaercher-native'){
  if(page.start!==1||page.total>500)fail('Kärcher: unerwartete erste Seite/Seitenbudget');
  for(let offset=50;offset<page.total;offset+=50){const next=new URL('/search/?d=10&q=&searchby=location&sortColumn=referencedate&sortDirection=desc',source.endpoint);next.searchParams.set('startrow',String(offset));await checkRobots(source,next.href);const p=parseEmployerList((await client.get(next.href,{hosts:source.allowed_hosts})).body,source);if(p.total!==page.total||p.start!==offset+1||p.end!==Math.min(offset+50,page.total))fail('Kärcher: geänderte/unvollständige Pagination');jobs.push(...p.jobs);}
  if(jobs.length!==page.total||new Set(jobs.map(j=>j.id)).size!==jobs.length)fail('Kärcher: doppelte/unvollständige Gesamtliste');
 }
 const observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
 for(let i=0;i<jobs.length;i++){
  const j=jobs[i];if(j.description||j.locations?.some(l=>l.country&&l.country!=='DE')||!shouldFetchMarketingDetail(j.title)||/duales studium|ausbildung/i.test(j.title))continue;
  if(reusableDetail(previous,j,source.id,now)){reused_ids.push(j.id);detail_cache[j.id]=previous.detail_cache[j.id];continue;}
  await checkRobots(source,j.url);let response;try{response=await client.get(j.url,{hosts:source.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){j.closed=true;continue;}throw e;}
  jobs[i]=parseEmployerDetail(response.body,j,source);detail_cache[j.id]={fingerprint:hash(j),verified_at:now};
 }
 return {status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
