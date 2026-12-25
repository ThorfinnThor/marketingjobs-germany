import {plain,decode,hash} from '../../lib/safe.js';
import {PartialError} from '../http.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
const fail=m=>{throw new PartialError(m);};
const text=v=>plain(v||'').replace(/\s+/g,' ').trim();
const array=v=>v==null?[]:Array.isArray(v)?v:[v];
function url(v,s){const u=new URL(decode(v||''),s.board_url);if(!v||u.protocol!=='https:'||u.username||u.password||!s.allowed_hosts.includes(u.hostname))fail('Südquellen: fremde/fehlende Stellenreferenz');return u.href;}
function base(id,title,link,s){if(!id||!text(title))fail('Südquellen: Identität fehlt');return{id:String(id),title:text(title),url:url(link,s),description:'',date_posted:null};}
function unique(rows){if(new Set(rows.map(j=>j.id)).size!==rows.length)fail('Südquellen: doppelte Stellen-ID');return rows;}
function between(t,a,b){const start=a.exec(t);if(!start)fail('Südquellen: Aufgaben-/Profilüberschrift fehlt');const rest=t.slice(start.index+start[0].length),end=b.exec(rest);if(!end||end.index<20)fail('Südquellen: Abschnitt unvollständig');return rest.slice(0,end.index).trim();}

export function parseBergzeitFeed(data,s){
 if(data['@type']!=='DataFeed'||data.meta?.source!==s.board_url||data.meta?.schema!=='https://schema.org/JobPosting'||!Array.isArray(data.dataFeedElement)||!Number.isInteger(data.numberOfItems)||data.numberOfItems!==data.dataFeedElement.length||data.next||data.next_url)fail('Bergzeit: vollständiger offizieller Feed fehlt');
 return unique(data.dataFeedElement.map(e=>{const j=e.item,id=j?.identifier?.value;if(e['@type']!=='DataFeedItem'||j?.['@type']!=='JobPosting'||j.hiringOrganization?.name!=='Bergzeit GmbH'||!j.description)fail('Bergzeit: JobPosting/Arbeitgeber fehlt');const r=base(id,j.title,j.url,s);if(!new URL(r.url).pathname.startsWith('/jobs/'+r.id+'/'))fail('Bergzeit: URL/ID-Konflikt');
  if(!shouldFetchMarketingDetail(r.title))return r;
  const body=plain(j.description),tasks=between(body,/So sieht Dein Aufgabengebiet aus\s*:?/i,/Das bringst Du mit/i),profile=between(body,/Das bringst Du mit\s*:?/i,/Das erwartet Dich bei Bergzeit/i);
  const locations=array(j.jobLocation).map(l=>{const a=l.address,c=typeof a?.addressCountry==='string'?a.addressCountry:a?.addressCountry?.name;if(!a?.addressLocality||!c)fail('Bergzeit: Arbeitsplatz fehlt');return{label:a.addressLocality,city:a.addressLocality,country:/^(DE|Deutschland|Germany)$/i.test(c)?'DE':c,region:a.addressRegion};});
  return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations,date_posted:j.datePosted||null,valid_through:j.validThrough||null,employment_type:({'FULL_TIME':'Vollzeit','PART_TIME':'Teilzeit'})[array(j.employmentType).length===1?array(j.employmentType)[0]:'']||null,remote_type:/Hybrides Arbeitsmodell|mobiles Arbeiten/i.test(body)?'Hybrid':null};
 }));
}

// The employer advertises this unfiltered DataFeed on its own job board.
// Check every card before filtering. The job URL doubles as the application page.
export function parseRapunzelFeed(data,s){
 return parseEmployerFeed(data,s,'https://jobs.rapunzel.de/','Rapunzel Naturkost GmbH & Co. KG',
   [/Was Dich erwartet\s*:/i,/Was du mitbringen solltest\s*:/i,/Das bietet Rapunzel\s*:/i]);
}
export function parsePfeifferFeed(data,s){
 return parseEmployerFeed(data,s,'https://pfeiffer-may-gruppe.career.softgarden.de/','PFEIFFER & MAY SE',
   [/Ihr Platz bei uns/i,/Sie begeistern uns\s*[–-]\s*Ihr Profil/i,/Unser Einsatz\s*[–-]\s*Ihre Vorteile/i]);
}
export function parseGrumaFeed(data,s){
 return parseEmployerFeed(data,s,'https://karriere.gruma.de/','GRUMA Nutzfahrzeuge GmbH',
   [/Was Du bei uns bewegst/i,/Dein Profil/i,/Was dich bei uns erwartet/i]);
}
export function parseAxiansFeed(data,s){
 return parseEmployerFeed(data,s,'https://jobs.axians.de/','Axians Deutschland',
   [/DAS ERWARTET DICH/,/DAS BRINGST DU MIT/,/DARAUF DARFST DU DICH FREUEN/]);
}
function parseEmployerFeed(data,s,board,employer,headings){
 if(s.board_url!==board||data?.['@type']!=='DataFeed'||data.meta?.source!==board||
    data.meta.schema!=='https://schema.org/JobPosting'||!Array.isArray(data.dataFeedElement)||
    data.numberOfItems!==data.dataFeedElement.length||data.next||data.nextPage||data.next_url)
   fail(employer+': unvollständiger Stellenfeed');
 return unique(data.dataFeedElement.map(e=>{
   const j=e?.item,id=j?.identifier?.value;
   if(e?.['@type']!=='DataFeedItem'||j?.['@type']!=='JobPosting'||j.hiringOrganization?.name!==employer||
      !/^\d+$/.test(String(id))||!j.description||!j.url?.startsWith(board+'jobs/'+id+'/')||
      j['@id']!==j.url+'#jobposting'||j.directApply!==true)fail(employer+': Stellenidentität ungeprüft');
   const row=base(id,j.title,j.url,s);
   if(!new URL(row.url).pathname.startsWith('/jobs/'+id+'/'))fail(employer+': URL/ID-Konflikt');
   if(!shouldFetchMarketingDetail(row.title)||/SAP Basis.*S\/4 Conversions/i.test(row.title))return row;
   const body=plain(j.description);
   const tasks=between(body,headings[0],headings[1]);
   const profile=between(body,headings[1],headings[2]);
   const locations=array(j.jobLocation).map(place=>{
     const a=place?.address;
     if(!a?.addressLocality||typeof a.addressCountry!=='string'||!a.addressCountry)fail(employer+': Arbeitsort fehlt');
     return {city:a.addressLocality,country:a.addressCountry,region:a.addressRegion};
   });
   for(const date of [j.datePosted,j.validThrough])if(date&&!Number.isFinite(Date.parse(date)))fail(employer+': Datum ungültig');
   if(!locations.length)fail(employer+': Arbeitsort fehlt');
   const types=array(j.employmentType);
   return {...row,locations,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,
     date_posted:j.datePosted||null,valid_through:j.validThrough||null,
     employment_type:types.length===1?({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[types[0]]||null:null};
 }));
}

export function parseLodenfreyList(html,s){
 if(!html.includes('</html>')||!text(html).includes('KARRIERE BEI LODENFREY STELLENANGEBOTE')||/pagination|load.more|mehr anzeigen/i.test(html))fail('LODENFREY: vollständige native Liste fehlt');
 const anchors=[...html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].filter(m=>text(m[2])==='ZUM JOB');
 if(!anchors.length||anchors.length!==(html.match(/>ZUM JOB<\/a>/g)||[]).length)fail('LODENFREY: Stellenkarten abgeschnitten');
 const rows=new Map();for(const m of anchors){const start=html.lastIndexOf('<div class="dd-background"',m.index);if(start<0)fail('LODENFREY: Kartenbeginn fehlt');const card=html.slice(start,m.index),title=[...card.matchAll(/<b[^>]*>([\s\S]*?)<\/b>/g)].map(v=>text(v[1])).find(v=>/M\/W\/D/i.test(v));const link=url(m[1],s),id=new URL(link).pathname.replace(/^\/+|\/+$/g,'');const r=base(id,title,link,s),old=rows.get(id);if(old&&old.title.toLowerCase().replace(/^mittarbeiter /,'mitarbeiter ')!==r.title.toLowerCase().replace(/^mittarbeiter /,'mitarbeiter '))fail('LODENFREY: widersprüchliche responsive Karte');rows.set(id,r);}
 return [...rows.values()];
}
export function parseLodenfreyDetail(html,r,s){
 const canonical=html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1],h1=[...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map(m=>text(m[1]));
 if(!html.includes('</html>')||url(canonical,s)!==r.url||new Set(h1).size!==1||h1[0].toLowerCase()!==r.title.toLowerCase())fail('LODENFREY: Detailidentität verändert');
 const body=plain(html);if(!/Arbeitsplatz im Herzen von München/.test(body)||!body.includes('JETZT BEWERBEN'))fail('LODENFREY: aktueller Arbeitsplatz/Bewerbung fehlt');
 return{...r,title:h1[0],description:'Deine Aufgaben:\n'+between(body,/Deine Aufgaben\s*:/i,/Dein Profil\s*:/i)+'\nDein Profil:\n'+between(body,/Dein Profil\s*:/i,/Darauf darfst du dich freuen/i),locations:[{label:'München',city:'München',country:'DE'}],employment_type:/Onlineshop in Vollzeit/.test(body)?'Vollzeit':null,valid_through:null};
}

export function parseTeamviewerList(html,s){
 const selected=html.match(/<select[^>]+name="department"[^>]*>([\s\S]*?)<\/select>/)?.[1],part=html.match(/<ul[^>]+id="jobs_list_container"[^>]*>([\s\S]*?)<\/ul>/)?.[1],count=text(html).match(/\b(\d+) jobs? \(out of\s*\d+\)/);
 if(!html.includes('</html>')||!selected||!/<option value="Marketing" selected="selected">/.test(selected)||!part||!count||/rel="next"|show_more|data-pagination/i.test(html))fail('TeamViewer: vollständiger Marketingfilter fehlt');
 const jobs=[...part.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(m=>{const title=m[2].match(/<span[^>]+title="([^"]+)"[^>]*>/)?.[1],link=url(m[1],s),id=new URL(link).pathname.match(/^\/jobs\/(\d+)-/)?.[1];return base(id,title,link,s);});
 if(jobs.length!==Number(count[1]))fail('TeamViewer: Stellenzahl/Seiteninhalt abweichend');return unique(jobs);
}
export function parseTeamviewerDetail(html,r,s){
 const records=[...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)].flatMap(m=>array(JSON.parse(m[1]))).filter(j=>j['@type']==='JobPosting');
 const j=records[0],titles=[...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map(m=>text(m[1])),canonical=html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1]||html.match(/<meta property="og:url" content="([^"]+)"/)?.[1];
 if(!html.includes('</html>')||records.length!==1||String(j.identifier?.value)!==r.id||j.hiringOrganization?.name!=='TeamViewer Germany GmbH'||text(j.title)!==r.title||!titles.length||titles.some(t=>t!==r.title)||url(canonical,s)!==r.url)fail('TeamViewer: JobPosting/Detailidentität abweichend');
 const body=plain(j.description),locations=array(j.jobLocation).filter(l=>l.address?.addressCountry==='DE').map(l=>{const a=l.address;if(!a.addressLocality||!/^\d{5}$/.test(a.postalCode||''))fail('TeamViewer: konkreter DE-Arbeitsort fehlt');return{label:a.addressLocality,city:a.addressLocality,country:'DE'};});
 if(!locations.length)fail('TeamViewer: Deutschlandbezug fehlt');
 return{...r,description:'Deine Aufgaben:\n'+between(body,/Responsibilities\s*:?/i,/Requirements\s*:?/i)+'\nDein Profil:\n'+between(body,/Requirements\s*:?/i,/What we offer/i),locations,employment_type:j.employmentType==='FULL_TIME'?'Vollzeit':null,remote_type:/Remote status\s+Hybrid/.test(plain(html))?'Hybrid':null,date_posted:j.datePosted||null,valid_through:j.validThrough||null};
}

export async function fetchSouthern(s,client,first,robots,previous,now){
 const expected={'pfeiffer-feed':['pfeiffer-may','https://pfeiffer-may-gruppe.career.softgarden.de/jobs.feed.json'],'gruma-feed':['gruma','https://karriere.gruma.de/jobs.feed.json'],'axians-feed':['axians','https://jobs.axians.de/jobs.feed.json'],'rapunzel-feed':['rapunzel-naturkost-gmbh-co-kg','https://jobs.rapunzel.de/jobs.feed.json'],'bergzeit-feed':['bergzeit','https://jobs.bergzeit.de/jobs.feed.json'],'lodenfrey-native':['lodenfrey','https://www.lodenfrey.com/Karriere-l-aktuelle-Jobboerse/'],'teamviewer-native':['teamviewer','https://careers.teamviewer.com/jobs?department=Marketing']}[s.detail_template];
 if(!expected||s.company_id!==expected[0]||s.endpoint!==expected[1])fail('Ungeprüfte süddeutsche Quellenkette');
 if(first.status===304){if(!previous.complete_snapshot)fail('Südquellen:304 ohne vollständigen Snapshot');return{status:'not_modified',jobs:[],etag:previous.etag,last_modified:previous.last_modified};}
 const parseFeed={'pfeiffer-feed':parsePfeifferFeed,'gruma-feed':parseGrumaFeed,'axians-feed':parseAxiansFeed,'bergzeit-feed':parseBergzeitFeed,'rapunzel-feed':parseRapunzelFeed}[s.detail_template];
 if(parseFeed){const jobs=parseFeed(JSON.parse(first.body),s);return{status:'complete',jobs,raw_count:jobs.length,etag:first.headers.etag||null,last_modified:first.headers['last-modified']||null};}
 const jobs=s.detail_template==='lodenfrey-native'?parseLodenfreyList(first.body,s):parseTeamviewerList(first.body,s),observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
 for(let i=0;i<jobs.length;i++){const r=jobs[i];if(!shouldFetchMarketingDetail(r.title))continue;
  if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
  await robots(s,r.url);let d;try{d=await client.get(r.url,{hosts:s.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){r.closed=true;continue;}throw e;}
  jobs[i]=s.detail_template==='lodenfrey-native'?parseLodenfreyDetail(d.body,r,s):parseTeamviewerDetail(d.body,r,s);detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return{status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
