import {plain,decode,hash} from '../../lib/safe.js';
import {PartialError} from '../http.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
const fail=m=>{throw new PartialError('Arbeitgeber-Watch: '+m);};
const text=v=>plain(v||'').replace(/\s+/g,' ').trim();
const profiles={
 'wiedenmann-watch':['wiedenmann','https://wiedenmann.com/karriere/'],
 'centrotherm-watch':['centrotherm','https://www.centrotherm.de/de/karriere/offene-stellen'],
 'suedpack-watch':['suedpack','https://career.suedpack.com/de?reset_search=1']
};
function exactLink(v,s){const u=new URL(decode(v),s.board_url);if(u.protocol!=='https:'||u.username||u.password||!s.allowed_hosts.includes(u.hostname))fail('fremde Stellenreferenz');return u.href;}
function unique(a){if(new Set(a.map(j=>j.id)).size!==a.length)fail('doppelte Stellenidentität');return a;}
function accordionBody(block){const opening=block.match(/<div class="et_pb_toggle_content clearfix">/);if(!opening)fail('Accordion-Inhalt fehlt');const start=opening.index+opening[0].length,scan=/<\/?div\b[^>]*>/g;scan.lastIndex=start;let depth=1;for(let m;(m=scan.exec(block));){depth+=m[0].startsWith('</')?-1:1;if(!depth)return block.slice(start,m.index);}fail('Accordion-Inhalt abgeschnitten');}
export function parseWatchList(html,s){
 if(!html.includes('</html>'))fail('abgeschnittene Liste');
 const type=s.detail_template;
 if(type==='wiedenmann-watch'){
  const start=html.indexOf('et_pb_module et_pb_accordion et_pb_accordion_0');if(start<0||!html.includes('Karriere'))fail('geprüfte Karriere-Accordion fehlt');
  const end=html.indexOf('et_pb_accordion_1',start+60);if(end<0)fail('Abschnittsgrenze fehlt');
  const part=html.slice(start,end),heads=[...part.matchAll(/<h5 class="et_pb_toggle_title"[^>]*>([\s\S]*?)<\/h5>/g)];
  const jobs=heads.flatMap((m,i)=>{const title=text(m[1]);if(!title)return[];const block=accordionBody(part.slice(m.index,heads[i+1]?.index||part.length)),refs=[...new Set([...block.matchAll(/href="([^"]+\.pdf)"/g)].map(v=>exactLink(v[1],s)))];if(refs.length!==1)fail('eindeutiges Stellen-PDF fehlt');return[{id:hash(refs[0]).slice(0,20),title,url:refs[0],description:'',date_posted:null,locations:[]}];});
  if(!jobs.length)fail('leeres Accordion ungeprüft');return unique(jobs);
 }
 if(type==='centrotherm-watch'){
  if(!text(html).includes('Stellenangebote')||/rel="next"|loadMore|Mehr laden/.test(html))fail('unvollständige Stellenliste');
  const cards=[...html.matchAll(/<a class="ResultCard_Root[^"]*" href="(\/de\/karriere\/job\/(\d+))">([\s\S]*?)<\/a>/g)];
  if(!cards.length||cards.length!==(html.match(/<a class="ResultCard_Root/g)||[]).length)fail('Karten unvollständig');
  return unique(cards.map(m=>{const title=text(m[3].match(/Typography_type-headline-100[^>]*>([\s\S]*?)<\/div>/)?.[1]),city=text(m[3].match(/Typography_type-text-90[^>]*>([\s\S]*?)<\/div>/)?.[1]);if(!title||!city)fail('Titel/Arbeitsort fehlt');return{id:m[2],title,url:exactLink(m[1],s),description:'',date_posted:null,locations:[{label:city}]};}));
 }
 if(type==='suedpack-watch'){
  const attrs=html.match(/<section[^>]*id="joboffer_table_container"([^>]*)>/)?.[1],count=attrs?.match(/data-count="(\d+)"/)?.[1],all=attrs?.match(/data-all-count="(\d+)"/)?.[1];
  const articles=[...html.matchAll(/<article class="joboffer_container"[^>]*>([\s\S]*?)<\/article>/g)];
  if(!count||count!==all||articles.length!==Number(all)||!html.includes('class="hidden load_more css_button"'))fail('Rexx-Liste unvollständig/weitere Seite');
  return unique(articles.map(m=>{const a=m[1].match(/<a[^>]*href="([^"]+-[a-z]{2}-j(\d+)\.html)"[^>]*>([\s\S]*?)<\/a>/),place=text(m[1].match(/<span class="job_standort">([\s\S]*?)<\/span>/)?.[1]??m[1].match(/<div class="joblist-component__value joblist-component__location">([\s\S]*?)<\/div>/)?.[1]);if(!a||!place)fail('Rexx-Kartenidentität fehlt');return{id:a[2],title:text(a[3]),url:exactLink(a[1],s),description:'',date_posted:null,locations:[{label:place.replace(/\s*\(D\)$/,'').trim(),...(/\(D\)$/.test(place)?{country:'DE'}:{})}]};}));
 }
 fail('ungeprüftes Template');
}
export function parseWatchDetail(html,j,s){
 const visible=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''),canonical=decode(html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1]||''),title=text(visible.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
 if(!html.includes('</html>')||canonical!==j.url||title!==j.title)fail('Detailidentität verändert');
 if(s.detail_template==='centrotherm-watch'){
  const body=plain(visible),tasks=body.match(/Ihre Aufgaben\s*([\s\S]*?)Ihr Profil/),profile=body.match(/Ihr Profil\s*([\s\S]*?)Was wir bieten/),apply=decode(visible.match(/href="(https:\/\/jobdb\.softgarden\.de\/jobdb\/public\/jobposting\/applyonline\/click\?[^\"]+)"/)?.[1]||'');
  if(!tasks||!profile||new URL(apply||'https://invalid.invalid').searchParams.get('jp')!==j.id)fail('Aufgaben/Profil/Bewerbungs-ID fehlt');
  return{...j,description:'Deine Aufgaben:\n'+tasks[1]+'\nDein Profil:\n'+profile[1],apply_url:exactLink(apply,s)};
 }
 if(s.detail_template==='suedpack-watch'){
  const records=[...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).filter(d=>d['@type']==='JobPosting');
  const d=records[0];if(records.length!==1||d.title!==j.title||d.hiringOrganization?.name!=='SÜDPACK Verpackungen SE & Co. KG'||!d.responsibilities||!d.qualifications)fail('JobPosting/Arbeitgeber/Aufgaben fehlt');
  const apply=j.url.replace(/-j\d+\.html$/,'-f'+j.id+'.html');if(!visible.includes('href="'+apply+'"'))fail('Bewerbungsidentität fehlt');
  const places=(Array.isArray(d.jobLocation)?d.jobLocation:[d.jobLocation]).map(l=>{const a=l?.address;if(!a?.addressLocality||!a.addressCountry)fail('konkreter Arbeitsort fehlt');return{label:a.addressLocality.replace(/\s*\(D\)$/,''),country:a.addressCountry};});
  return{...j,locations:places,description:'Deine Aufgaben:\n'+plain(d.responsibilities)+'\nDein Profil:\n'+plain(d.qualifications),apply_url:apply,date_posted:d.datePosted||null,valid_through:d.validThrough||null,employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit',INTERN:'Praktikum'})[d.employmentType]||null};
 }
 fail('PDF-Stelle benötigt gesonderte Detailprüfung');
}
export async function fetchWatch(s,client,first,robots,previous={},now){
 const approved=profiles[s.detail_template];if(!approved||s.company_id!==approved[0]||s.endpoint!==approved[1])fail('nicht freigegebene Quellenkette');
 const jobs=parseWatchList(first.body,s),observed_ids=jobs.map(j=>j.id),detail_cache={},reused_ids=[];
 for(let i=0;i<jobs.length;i++){const j=jobs[i];if(!shouldFetchMarketingDetail(j.title)||/ausbildung|duales studium/i.test(j.title)||s.withheld_job_ids?.includes(j.id))continue;
  // PDF lists are discovery sources: no workplace or role tasks inferred from HQ.
  if(s.detail_template==='wiedenmann-watch')fail('Neue Marketing-PDF-Stelle entdeckt; Aufgaben/Arbeitsort vor Veröffentlichung prüfen');
  if(reusableDetail(previous,j,s.id,now)){reused_ids.push(j.id);detail_cache[j.id]=previous.detail_cache[j.id];continue;}
  await robots(s,j.url);const d=await client.get(j.url,{hosts:s.allowed_hosts});jobs[i]=parseWatchDetail(d.body,j,s);detail_cache[j.id]={fingerprint:hash(j),verified_at:now};
 }
 return{status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(j.id)),raw_count:jobs.length,observed_ids,detail_cache,reused_ids,etag:null,last_modified:null};
}
