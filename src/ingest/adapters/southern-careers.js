import {createHash} from 'node:crypto';
import {XMLValidator} from 'fast-xml-parser';
import {plain,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

export const southernBoards={
 'solidus-pdf':['solidus','https://www.solidus.info/karriere/'],
 'waldsee-pdf':['3d-model','https://www.3d-model.com/de-de/unternehmen/karriere'],
 'klassik-hrworks':['feed-48a80b4f2e0aa3f2','https://jobs.klassikradio.de/de'],
 'vfb-pdf':['vfb-stuttgart','https://www.vfb.de/de/1893/aktuell/jobs/jobs/'],
 'columbus-roles':['feed-06975581894d266e','https://www.columbus-interactive.de/ueber-uns/stellenangebote']
};
const text=v=>plain(v).replace(/\s+/g,' ').trim();
const visible=v=>v.replace(/<(script|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
const fail=m=>{throw new PartialError('Süddeutschland: '+m);};
const item=(id,title,url)=>({id,title:text(title),url,description:'',date_posted:null});

export function parseSouthernList(html,s,xml){
 const [company,site]=southernBoards[s.detail_template]||[],h=visible(html);
 if(!company||company!==s.company_id||site!==s.endpoint||!h.includes('</html>')||h.includes('rel="next"'))
   fail('Stellenübersicht unvollständig');
 let count,jobs;
 if(s.detail_template==='solidus-pdf'){
   if(!h.includes('OFFENE STELLEN</h2>')||!h.includes('Arbeiten bei Solidus'))fail('Solidus: Stellenbereich fehlt');
   const cards=new Map();
   const links=[...h.matchAll(/<a [^>]*href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/g)];
   if(links.length!==(h.match(/href="[^"]+\.pdf"/g)||[]).length)fail('Solidus: PDF-Link fehlt');
   for(const [,url,body] of links){
     const title=text(body).match(/^Stellenbeschreibung (.+)$/)?.[1];
     if(!title||!/^https:\/\/www\.solidus\.info\/wp-content\/uploads\/\d{4}\/\d\d\/Stellenanzeige[-_][\w-]+\.pdf$/.test(url)||
       cards.has(url)&&cards.get(url).title!==title)fail('Solidus: unklare PDF-Zuordnung');
     // The employer repeats one identical card in both responsive listings.
     cards.set(url,item(hash(url).slice(0,20),title,url));
   }
   jobs=[...cards.values()];count=cards.size;
 }else if(s.detail_template==='waldsee-pdf'){
   const section=h.split('Schau dir unsere aktuellen Stellenangebote an')[1]?.split('Theorie trifft Praxis');
   if(section?.length!==2)fail('Bad Waldsee: Abschnitt nicht bestätigt');
   const part=section[0];
   count=(part.match(/href="[^"]+\.pdf"/g)||[]).length;
   jobs=[...part.matchAll(/<p>([^<>]+)<\/p>((?:(?!<p>|\.pdf")[\s\S]){1,2400}?)href="(https:\/\/www\.3d-model\.com\/wp-content\/uploads\/\d{4}\/\d\d\/Stellenausschreibung_[a-zA-Z0-9_-]+\.pdf)"/g)]
     .map(([,title,,url])=>item(hash(url).slice(0,20),title,url));
 }else if(s.detail_template==='vfb-pdf'){
   // Only the employer section. Exclude the rehabilitation clinic and external vendors.
   const part=h.match(/<h2>Stellenangebote<\/h2>([\s\S]*?)<h2>Stellenangebote VfB Reha-Welt<\/h2>/)?.[1];
   if(!part)fail('VfB: Bereich fehlt');
   count=(part.match(/data-icon="download"/g)||[]).length;
   jobs=[...part.matchAll(/<\/strong>\s*([^<>]+)<br \/>\s*<a href="(\/\?proxy=redaktion\/downloads\/verein\/jobs\/\d{4}\/[A-Za-z0-9_\-]+\.pdf)"[^>]*data-icon="download">Ausschreibung [^<]+<\/a>/g)]
    .map(([,title,path])=>item(hash(path).slice(0,20),title,new URL(path,site).href));
 }else if(s.detail_template==='columbus-roles'){
   if(!h.includes('rel="canonical" href="'+site+'"'))fail('Columbus: unklare Übersicht');
   const part=h.match(/Aktuelle Stellenangebote<\/div>([\s\S]*?)<h2>Ebenso wichtig:/)?.[1];
   if(!part)fail('Columbus: Stellenabschnitt fehlt');
   count=(part.match(/class="link-box"/g)||[]).length;
   jobs=[...part.matchAll(/<div class="title">([^<]+)<\/div>\s*<\/div>\s*<a href="(\/ueber-uns\/stellenangebote\/([a-z0-9-]+))" class="link-box">/g)]
    .map(([,title,path,id])=>item(id,title,new URL(path,site).href));
 }else{
   // HRworks renders only the first cards. The official post-offer sitemap
   // (not the application-form sitemap) contains the entire ID inventory.
   if(!text(h).includes('Klassik Radio Stellenportal')||!text(h).includes('bereitgestellt von HRworks')||
      XMLValidator.validate(xml)!==true||/<!DOCTYPE|<!ENTITY/i.test(xml)||!xml.trimEnd().endsWith('</urlset>'))
     fail('Klassik Radio: Portal oder Sitemap unvollständig');
   const links=[...h.matchAll(/<a href='\/de\?id=([0-9a-f]{6})'[^>]*class='job-offer-content' title='([^']+)'[^>]*>([\s\S]*?)<\/a>/g)];
   if(!links.length||2*links.length!==(h.match(/class='job-offer-content'/g)||[]).length||
      links.some(m=>text(m[2])!==text(m[3])))fail('Klassik Radio: Karte nicht eindeutig');
   const shown=new Map(links.map(([,id,title])=>[id,title]));
   count=(xml.match(/<url>/g)||[]).length;
   if(count>60||shown.size!==links.length)fail('Klassik Radio: Umfang geändert');
   jobs=[...xml.matchAll(/<url><loc>(https:\/\/jobs\.klassikradio\.de\/\?id=([a-f0-9]{6}))<\/loc><changefreq>weekly<\/changefreq><lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod><\/url>/g)]
     .map(([,url,id,modified])=>({...item(id,shown.get(id)||'',shown.has(id)?site+'?id='+id:url),modified}));
   if([...shown.keys()].some(id=>!jobs.some(r=>r.id===id)))fail('Klassik Radio: Sitemap widerspricht Karten');
 }
 if(!count||count!==jobs.length||new Set(jobs.map(r=>r.id)).size!==count)fail('Leere, doppelte oder abgeschnittene Liste');
 return jobs;
}

export function parseSouthernDetail(html,r,s){
 const h=visible(html),body=text(h);
 const records=[...html.matchAll(/<script[^>]+type=['"]application\/ld\+json['"][^>]*>([\s\S]*?)<\/script>/gi)]
   .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const j=records[0],title=text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
 if(!h.includes('</html>')||!title||r.title&&title!==r.title)fail('Überschrift abweichend');
 if(!r.title&&!shouldFetchMarketingDetail(title))return {...r,title};
 if(s.detail_template==='klassik-hrworks'&&records.length===1&&text(j.title)===title&&
    j.hiringOrganization?.name==='Klassik Radio'&&Array.isArray(j.jobLocation)&&!j.jobLocation.length)
   return {...r,title,needs_detail_review:true};
 if(records.length!==1||text(j.title)!==title||!Number.isFinite(Date.parse(j.datePosted))||
    [j.jobLocation].flat().length!==1)fail('Detailschema unvollständig');
 const a=[j.jobLocation].flat()[0]?.address;
 let roles,links;
 if(s.detail_template==='klassik-hrworks'){
   const site=s.endpoint+'?id='+r.id,apply='de/apply?id='+r.id;
   if(!h.includes("href='"+site+"' rel='canonical'")||!h.includes("href='"+apply+"'")||!body.includes('Bewerben')||
      j.hiringOrganization?.name!=='Klassik Radio'||a?.addressLocality!=='Augsburg'||
      a.addressRegion!=='DE-BY'||a.postalCode!=='86150'||!body.includes('86150 Augsburg, Deutschland'))
     fail('Klassik Radio: unbestätigter Bewerbungsweg oder Arbeitsort');
   roles=body.match(/(?:Das sind )?Deine Aufgaben:?\s+(.+?) (?:Das zeichnet Dich aus|Dein Profil):?\s+(.+?) (?:Was wir Dir bieten|Unser Angebot|Das bieten wir dir)/i);
   links={url:site,apply_url:new URL(apply,site).href,locations:[{city:'Augsburg',country:'DE'}],
     remote_type:body.includes('Hybrides Arbeiten')?'Hybrid':null,
     employment_type:/Werkstudent/i.test(title)?'Werkstudent':({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[j.employmentType]||null};
 }else{
   if(!h.includes('rel="canonical" href="'+r.url+'"')||!body.includes('Bewerbung senden')||
     j.hiringOrganization?.name!=='Columbus Interactive GmbH'||a?.addressLocality!=='Ravensburg'||a.addressCountry!=='DE'||
     !body.includes('Büro nach Ravensburg'))fail('Columbus: Arbeitgeber, Ort oder Bewerbung fehlt');
   roles=body.match(/Diese Aufgaben warten auf dich:\s*(.+?) Das bringst du mit:\s*(.+?) Was du von uns erwarten darfst/);
   // Visible full- or part-time choice takes precedence over a single schema option.
   links={locations:[{city:'Ravensburg',country:'DE'}],remote_type:/Hybrid work/i.test(body)?'Hybrid':null};
 }
 if(!roles||roles[1].length<40||roles[2].length<40)fail('Aufgaben oder Profil fehlen');
 return {...r,...links,title,date_posted:j.datePosted,valid_through:j.validThrough||null,
   description:'Deine Aufgaben:\n'+roles[1]+'\nDein Profil:\n'+roles[2]};
}

// A content change removes the approval immediately. No PDF text, addresses,
// application forms or contact information are copied into public records.
export function reviewedVfbPosting(bytes,r,s){
 if(!Buffer.isBuffer(bytes)||bytes.subarray(0,5).toString()!=='%PDF-')fail('Ungültiges PDF');
 const digest=createHash('sha256').update(bytes).digest('hex');
 const approval=s.reviewed_pdfs?.find(v=>v.url===r.url&&v.sha256===digest&&v.list_title===r.title);
 if(!approval)return {...r,needs_detail_review:true};
 if(s.detail_template==='solidus-pdf')return {...r,title:approval.title,locations:[{city:'Tuttlingen',country:'DE'}],
   employment_type:approval.employment_type,description:'Deine Aufgaben:\n'+approval.tasks};
 if(s.detail_template==='waldsee-pdf')return {...r,title:approval.title,locations:[{city:'Bad Waldsee',country:'DE'}],
   employment_type:approval.employment_type,description:'Deine Aufgaben:\n'+approval.tasks};
 return {...r,title:approval.title,locations:[{city:'Stuttgart',country:'DE'}],employment_type:'Vollzeit',
   description:'Deine Aufgaben:\n'+approval.tasks};
}

export async function fetchSouthern(s,client,first,robots,previous={},now){
 const isRadio=s.detail_template==='klassik-hrworks',isPdf=['vfb-pdf','waldsee-pdf','solidus-pdf'].includes(s.detail_template);
 let xml;
 if(isRadio){
   const u='https://jobs.klassikradio.de/post-offer-sitemap.xml';
   await robots(s,u);
   xml=(await client.get(u,{hosts:s.allowed_hosts})).body;
 }
 const list=parseSouthernList(first.body,s,xml),observed_ids=list.map(j=>j.id),jobs=[],reused_ids=[],detail_cache={};
 for(const r of list){
   if(r.title&&!shouldFetchMarketingDetail(r.title)&&!/growth marketing|partnership management|social media|konzertvermarkter/i.test(r.title))continue;
   if(!isPdf&&reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
   if(isPdf&&!s.reviewed_pdfs?.some(p=>p.url===r.url)){
     jobs.push({...r,needs_detail_review:true});continue;
   }
   await robots(s,r.url);
   const detail=await client.get(r.url,{hosts:s.allowed_hosts,binary:isPdf});
   jobs.push(isPdf?reviewedVfbPosting(detail.body,r,s):parseSouthernDetail(detail.body,r,s));
   if(!isPdf)detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return {status:'complete',jobs,observed_ids,reused_ids,detail_cache,raw_count:list.length,etag:null,last_modified:null};
}
