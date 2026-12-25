import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

const text=v=>plain(String(v??'').replace(/&(auml|ouml|uuml|Auml|Ouml|Uuml|szlig);/g,(_,n)=>({auml:'ä',ouml:'ö',uuml:'ü',Auml:'Ä',Ouml:'Ö',Uuml:'Ü',szlig:'ß'}[n])));
const array=v=>v==null?[]:Array.isArray(v)?v:[v];
const training=t=>/duales studium|ausbildung|abiturientenprogramm|schülerpraktikum/i.test(t);
const fail=m=>{throw new PartialError(m);};
function link(v,s){if(typeof v!=='string'||!v.trim())fail('Handel/Industrie: Stellenreferenz fehlt');const u=new URL(decode(v),s.board_url);if(u.protocol!=='https:'||u.username||u.password||!s.allowed_hosts.includes(u.hostname))fail('Handel/Industrie: fremde Stellenreferenz');return u.href;}
function unique(jobs){if(new Set(jobs.map(j=>j.id)).size!==jobs.length)fail('Handel/Industrie: doppelte Stellen-ID');return jobs;}
function record(id,title,url,s,extra={}){if(!id||!text(title))fail('Handel/Industrie: Stellenidentität fehlt');return{id:String(id),title:text(title),url:link(url,s),description:'',date_posted:null,...extra};}
function between(t,start,end){const a=start.exec(t);if(!a)fail('Handel/Industrie: Aufgaben-/Profilabschnitt fehlt');const rest=t.slice(a.index+a[0].length),b=end.exec(rest);if(!b||b.index<20)fail('Handel/Industrie: Abschnittsgrenze fehlt');return rest.slice(0,b.index);}
const schema=h=>[...h.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>{const j=JSON.parse(m[1]);return j['@graph']||[j];}).find(j=>j['@type']==='JobPosting');

export function parseEmilFeed(data,s){
 if(data['@type']!=='DataFeed'||!Array.isArray(data.dataFeedElement)||!Number.isInteger(data.numberOfItems)||data.numberOfItems!==data.dataFeedElement.length||data.next)fail('Emil Frey: unvollständiger Jobfeed');
 const pages=new Set();
 return unique(data.dataFeedElement.map(e=>{
  const j=e.item,id=j?.identifier?.value;
  if(e['@type']!=='DataFeedItem'||j?.['@type']!=='JobPosting'||!id||!j.jobLocation)fail('Emil Frey: JobPosting fehlt');
  // Syndicated group postings have separate landing-page and requisition IDs.
  // Use only the absolute structured link, never build a path from an ID.
  let url=j.url;
  if(url===undefined){
   if(s.board_url!=='https://jobs.emilfrey.de/'||data.meta?.source!==s.board_url||data.meta.schema!=='https://schema.org/JobPosting'||
      !/^\d+$/.test(String(id))||j.directApply!==true||!j.identifier.name||j.hiringOrganization?.name!==j.identifier.name||
      !/^https:\/\/jobs\.emilfrey\.de\/jobs\/\d+\/[^/?#]+\/#jobposting$/.test(j['@id']))fail('Emil Frey: strukturierte Zielseite ungeprüft');
   url=j['@id'].slice(0,-'#jobposting'.length);
  }else if(j['@id']&&j['@id']!==url+'#jobposting')fail('Emil Frey: widersprüchliche Zielseite');
  const r=record(id,j.title,url,s),path=new URL(r.url).pathname;
  if(j.url?!path.startsWith('/jobs/'+id+'/'):!/^\/jobs\/\d+\/[^/]+\/$/.test(path))fail('Emil Frey: abweichende URL/Job-ID');
  if(pages.has(r.url))fail('Emil Frey: doppelte Zielseite');
  pages.add(r.url);
  if(!shouldFetchMarketingDetail(r.title))return r;
  const body=text(j.description),tasks=between(body,/Ihre Aufgaben\s*:*/i,/Ihr Profil/i),profile=between(body,/Ihr Profil\s*:*/i,/Ihre Perspektive bei uns/i);
  return {...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:array(j.jobLocation).map(l=>{const a=l.address;if(!a?.addressLocality||!a.addressCountry)fail('Emil Frey: Arbeitsort fehlt');return{label:a.addressLocality,city:a.addressLocality,region:a.addressRegion,country:a.addressCountry};}),employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[j.employmentType]||null,date_posted:j.datePosted||null,valid_through:j.validThrough||null};
 }));
}
export function parseStihlPage(data,s){
 if(!Array.isArray(data.results)||!Number.isInteger(data.total)||data.total<0||data.count!==data.results.length||data.results.length>30||data.total>300)fail('STIHL: unvollständige/unerwartete Pagination');
 const jobs=unique(data.results.map(j=>{const r=record(j.jobId,j.jobTitle,j.jobApplyUrl,s,{locations:[{label:j.jobLocation}],employment_type:/Praktikum/i.test(j.jobLevel)?'Praktikum':/Werkstud/i.test(j.jobLevel)?'Werkstudent':j.jobWorkingTimes==='Vollzeit'?'Vollzeit':j.jobWorkingTimes==='Teilzeit'?'Teilzeit':null});
  if(!shouldFetchMarketingDetail(r.title)||training(r.title))return r;
  const body=text(j.jobDescription),tasks=between(body,/Das ist die Aufgabe/i,/Das wünschen wir uns/i),start=body.search(/Das wünschen wir uns/i),rest=body.slice(start+'Das wünschen wir uns'.length),end=rest.search(/Weitere Details zur Stelle/i);
  return {...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+(end<0?rest:rest.slice(0,end))};
 }));return{jobs,total:data.total};
}
export function parseHamaList(data,s){
 const list=data.jobListViewModel;if(list?.initialized!==true||!Array.isArray(list.jobViewModels)||list.next||list.hasMore||list.jobViewModels.length>150)fail('Hama: vollständige initialisierte Jobliste fehlt');
 return unique(list.jobViewModels.map(j=>{if(j.initialized!==true||!j.canonicalLink)fail('Hama: Stellenidentität fehlt');const r=record(j.id,j.description,j.canonicalLink,s);if(!shouldFetchMarketingDetail(r.title)||training(r.title))return r;
  const p=j.profileType;if(!p?.yourTasks?.length||!p?.yourProfile?.length||!j.offices?.length||j.officeCountry?.value!=='Bayern')fail('Hama: neue Aufgaben-/Standortvorlage prüfen');
  return {...r,description:'Deine Aufgaben:\n'+p.yourTasks.map(x=>text(x.task)).join('\n')+'\nDein Profil:\n'+p.yourProfile.map(x=>text(x.profileItem)).join('\n'),locations:j.offices.map(o=>({label:o.value,city:o.value,region:'Bayern',country:'DE'})),employment_type:j.employmentLevels?.map(v=>v.employmentLevel).join(' / ')||null,remote_type:p.ourOffering?.some(v=>/hybrides Arbeitsmodell/i.test(v.offeringItem))?'Hybrid':null,apply_url:link(j.link,s)};
 }));
}
export function parseWalzList(html,s){
 const count=html.match(/id="joboffer_table_container"[^>]*data-count="(\d+)"[^>]*data-all-count="(\d+)"/),cards=[...html.matchAll(/<article class="joboffer_container"[^>]*>([\s\S]*?)<\/article>/g)],feed=html.match(/href="([^"]*rss_generator-rss0\.php\?[^"]+)"/)?.[1];
 if(!count||count[1]!==count[2]||cards.length!==Number(count[2])||!feed||!html.includes('</html>'))fail('Walz: unvollständige native Stellenliste');
 const jobs=unique(cards.map(m=>{const a=m[1].match(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);if(!a)fail('Walz: Stellenlink fehlt');return record(a[1].match(/-j(\d+)\.html$/)?.[1],a[2],a[1],s);}));return{jobs,feed:link(feed,s)};
}
export function checkWalzAtom(xml,jobs,s){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true||!/<\/feed>\s*$/.test(xml))fail('Walz: unvollständiger Atom-Feed');
 const f=new XMLParser({ignoreAttributes:false,parseTagValue:false}).parse(xml).feed;if(!f||f['@_xmlns']!=='http://www.w3.org/2005/Atom')fail('Walz: Atom-Feed fehlt');
 const entries=array(f.entry),ids=new Set();if(entries.length!==jobs.length)fail('Walz: Atom-/HTML-Anzahl widersprüchlich');
 for(const e of entries){const href=link(array(e.link).find(l=>l['@_href'])?.['@_href'],s),j=jobs.find(j=>j.url===href);if(!j||text(e.title)!==j.title||ids.has(j.id))fail('Walz: Atom-/HTML-Identität widersprüchlich');ids.add(j.id);}
 // Deliberately discard copyrighted Atom summaries and updated timestamps.
}
export function parseWalzDetail(html,r,s){
 const j=schema(html);if(!j||text(j.title)!==r.title||!j.responsibilities||!j.qualifications||!j.jobLocation)fail('Walz: strukturierte Detailidentität/Aufgaben fehlt');
 const canonical=html.match(/rel="canonical"[^>]*href="([^"]+)"/)?.[1];if(!canonical||link(canonical,s)!==r.url)fail('Walz: abweichender kanonischer Joblink');
 return {...r,position_id:typeof j.identifier==='string'?j.identifier:undefined,description:'Deine Aufgaben:\n'+text(j.responsibilities)+'\nDein Profil:\n'+text(j.qualifications),locations:array(j.jobLocation).map(l=>{const a=l.address;if(!a?.addressLocality||!a.addressCountry)fail('Walz: Arbeitsort fehlt');return{label:a.addressLocality,city:a.addressLocality,region:a.addressRegion,country:a.addressCountry};}),employment_type:/Werkstudent/i.test(r.title)?'Werkstudent':({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[j.employmentType]||null,remote_type:/40\s*%\s*mobiles Arbeiten/.test(text(j.jobBenefits||''))?'Hybrid':null,date_posted:j.datePosted||null,valid_through:j.validThrough||null};
}
export function parseSchwoererList(html,s){
 if(!html.includes('</html>')||!text(html).includes('Stellenangebote')||/<a[^>]*class="[^"]*(?:page-numbers|next page)/.test(html))fail('SchwörerHaus: vollständige native Liste fehlt');
 const matches=[...html.matchAll(/class="elementor-heading-title elementor-size-default"><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].filter(m=>new URL(decode(m[1]),s.board_url).pathname.includes('/jobs/'));
 if(!matches.length)fail('SchwörerHaus: geprüfte Stellenkarten fehlen');
 return unique(matches.map(m=>{const href=link(m[1],s),segment=html.slice(m.index,m.index+2600),city=text(segment.match(/class="elementor-icon-box-title">[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/)?.[1]||'');if(!city&&shouldFetchMarketingDetail(text(m[2])))fail('SchwörerHaus: Karten-Arbeitsort fehlt');return record(hash(href).slice(0,16),m[2],href,s,{locations:city?[{label:city}]:[]});}));
}
export function parseSchwoererDetail(html,r,s){
 const j=schema(html),body=text(html);if(!j||text(j.title)!==r.title||link(j.url,s)!==r.url||!r.locations?.some(l=>l.label==='Hohenstein-Oberstetten'))fail('SchwörerHaus: Detailidentität/konkreter Arbeitsort fehlt');
 const tasks=between(body,/Was Sie schaffen werden/i,/Worauf Sie bauen können/i),profile=between(body,/Können ist Ihr Fundament/i,/Jetzt bewerben|Bei Fragen zu SchwörerHaus/i);
 // Empty ACF deadline renders Unix epoch, earlier than its 2026 publication.
 const deadline=j.validThrough==='1970-01-01'&&/^20\d\d-/.test(j.datePosted||'')?null:j.validThrough||null;
 return {...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:'Hohenstein-Oberstetten',city:'Hohenstein-Oberstetten',region:'Baden-Württemberg',country:'DE'}],date_posted:j.datePosted||null,valid_through:deadline};
}

export async function fetchTrade(source,client,first,checkRobots,previous,now){
 let jobs;const type=source.detail_template;
 if(type==='emil-public')jobs=parseEmilFeed(JSON.parse(first.body),source);
 else if(type==='hama-public')jobs=parseHamaList(JSON.parse(first.body),source);
 else if(type==='stihl-public'){
  const initial=parseStihlPage(JSON.parse(first.body),source);jobs=initial.jobs;
  if(jobs.length!==Math.min(30,initial.total))fail('STIHL: abgeschnittene erste Seite');
  for(let offset=30;offset<initial.total;offset+=30){const next=new URL(source.endpoint);next.searchParams.set('offset',String(offset));await checkRobots(source,next.href);const p=parseStihlPage(JSON.parse((await client.get(next.href,{hosts:source.allowed_hosts})).body),source);if(p.total!==initial.total||p.jobs.length!==Math.min(30,initial.total-offset))fail('STIHL: geänderte/unvollständige Pagination');jobs.push(...p.jobs);}
  unique(jobs);if(jobs.length!==initial.total)fail('STIHL: Gesamtliste unvollständig');
 }else if(type==='walz-atom'){
  const list=parseWalzList(first.body,source);jobs=list.jobs;await checkRobots(source,list.feed);checkWalzAtom((await client.get(list.feed,{hosts:source.allowed_hosts})).body,jobs,source);
 }else if(type==='schwoerer-native')jobs=parseSchwoererList(first.body,source);
 else fail('Ungeprüfte Handels-/Industriequelle');
 const raw_count=jobs.length,observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
 for(let i=0;i<jobs.length;i++){const r=jobs[i];if(r.description||!shouldFetchMarketingDetail(r.title)||training(r.title))continue;
  if(!['walz-atom','schwoerer-native'].includes(type))continue;
  if(reusableDetail(previous,r,source.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
  await checkRobots(source,r.url);let d;try{d=await client.get(r.url,{hosts:source.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){r.closed=true;continue;}throw e;}
  jobs[i]=(type==='walz-atom'?parseWalzDetail:parseSchwoererDetail)(d.body,r,source);detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return{status:'complete',jobs:jobs.filter(j=>!training(j.title)&&!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count,etag:null,last_modified:null};
}
