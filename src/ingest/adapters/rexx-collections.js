import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

export const rexxBoards={
 'honold-rexx':['honold','https://jobs.honold.net/stellenangebote.html','/'],
 'eura-rexx':['eura-mobil','https://www.euramobil.de/stellenangebote/','/stellenangebote/']
};
const text=v=>plain(v).replace(/\s+/g,' ').trim();
const fail=message=>{throw new PartialError('Rexx: '+message);};

function cards(h,s){
 const matches=[...h.matchAll(/<article class="joboffer_container"[^>]*>([\s\S]*?)<\/article>/g)];
 if(!matches.length||matches.length!==(h.match(/<article class="joboffer_container"/g)||[]).length)
   fail('Stellenkarten unvollständig');
 return matches.map(([,body])=>{
   const link=body.match(/<a [^>]*href="([^"]+-de-j(\d+)\.html)"[^>]*>([\s\S]*?)<\/a>/);
   const place=text(body.match(/<span class="job_standort">([\s\S]*?)<\/span>/)?.[1]||
     body.match(/<div class="joblist-component__value joblist-component__location">([\s\S]*?)<\/div>/)?.[1]);
   if(!link||!place||!text(link[3]))fail('Identität fehlt');
   const url=new URL(decode(link[1])),prefix=rexxBoards[s.detail_template][2];
   if(url.origin!==new URL(s.endpoint).origin||url.username||url.password||!url.pathname.startsWith(prefix)||url.search||url.hash)
     fail('Fremde Detailseite');
   return {id:link[2],title:text(link[3]),url:url.href,place,description:'',date_posted:null};
 });
}

// The public "weiter" button sends the unfiltered form to this read-only
// action. Results are cumulative, so verify the entire prefix at every step.
export async function listRexx(h,s,client,robots){
 const [company,endpoint,base]=rexxBoards[s.detail_template]||[];
 if(!company||s.company_id!==company||s.endpoint!==endpoint)fail('Nicht freigegebene Liste');
 const attrs=h.match(/<section[^>]*id="joboffer_table_container"([^>]*)>/)?.[1];
 const count=Number(attrs?.match(/data-count="(\d+)"/)?.[1]),all=Number(attrs?.match(/data-all-count="(\d+)"/)?.[1]);
 const form=h.match(/<form[^>]+name="list_filter"[\s\S]*?<\/form>/)?.[0];
 const radius=s.detail_template==='honold-rexx';
 if(!h.includes('</html>')||!count||all!==count||count>200||!attrs.includes('data-current-language="de"')||
    !h.includes('var WEB_PATH = \''+base+'\'')||!h.includes('vacancies/js/jobs_load_more.js')||
    !h.includes('count-job-per-page="10"')||!form?.includes('value="job_filter_advanced"')||
    !form.includes('name="filter[volltext]" value=""')||form.includes(' selected=')||
    radius!==form.includes('name="filter[radius_search_range]"'))fail('Abweichender Suchfilter oder Seitenumfang');
 let rows=cards(h,s);
 if(rows.length!==Math.min(count,10)||count>10&&!h.includes('data-next-page="2"'))fail('Unvollständige erste Seite');
 const action=new URL(base+'vacancies/ajax/xml_http_vacancy_load_requests.php',endpoint).href;
 const filter=new URLSearchParams({reset_search:'0',search_mode:'job_filter_advanced','filter[volltext]':''});
 if(radius){
   if(!form.includes('name="filter[radius_search_location]" value=""')||
      !/<select name="filter\[radius_search_range\]"[^>]*>\s*<option value="10"/.test(form))fail('Umkreisfilter geändert');
   filter.set('filter[radius_search_location]','');filter.set('filter[radius_search_range]','10');
 }
 for(let page=2;page<=Math.ceil(count/10);page++){
   await robots(s,action);
   const body=new URLSearchParams({f:'load_vacancy_xhr',p0:page,p1:filter.toString(),p2:count,p3:count,p4:'de',glimpse:''}).toString();
   const response=await client.get(action,{hosts:s.allowed_hosts,method:'POST',body,headers:{'content-type':'application/x-www-form-urlencoded; charset=UTF-8'}});
   const data=JSON.parse(response.body);
   if(Number(data.countitems)!==count||Number(data.next_page)!==page+1||!Array.isArray(data.items)||
      data.items.length!==Math.min(count,page*10))fail('Unvollständige Folgeseite');
   const next=data.items.map(item=>{
     const list=cards(item.job_plh,s),r=list[0];
     if(list.length!==1||r.id!==String(item.stellen_id)||text(item.stellenbezeichnung)!==r.title||item.sprache!=='de')
       fail('Abweichende Stellenidentität');
     return r;
   });
   if(hash(next.slice(0,rows.length))!==hash(rows))fail('Stellenliste während Abruf verändert');
   rows=next;
 }
 if(rows.length!==count||new Set(rows.map(r=>r.id)).size!==count)fail('Unvollständige oder doppelte Liste');
 return rows;
}

export function parseRexxDetail(h,r,s){
 const [d,...rest]=[...h.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
   .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const apply=r.url.replace('-j'+r.id+'.html','-f'+r.id+'.html');
 if(!h.includes('</html>')||h.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1]!==r.url||
    text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==r.title||rest.length||text(d?.title)!==r.title||
    !h.includes('href="'+apply+'"'))fail('Fehlende Detail- oder Bewerbungsidentität');
 const eura=s.detail_template==='eura-rexx',employer=d.hiringOrganization?.name;
 if(eura?employer!=='Eura Mobil GmbH':!/\bHonold\b/i.test(employer||''))fail('Abweichender Arbeitgeber');
 const a=d.jobLocation?.address;
 if(!a?.addressLocality||a.addressCountry!=='DE'||text(a.addressLocality)!==r.place||!/^\d{5}$/.test(a.postalCode))
   fail('Arbeitsort widersprüchlich');
 const city=a.addressLocality==='Neu Ulm'&&a.postalCode.startsWith('892')?'Neu-Ulm':a.addressLocality;
 // Honold puts benefits into responsibilities on some pages. Require
 // the visible role headings instead of silently assigning benefit keywords.
 const body=text(h),visibleTasks=body.match(/(?:Deine|Ihre) Aufgaben(?:\s*:|\s+bei uns)(.{35,5000}?)(?:Dein|Ihr) Profil/i);
 const visibleProfile=body.match(/(?:Dein|Ihr) Profil\s*:?\s*(.{30,4000}?)(?:Wir bieten|Das bieten|Deine Vorteile)/i);
 const tasks=eura?text(d.responsibilities):visibleTasks?.[1],profile=eura?text(d.qualifications):visibleProfile?.[1];
 if(!tasks||!profile||tasks.length<30||profile.length<30)fail('Aufgaben und Profil überprüfen');
 return {...r,apply_url:apply,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,
   locations:[{city,label:city,region:a.addressRegion,country:'DE'}],date_posted:d.datePosted||null,
   valid_through:d.validThrough||null,employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit',INTERN:'Praktikum'})[d.employmentType]||null};
}

export async function fetchRexx(s,client,first,robots,previous={},now){
 const jobs=await listRexx(first.body,s,client,robots),observed_ids=jobs.map(r=>r.id),reused_ids=[],detail_cache={};
 for(const [i,r] of jobs.entries()){
   if(!shouldFetchMarketingDetail(r.title)||/ausbildung|duales studium/i.test(r.title))continue;
   if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
   await robots(s,r.url);
   const d=await client.get(r.url,{hosts:s.allowed_hosts});
   jobs[i]=parseRexxDetail(d.body,r,s);
   detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return {status:'complete',jobs:jobs.filter(r=>!reused_ids.includes(r.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
