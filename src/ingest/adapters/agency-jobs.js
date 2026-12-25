import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';
import {reusableDetail} from '../detail-cache.js';

export const agencyBoards={
 'squadt-jobs':['feed-da56d22edd0bb193','https://squadt.com/karriere/'],
 'construktiv-jobs':['construktiv','https://construktiv.de/jobs/'],
 'sf-jobs':['scholz-friends','https://www.s-f.family/jobs'],
 'ommax-jobs':['ommax','https://www.ommax.com/de_de/karriere/stellenangebote-bei-ommax']
};
const text=v=>plain(v).replace(/\s+/g,' ').trim();
const visible=h=>h.replace(/<(script|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
const fail=m=>{throw new PartialError('Agentur: '+m);};
const item=(id,title,url,extra={})=>({id,title:text(title),url,description:'',date_posted:null,...extra});

export function parseAgencyJobs(html,s){
 const [company,site]=agencyBoards[s.detail_template]||[],h=visible(html);
 if(!company||company!==s.company_id||site!==s.endpoint||!h.includes('</html>')||
    !h.includes('rel="canonical" href="'+site+'"')||company!=='scholz-friends'&&/rel="next"|class="(?:[^"]*\s)?pagination\b/i.test(h))
   fail('Unbekannter oder unvollständiger Stellenbereich');
 let count,jobs;
 if(s.detail_template==='squadt-jobs'){
   // The accordion contains archived positions, including unexpired-looking
   // job pages. Only cards preceding this explicit boundary are open.
   const split=h.split(/<details\b[^>]*>\s*<summary\b[^>]*>\s*<div\b[^>]*>Ältere Stellenanzeigen ansehen<\/div><\/summary><div id="disabled_jobs"/);
   if(split.length!==2||!text(split[0]).includes('Welches Berufslevel passt zu dir?'))fail('squadt: Archivgrenze fehlt');
   count=(split[0].match(/class="ct-link job-list-item"/g)||[]).length;
   jobs=[...split[0].matchAll(/<a [^>]+class="ct-link job-list-item" href="(https:\/\/squadt\.com\/karriere\/([a-z0-9-]+)\/)"[^>]*>([\s\S]*?)<\/a>/g)]
     .map(([,href,id,card])=>{
       const title=card.match(/class="ct-code-block"[^>]*>([^<]+)<div [^>]*>([^<]+)<\/div>/);
       if(!title||!card.includes('class="chip-jobs-category"'))fail('squadt: Stellenkarte geändert');
       return item(id,title[1]+' '+title[2],href);
     });
 }else if(company==='construktiv'){
   const lists=[...h.matchAll(/data-page="(\d+)" data-pages="(\d+)" data-listing-source="const_vacanc(?:y_departments|ies_by_department)"/g)];
   if(lists.length<2||lists.some(m=>m[1]!=='0'||m[2]!=='0'))fail('construktiv: neue Pagination');
   const links=[...h.matchAll(/<a href="(https:\/\/construktiv\.de\/jobs\/\d+-[^"]+)" class="jet-engine-listing-overlay-link/g)].map(m=>m[1]);
   count=(h.match(/class="jet-engine-listing-overlay-wrap" data-url=/g)||[]).length;
   jobs=[...h.matchAll(/class="jet-engine-listing-overlay-wrap" data-url="(https:\/\/construktiv\.de\/jobs\/(\d+)-[a-z0-9-]+\/)"[\s\S]*?<h4 [^>]+>([\s\S]*?)<\/h4>/g)]
     .map(([,href,id,title])=>item(id,title,href));
   if(links.length!==jobs.length||jobs.some((j,i)=>j.url!==links[i]))fail('construktiv: Bewerbungslink stimmt nicht mit Karte überein');
 }else if(company==='scholz-friends'){
   if(!h.includes('/jobs/application/initiative-'))fail('Scholz & Friends: Listenende fehlt');
   count=(h.match(/class="link" href="\/jobs\//g)||[]).length;
   jobs=[...h.matchAll(/class="link" href="(\/jobs\/[a-z0-9-]+-(\d+))"[^>]*>([\s\S]*?)<\/a>/g)]
     .map(([,href,id,body])=>{
       const title=body.match(/<span class="label typo-headline-primary-sm"[^>]*>([\s\S]*?)<\/span>/)?.[1];
       const place=text(body.match(/<span class="typo-body-md"[^>]*>([\s\S]*?)<\/span>/)?.[1]).split(',')[0];
       if(!place)fail('Scholz & Friends: Arbeitsort fehlt');
       return item(id,title,new URL(href,site).href,{place});
     });
 }else{
   count=(h.match(/class="job-table-title"/g)||[]).length;
   jobs=[...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].filter(m=>m[1].includes('class="job-table-title"')).map(([,card])=>{
     const links=[...card.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
     const url=links[0]?.[1],id=url?.slice(site.length+1),location=text(links[2]?.[2]);
     if(!url?.startsWith(site+'/')||!/^[a-z0-9-]+$/.test(id)||links.length!==4||links.some(m=>m[1]!==url)||!card.includes('data-label="Location"')||!location)
       fail('OMMAX: Identität oder Standort fehlt');
     const locations=location.split(/,\s*/).filter(city=>['München','Berlin'].includes(city)).map(city=>({city,country:'DE'}));
     return item(id,links[0][2],url,{locations});
   });
 }
 if(!count||count!==jobs.length||jobs.some(r=>!r.title)||new Set(jobs.map(r=>r.id)).size!==count)
   fail('Stellenliste leer, abgeschnitten oder doppelt');
 return jobs;
}

export function parseAgencyDetail(html,r,s){
 const h=visible(html),body=text(h);
 const canonical=decode(h.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1]||'');
 if(!h.includes('</html>')||canonical!==r.url||text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==r.title)
   fail('Stellenidentität geändert');
 let links,sections;
 if(s.detail_template==='squadt-jobs'){
   const postings=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
     .flatMap(m=>{const d=JSON.parse(m[1]);return d['@graph']||[d];}).filter(j=>j['@type']==='JobPosting');
   const j=postings[0],address=j?.jobLocation?.address;
   const alias=r.id==='online-marketing-manager-projektmanagement-consulting'&&
     r.title==='Projektmanager/Consultant im Online Marketing (m/w/d)'&&
     text(j?.title)==='Online Marketing Manager im Projektmanagement/Consulting (m/w/d)';
   if(postings.length!==1||!alias&&text(j.title)!==r.title||j.hiringOrganization?.name!=='squadt GmbH'||
      !body.includes('Jetzt bewerben')||!h.includes('for="label-file_lebenslauf"')||
      !Number.isFinite(Date.parse(j.validThrough))||!Number.isFinite(Date.parse(j.datePosted))||
      address?.addressLocality!=='Bielefeld'||address.addressCountry!=='Deutschland'||!body.includes('33602 Bielefeld'))
     fail('squadt: Identität, Datum oder Bewerbung fehlt');
   const role=body.match(/Klingt das ganz nach dir\? (.+?) Bist du bereit für neue Herausforderungen\? (.+?) Lust auf das nächste Level\?/);
   const remote=j.jobLocationType==='TELECOMMUTE'&&/^(Deutschland|Germany)$/.test(j.applicantLocationRequirements?.name)&&body.includes('Remote possible');
   sections=role&&[role[0],role[2],role[1]];
   links={locations:[{city:'Bielefeld',country:'DE'}],remote_type:remote?'Remote':null,eligible_countries:remote?['DE']:[],
     date_posted:j.datePosted,valid_through:j.validThrough};
 }else if(s.detail_template==='construktiv-jobs'){
   const records=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
     .flatMap(m=>JSON.parse(m[1])['@graph']||[]).filter(j=>j['@type']==='JobPosting');
   const j=records[0],apply=r.url+'bewerben/';
   if(records.length!==1||text(j.title)!==r.title||j.hiringOrganization?.['@id']!=='https://construktiv.de/#organization'||
      j.directApply!==true||!h.includes('href="'+apply+'"')||!body.includes('Jetzt bewerben'))fail('construktiv: Bewerbung oder Schema abweichend');
   const locations=[j.jobLocation].flat().map(l=>{
     const a=l?.address;
     if(!a?.addressLocality||a.addressCountry!=='DE'||!/^\d{5}$/.test(a.postalCode)||!body.includes(a.addressLocality))fail('construktiv: Arbeitsort nicht gesichert');
     return {city:a.addressLocality,country:'DE'};
   });
   const schedule=[j.employmentType].flat();
   sections=text(j.description).match(/Deine Aufgaben(.+?)So überzeugst du uns(.+?)Was wir dir bieten/i);
   links={locations,apply_url:apply,date_posted:j.datePosted||null,valid_through:j.validThrough||null,
     employment_type:/Werkstudent/i.test(r.title)?'Werkstudent':schedule.length===1?({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[schedule[0]]||null:null};
 }else if(s.detail_template==='sf-jobs'){
   const apply=new URL(r.url).pathname.replace('/jobs/','/jobs/application/');
   if(!['Berlin','Hamburg','Stuttgart'].includes(r.place)||!body.includes('Standort '+r.place)||
      !h.includes('href="'+apply+'"')||!body.includes('Bewirb dich jetzt'))fail('Scholz & Friends: Standort oder Bewerbung fehlt');
   sections=body.match(/Was du bei uns machst:(.+?)Das bringst du mit:(.+?)Das bringen wir mit:/i);
   links={locations:[{city:r.place,country:'DE'}],apply_url:new URL(apply,r.url).href,
     employment_type:body.includes('Vertragsart Student Assistant')?'Werkstudent':body.includes('Arbeitszeit Vollzeit')?'Vollzeit':null,
     remote_type:body.includes('Hybrides Arbeiten')?'Hybrid':null};
 }else if(s.detail_template==='ommax-jobs'){
   const position=h.match(/name="job_position_id" value="(\d+)"/)?.[1];
   if(!position||!h.includes('data-job-application-form')||!body.includes('Bewirb dich')||!r.locations.length)
     fail('OMMAX: Bewerbungsidentität unklar');
   sections=body.match(/Wen wir suchen:(.+?)Was Du mitbringst:(.+?)Was Dich erwartet:/i);
   links={position_id:position,employment_type:/^Intern\b/.test(r.title)?'Praktikum':null};
 }
 if(!sections||sections[1].length<30||sections[2].length<30)fail('Aufgaben oder Profil fehlen');
 return {...r,...links,description:'Deine Aufgaben:\n'+sections[1]+'\nDein Profil:\n'+sections[2]};
}

export async function fetchAgency(s,client,first,robots,previous={},now){
 const jobs=parseAgencyJobs(first.body,s),reused_ids=[],detail_cache={};
 if(s.detail_template==='sf-jobs'){
   let h=first.body;
   const pages=[...h.matchAll(/class="page typo-body-md-bold(?: page--active)?" href="(\/jobs(?:\?page=\d+)?)"[^>]*>(\d+)<\/a>/g)];
   if(!pages.length||pages.length>12)fail('Scholz & Friends: Seitenzahl fehlt');
   for(const [index,[,path,num]] of pages.entries()){
     if(Number(num)!==index+1||path!==(index?'/jobs?page='+num:'/jobs'))fail('Scholz & Friends: Seitensprung');
     if(index){
       const url=new URL(path,s.endpoint).href;
       await robots(s,url);
       h=(await client.get(url,{hosts:s.allowed_hosts})).body;
       jobs.push(...parseAgencyJobs(h,s));
     }
     if(!h.includes('page--active" href="'+path+'" aria-current="page"')||
        (index+1<pages.length?!h.includes('href="/jobs?page='+(index+2)+'" rel="next"'):h.includes('rel="next"')))
       fail('Scholz & Friends: Seitennavigation geändert');
   }
 }
 const observed_ids=jobs.map(r=>r.id);
 if(new Set(observed_ids).size!==jobs.length)fail('Doppelte Stellen über mehrere Seiten');
 for(const [i,r] of jobs.entries()){
   if(/Ausbildung|Duales Studium/i.test(r.title)||!shouldFetchMarketingDetail(r.title)&&!/content creat(?:or|ion)/i.test(r.title)||
      s.detail_template==='ommax-jobs'&&/consultant.*strategy/i.test(r.title)&&!/marketing|paid media|crm|seo/i.test(r.title)||
      r.place==='Zürich'||r.locations?.length===0){r.locations=[];continue;}
   if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
   await robots(s,r.url);
   const detail=await client.get(r.url,{hosts:s.allowed_hosts});
   jobs[i]=parseAgencyDetail(detail.body,r,s);
   detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return {status:'complete',jobs:jobs.filter(r=>!reused_ids.includes(r.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
