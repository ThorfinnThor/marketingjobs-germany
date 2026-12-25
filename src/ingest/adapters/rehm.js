import {plain,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

export const rehmBoard='https://www.rehm-group.com/karriereportal/stellenangebote.html';
export const rehmConfig='https://cs-assets.b-ite.com/rehm-thermal-systems/jobs-api/alle-stellenangebote-rts-v5.min.js';
const search='https://jobs.b-ite.com/api/v1/postings/search';
const origin='https://karriere.rehm-group.com';
const fail=message=>{throw new PartialError('Rehm: '+message);};

export function parseRehmPage(data,offset){
 const rows=data.jobPostings,total=data.page?.total;
 if(!Number.isInteger(total)||total<0||total>500||data.page.offset!==offset||!Array.isArray(rows)||
    offset+rows.length>total||!rows.length&&offset<total)fail('Unvollständige Suchseite');
 return rows.map(j=>{
   if(!/^[a-f0-9]{40}$/.test(j.id)||j.id!==j.rootHash||!plain(j.title)||j.employer?.name!=='Rehm Thermal Systems GmbH'||
      j.custom?.unternehmen!=='rts'||!Array.isArray(j.custom.reiter)||!j.custom.reiter.includes('stellenangebote')||
      j.url!==origin+'/jobposting/'+j.id+'0'||j.applyUrl!==origin+'/de/jobposting/'+j.id+'0/apply')
     fail('Abweichender Arbeitgeber, Filter oder Link');
   const a=j.address;
   return {id:j.id,title:plain(j.title),description:'',url:j.url,apply_url:j.applyUrl,
     locations:a?.city&&a.country==='de'?[{city:a.city,country:'DE'}]:[],
     date_posted:null,valid_through:j.endsOn||null,revision:j.modifiedOn||null};
 });
}

export function parseRehmDetail(h,r){
 const records=[...h.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
   .map(m=>JSON.parse(m[1])).filter(d=>d['@type']==='JobPosting');
 const j=records[0],a=j?.jobLocation?.address;
 if(!h.includes('</html>')||records.length!==1||!h.includes('href="'+r.apply_url+'"')||
    !h.includes('href="'+origin+'/jobposting/'+r.id+'" rel="canonical"')||
    j.identifier?.value!==r.id||j.hiringOrganization?.name!=='Rehm Thermal Systems GmbH'||
    plain(j.title)!==r.title||plain(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==r.title||
    !a?.addressLocality||a.addressLocality!==r.locations[0]?.city||a.addressCountry!=='de')
   fail('Stellendetail oder Arbeitsort widersprüchlich');
 const tasks=plain(h.match(/bite-job-posting-identifier="tasks"[^>]*>([\s\S]*?)<\/div>/)?.[1]);
 const profile=plain(h.match(/bite-job-posting-identifier="profile"[^>]*>([\s\S]*?)<\/div>/)?.[1]);
 if(tasks.length<30||profile.length<30||j.validThrough&&r.valid_through&&Date.parse(j.validThrough)!==Date.parse(r.valid_through))
   fail('Aufgaben, Profil oder Frist unklar');
 return {...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,
   date_posted:j.datePosted||null,valid_through:j.validThrough||r.valid_through};
}

export async function fetchRehm(s,client,first,robots,previous={},now){
 if(s.company_id!=='rehm'||s.endpoint!==rehmConfig||s.board_url!==rehmBoard)fail('Ungeprüfte Quellenkette');
 // Public widget configuration is transient. Do not retain request payloads.
 const key=first.body.match(/createClient\(\{key:"([^"\s]+)"/)?.[1];
 if(!key||!first.body.includes('o="stellenangebote",r="rts",l=0')||
    !first.body.includes('channel:l,locale:"de",sort:{by:"title",order:"asc"},filter:{"custom.reiter":{in:[o]},"custom.unternehmen":{in:[r]}}'))
   fail('Geänderte öffentliche Widget-Konfiguration');
 await robots(s,search);
 const jobs=[];
 let total=null;
 do{
   const request={key,channel:0,locale:'de',sort:{by:'title',order:'asc'},
     filter:{'custom.reiter':{in:['stellenangebote']},'custom.unternehmen':{in:['rts']}},page:{offset:jobs.length},origin:rehmBoard};
   const response=await client.post(search,request,{hosts:s.allowed_hosts,headers:{'Bite-JobsApi-Client':'v5-20230925-9df79de'}});
   let data;
   try{data=JSON.parse(response.body);}catch{fail('Ungültige Suchantwort');}
   const page=parseRehmPage(data,jobs.length);
   if(total!==null&&total!==data.page.total)fail('Stellenzahl während Abruf geändert');
   total=data.page.total;jobs.push(...page);
 }while(jobs.length<total);
 const observed_ids=jobs.map(r=>r.id),reused_ids=[],detail_cache={};
 if(new Set(observed_ids).size!==total)fail('Unvollständige oder doppelte Liste');
 for(const [i,r] of jobs.entries()){
   if(!r.locations.length||!shouldFetchMarketingDetail(r.title)||/ausbildung|duales studium/i.test(r.title)){
     // Do not publish unverified training ads based on a title alone.
     if(/ausbildung|duales studium/i.test(r.title))r.locations=[];
     continue;
   }
   if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
   await robots(s,r.url);
   const detail=await client.get(r.url,{hosts:s.allowed_hosts});
   jobs[i]=parseRehmDetail(detail.body,r);detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return {status:'complete',jobs:jobs.filter(r=>!reused_ids.includes(r.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
