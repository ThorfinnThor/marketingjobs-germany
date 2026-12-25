import {XMLValidator} from 'fast-xml-parser';
import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';
import {reusableDetail} from '../detail-cache.js';

const origin='https://www.fischerappelt.de';
const sitemap=origin+'/sitemap_sections_5_0.xml';
const text=v=>plain(v).replace(/\s+/g,' ').trim();
const visible=h=>h.replace(/<(script|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
const fail=m=>{throw new PartialError('fischerAppelt: '+m);};

// The corporate page only renders the first cards. Cross-check those against
// the public jobs sitemap. A slug may have been reused for a different title.
export function parseFischerList(html,xml){
 const h=visible(html);
 if(!h.includes('rel="canonical" href="'+origin+'/karriere/jobs"')||!h.includes('</html>')||
    XMLValidator.validate(xml)!==true||/<!DOCTYPE|<!ENTITY/i.test(xml)||!xml.trimEnd().endsWith('</urlset>'))
   fail('Stellenübersicht oder Sitemap unvollständig');
 const cards=[...h.matchAll(/<a [^>]+jobTeaser__link"[^>]+href="(\/jobs\/[a-z0-9_-]+)"[^>]*>([\s\S]*?)<\/a>/g)];
 if(!cards.length||cards.length!==(h.match(/jobTeaser__link"/g)||[]).length||new Set(cards.map(m=>m[1])).size!==cards.length)
   fail('Unvollständige Kartensammlung');
 const listed=new Map(cards.map(([,path,body])=>{
   const title=text(body.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1]);
   if(!title||!body.includes('jobTeaser__companies')||!body.includes('jobTeaser__locations'))fail('Unvollständige Karte');
   return [origin+path,{title,card:text(body)}];
 }));
 const jobs=[...xml.matchAll(/<url><loc>(https:\/\/www\.fischerappelt\.de\/jobs\/([a-z0-9_-]+))<\/loc><lastmod>([^<]+)<\/lastmod>[\s\S]*?<\/url>/g)]
  .map(([,url,id,modified])=>{
    if(!Number.isFinite(Date.parse(modified)))fail('Sitemap-Änderungsdatum ungültig');
    return {id,url,modified,...listed.get(url)};
  });
 const paths=new Set(jobs.map(j=>j.url));
 if(!jobs.length||jobs.length!==(xml.match(/<url>/g)||[]).length||paths.size!==jobs.length||
    [...listed.keys()].some(url=>!paths.has(url))||jobs.length>200)
    fail('Sitemap und sichtbare Stellen widersprechen sich');
 return jobs;
}

export function parseFischerDetail(html,r,s){
 const h=visible(html),body=text(h);
 const records=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const j=records[0],title=text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
 const employer=j?.hiringOrganization?.name;
 if(!h.includes('</html>')||!h.includes('rel="canonical" href="'+r.url+'"')||records.length!==1||
    !title||title!==text(j.title).replace(/\*\*/g,'')||r.title&&title!==r.title||
    !employer||!body.includes(employer)||r.card&&!r.card.includes(employer)||
    !/form__toggle"[^>]*><span class="button__label">(?:Hier (?:klassisch )?bewerben|Let's talk)<\/span>/.test(decode(h))||
    !Number.isFinite(Date.parse(j.datePosted)))fail('Stellenidentität oder Bewerbung fehlt');
 const locations=[j.jobLocation].flat().map(l=>{
   const a=l?.address,place=a?.addressLocality;
   if(!place||a.addressCountry!=='Deutschland'||!/^\d{5}$/.test(a.postalCode)||!body.includes(place)||r.card&&!r.card.includes(place))
     fail('Unklarer Tätigkeitsort');
   if(place==='Frankfurt'&&!/^60/.test(a.postalCode))fail('Frankfurt ohne eindeutige PLZ');
   return {city:place==='Frankfurt'?'Frankfurt am Main':place,country:'DE'};
 });
 const result={id:r.id,title,url:r.url,locations,date_posted:j.datePosted,valid_through:j.validThrough||null,
   employment_type:/Praktikant/i.test(title)?'Praktikum':body.includes(' full-time ')?'Vollzeit':null};
 let tasks,profile;
 if(employer==='PUK agency'){
   tasks=body.match(/Was du mitbringst (.+?) Was dich erwartet (.+?) Deine Benefits bei uns/);
 }else if(employer==='fischerAppelt, relations'){
   tasks=body.match(/Was dich erwartet (.+?) Was du mitbringst (.+?) Warum wir die beste Wahl sind/);
 }else if(employer==='fischerAppelt AG'){
   profile=body.match(/Das bringt du mit: Dein Profil (.+?) Das erwartet dich bei uns: Dein Aufgabenbereich (.+?) Deine Benefits bei uns/);
 }else if(employer==='fischerAppelt, live marketing'){
   profile=body.match(/Was du mitbringst (.+?) Was dich erwartet .+? Deine täglichen Aufgaben (.+?) Warum wir die beste Wahl sind/);
 }
 const sections=tasks||profile;
 if(!Object.hasOwn(s.agency_companies,employer)||!sections||sections[1].length<40||sections[2].length<40)
   return {...result,description:'',needs_detail_review:true};
 return {...result,verified_agency:employer,description:'Deine Aufgaben:\n'+sections[tasks?1:2]+'\nDein Profil:\n'+sections[tasks?2:1]};
}

export async function fetchFischer(s,client,first,robots,previous={},now){
 if(s.company_id!=='fischerappelt'||s.endpoint!==origin+'/karriere/jobs'||s.jobs_sitemap!==sitemap)fail('Unbekannte Quelle');
 await robots(s,sitemap);
 const xml=(await client.get(sitemap,{hosts:s.allowed_hosts})).body;
 const rows=parseFischerList(first.body,xml),observed_ids=rows.map(r=>r.id),jobs=[],reused_ids=[],detail_cache={};
 for(const r of rows){
   const label=r.title||r.id.replace(/[-_]/g,' ');
   if(!shouldFetchMarketingDetail(label)&&!/content creator|social media|marketing|\bseo\b|\bsea\b/i.test(label))continue;
   if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
   await robots(s,r.url);
   const detail=(await client.get(r.url,{hosts:s.allowed_hosts})).body;
   jobs.push(parseFischerDetail(detail,r,s));
   detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return {status:'complete',jobs,observed_ids,reused_ids,detail_cache,raw_count:rows.length,etag:null,last_modified:null};
}
