import{plain,decode,hash}from'../../lib/safe.js';
import{PartialError}from'../http.js';
import{shouldFetchMarketingDetail}from'../../lib/taxonomy.js';
import{reusableDetail}from'../detail-cache.js';
const fail=m=>{throw new PartialError(m);};
function url(v,s){const u=new URL(decode(v),s.board_url);if(u.protocol!=='https:'||u.username||u.password||!s.allowed_hosts.includes(u.hostname))fail('falch: fremde URL');return u.href;}
export function parseFalchList(html,s){
 if(!html.includes('</html>')||!html.includes('<section class="open-jobs-list">')||!plain(html).includes('wir suchen')||/class="[^"<>]*(?:pagination|next-page)/i.test(html))fail('falch: vollständige native Liste fehlt');
 const cards=[...html.matchAll(/<li class="row openjobs-filter-[^"]+">([\s\S]*?)<\/li>/g)];
 if(!cards.length||cards.length!==(html.match(/<li class="row openjobs-filter-/g)||[]).length)fail('falch: unvollständige Stellenkarten');
 const rows=cards.map(m=>{const href=m[1].match(/<a href="([^"]+)"/)?.[1],id=href?.match(/-(t[a-z0-9]+)\.html$/)?.[1],title=plain(m[1].match(/<h4[^>]*>([\s\S]*?)<\/h4>/)?.[1]||'');if(!id||!title)fail('falch: Kartenidentität fehlt');return{id,title,url:url(href,s),description:'',date_posted:null};});
 if(new Set(rows.map(r=>r.id)).size!==rows.length)fail('falch: doppelte Quell-ID');return rows;
}
export function parseFalchDetail(html,r,s){
 const canonical=html.match(/<meta property="og:url" content="([^"]+)"/)?.[1],title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||''),place=plain(html.match(/<div class="open-jobs-location">([\s\S]*?)<\/div>/)?.[1]||''),position=plain(html.match(/<div class="open-jobs-reference">([\s\S]*?)<\/div>/)?.[1]||'').match(/^job no\.: (fa-[a-z0-9-]+)$/)?.[1];
 if(!html.includes('</html>')||!canonical||url(canonical,s)!==r.url||title!==r.title||!position||!html.includes('jetzt bewerben'))fail('falch: widersprüchliche aktuelle Detailidentität');
 const match=place.match(/^(.+) \/ deutschland$/);if(!match)fail('falch: konkreter deutscher Arbeitsplatz fehlt');
 const tasks=plain(html.match(/<div class="job-description">([\s\S]*?)<div class="job-requirements">/)?.[1]||'').replace(/^deine mission\s*/i,''),profile=plain(html.match(/<div class="job-requirements">([\s\S]*?)<div class="job-/)?.[1]||'').replace(/^dein talent\s*/i,'');
 if(tasks.length<50||profile.length<50)fail('falch: Aufgaben/Profil unvollständig');
 const cities={'merklingen':'Merklingen','blaubeuren':'Blaubeuren','lonsee':'Lonsee'};if(!cities[match[1]])fail('falch: deutscher Ortsname noch prüfen');
 return{...r,position_id:position,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:cities[match[1]],city:cities[match[1]],country:'DE'}],date_posted:null,valid_through:null};
}
export async function fetchFalch(s,client,first,robots,previous,now){
 if(s.company_id!=='falch'||s.endpoint!=='https://www.falch-careers.com/de/wir-suchen.html')fail('Ungeprüftes falch-Template');
 const jobs=parseFalchList(first.body,s),observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
 for(let i=0;i<jobs.length;i++){const r=jobs[i];if(!shouldFetchMarketingDetail(r.title))continue;if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}await robots(s,r.url);let d;try{d=await client.get(r.url,{hosts:s.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){r.closed=true;continue;}throw e;}jobs[i]=parseFalchDetail(d.body,r,s);detail_cache[r.id]={fingerprint:hash(r),verified_at:now};}
 return{status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
