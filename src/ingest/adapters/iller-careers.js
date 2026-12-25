import {plain,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';
import {swabiaList} from './swabia-watch.js';

const fail=m=>{throw new PartialError('Donau-Iller: '+m);};
const text=v=>plain(v||'').replaceAll('&uuml;','ü').replace(/\s+/g,' ').trim();
const matches=(h,re)=>[...h.matchAll(re)];
// Employer-specific lists. Cards and PDF links alone are never evidence of
// an open vacancy or a workplace. Keep them out of the public job index.
const profiles={
 'vibe-digital':['https://www.vibe-digital.de/jobs-karriere',/vibe digital/i,/^\/jobs-karriere\/[\w-]+$/],
 'staib-ulm':['https://www.baeckerei-staib.de/',/Bäckerei Staib/i,/^\/$/],
 'le-roux':['https://www.mediagroup-leroux.de/',/Druckerei Agentur Digital.*Erbach\/Ulm/i,/^\/jobs\/[\w-]+\/$/],
 'knoll-mb':['https://www.knoll-mb.de/karriere/stellenangebote',/KNOLL Maschinenbau/i,/^\/karriere\/stellenangebote\/[\w%/-]+$/],
 'schick-industrie':['https://www.schick-industrie.de/karriere',/Schick Industrie/i,/^\/karriere\/stellenangebote\/[\w%/-]+$/],
 'burka-metallbau':['https://www.burka-metallbau.de/karriere/',/Burka Metallbau/i,/^\/karriere\/[\w-]+\/$/],
 'elektromatic-speidel':['https://elektromatic-speidel.de/karriere/stellenangebote/',/Elektromatic Speidel/i,/^\/job\/[\w-]+\/$/],
 'denkinger':['https://denkinger-logistik.de/karriere/stellenangebote/',/Denkinger/i,/^\/job\/[\w-]+\/$/],
 'bohnet-ulm':['https://bohnet.de/unternehmen/stellenangebote/',/Bohnet/i,/^\/unternehmen\/stellenangebote\/stellenangebot-[\w-]+\/$/],
 'teco-neu-ulm':['https://www.tecogmbh.de/de/karriere/',/TECO GmbH/i,/^\/default-wAssets\/docs\/Karriere\/[\w%-]+\.pdf$/i],
 'wanner-ulm':['https://www.wanner-ulm.de/karriere/',/Wanner GmbH/i,/^\/wp-content\/uploads\/\d{4}\/\d{2}\/Stellenausschreibung[\w%-]+\.pdf$/i]
};
export function illerList(html,s){
 const key=s.company_id,p=profiles[key];
 if(!p||s.board_url!==p[0]||s.endpoint!==p[0]||!p[1].test(text(html.match(/<title[^>]*>([\s\S]+?)<\/title>/i)?.[1]))||
    !html.includes('</html>')||/rel=["']next["']|weitere Stellen laden|mehr Stellen anzeigen/i.test(html))fail('ungeprüfter oder unvollständiger Stellenbereich');
 const h=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''),result=new Map();
 function add(href,title){
   const u=new URL(href,s.board_url),label=text(title);
   if(u.origin!==new URL(s.board_url).origin||u.username||u.password||u.search||u.hash||!p[2].test(u.pathname)||
     !label||label.length>250)fail('Anzeigenziel oder Stellenbezeichnung unklar');
   const url=u.href,id=hash(url).slice(0,20);
   if(result.has(id)&&result.get(id).title!==label)fail('widersprüchliche Karten');
   result.set(id,{id,url,title:label,locations:[],description:'',needs_detail_review:true});
 }
 if(key==='staib-ulm'){
   const section=h.match(/AKTUELLE STELLENANGEBOTE<\/span><\/h2>([\s\S]+?)Staib Vielfalt/i)?.[1]||'';
   const headings=matches(section,/<h3\b[^>]*>([\s\S]*?)<\/h3>/g);
   if(!headings.length||matches(section,/href="https:\/\/baeckerei-staib\.de\/arbeitsplatz\/"/g).length!==headings.length)
     fail('Staib Stellenbereich geändert');
   for(const m of headings){
     const title=text(m[1]),id=hash(title).slice(0,20);
     if(!title||result.has(id))fail('Staib unklare Überschrift');
     // No dedicated URLs. The list link is strictly for internal review.
     result.set(id,{id,url:s.board_url,title,locations:[],description:'',needs_detail_review:true});
   }
 }else if(key==='vibe-digital'){
   const items=matches(h,/<a href="([^"]+)" class="jl-job">([\s\S]*?)<\/a>/g);
   for(const m of items)add(m[1],m[2].match(/<span class="jl-job-title">([^<]+)<\/span>/)?.[1]);
   if(matches(h,/class="jl-job"/g).length!==result.size)fail('Vibe Digital Karten unvollständig');
 }else if(key==='le-roux'){
   const part=h.match(/<ul class="jobs-start">([\s\S]*?)<\/ul>/)?.[1]||'';
   for(const m of matches(part,/<a href='([^']+)'[^>]*>([\s\S]*?)<\/a>/g))add(m[1],m[2]);
   if(matches(part,/<li>/g).length!==result.size)fail('le ROUX Stellenliste geändert');
 }else if(key==='burka-metallbau'){
   for(const m of matches(h,/<article class="card card--job">([\s\S]*?)<\/article>/g)){
     const a=m[1].match(/<h3>([\s\S]*?)<\/h3>\s*<a class="card__link" href="([^"]+)"/);
     if(!a)fail('BURKA Stellenkarte unvollständig');
     add(a[2],a[1]);
   }
 }else if(key==='bohnet-ulm'){
   for(const m of matches(h,/<h2>\s*<a href="([^"]+\/stellenangebot-[^"]+)">([\s\S]*?)<\/a>/g))add(m[1],m[2]);
 }else if(key==='denkinger'){
   for(const m of matches(h,/<h5><a href="([^"]+)" id="job-title-\d+"[^>]*>([\s\S]*?)<\/a>/g))add(m[1],m[2]);
   if(matches(h,/aria-labelledby="job-title-\d+"/g).length!==result.size)fail('DENKINGER Anzahl geändert');
 }else if(key==='wanner-ulm'||key==='teco-neu-ulm'){
   const wanner=key==='wanner-ulm';
   let start=0;
   for(const m of matches(h,/href="([^"]+stellenausschreibung[^"]*\.pdf)"/gi)){
     const block=h.slice(start,m.index);
     const title=matches(block,wanner?/<p>([^<]+)<\/p>/g:/<h4 class="he">([^<]+)<\/h4>/g).at(-1)?.[1];
     add(m[1],title);
     start=m.index+m[0].length;
   }
 }else{
   for(const m of matches(h,/<a\b[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)){
     if(key==='schick-industrie'&&m[1].startsWith('/karriere/stellenangebote/'))add(m[1],m[2].replace(/^»\s*/,''));
     if(key==='knoll-mb'&&m[0].includes('class="manage_div_content_boxes"')&&m[1].startsWith('/karriere/stellenangebote/'))
       add(m[1],m[2].match(/<p>([\s\S]*?)<\/p><!--TYPO3SEARCH_end-->/)?.[1]);
     if(key==='elektromatic-speidel'&&m[1].includes('/job/')&&m[2].includes('<h3>'))
       add(m[1],m[2].match(/<h3>([\s\S]*?)<\/h3>/)?.[1]);
   }
 }
 if(!result.size||result.size>100)fail('leere oder unerwartet große Stellenliste');
 return [...result.values()];
}

export function illerDetail(html,r,s){
 const burka=s.company_id==='burka-metallbau';
 const employer=burka?'Burka Metallbau GmbH':'Denkinger Internationale Spedition GmbH';
 const posts=matches(html,/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)
   .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const j=posts[0],a=j?.jobLocation?.address;
 if((!burka&&s.company_id!=='denkinger')||posts.length!==1||!html.includes('</html>')||
    !html.includes('rel="canonical" href="'+r.url+'"')||text(j.title)!==r.title||
    j.hiringOrganization?.name!==employer||!Number.isFinite(Date.parse(j.datePosted))||
    !text(a?.addressLocality)||!['DE','Deutschland'].includes(a.addressCountry)||!text(j.description)||
    (j.validThrough&&!Number.isFinite(Date.parse(j.validThrough)))||
    (burka?j.url!==r.url||!/<a href="\/karriere\/schnellbewerbung\/"[^>]*>Direkt bewerben<\/a>/.test(html):
      !/<a href="https:\/\/jobapplication\.hrworks\.de\/apply\?companyId=eb74288&#038;id=[a-f0-9]+"[^>]*>jetzt bewerben<\/a>/.test(html)))
    fail('Arbeitgeber, Stellenstatus oder Detail nicht bestätigt');
 return {...r,needs_detail_review:false,date_posted:j.datePosted,valid_through:j.validThrough||null,
   locations:[{city:a.addressLocality,region:a.addressRegion,country:'DE'}],description:j.description};
}
export function reviewList(rows){
 return {status:'complete',jobs:rows.filter(r=>shouldFetchMarketingDetail(r.title)&&!/ausbildung|duales studium/i.test(r.title)),
   observed_ids:rows.map(r=>r.id),raw_count:rows.length,etag:null,last_modified:null};
}

const shop='https://aplantis-ingredients.de';
const canonical=(h,path)=>h.includes('</html>')&&h.match(/<link\s+rel="canonical"\s+href="([^"]+)"/)?.[1]==='https://aplantis-ingredients.de'+path;
export function aplantisList(h){
 const lists=matches(h,/Wir suchen engagierte Talente[^<]+<\/strong><\/p>\s*<ul>([\s\S]*?)<\/ul>/g);
 if(!canonical(h,'/pages/karriere')||lists.length!==1)fail('Aplantis Stellenliste fehlt');
 const list=lists[0][1],links=matches(list,/<li><a href="(\/pages\/[a-z0-9-]+)" title="[^"]+">([\s\S]*?)<\/a>/g);
 const items=links.map(m=>({id:m[1].slice(7),title:text(m[2]),url:shop+m[1],locations:[],description:'',needs_detail_review:true}));
 if(!items.length||items.some(r=>!r.title)||new Set(items.map(j=>j.id)).size!==matches(list,/<li\b/g).length)
   fail('Aplantis Stellenlinks unvollständig');
 return items;
}
export function aplantisDetail(h,r){
 const body=text(h),sections=body.match(/Das erwartet Dich: (.{40,}?) Das bringst Du mit: (.{30,}?) Darauf kannst Du Dich freuen:/);
 if(r.id!=='marketing-manager-m-w-d'||r.title!=='Marketing Manager (m/w/d)'||
    r.url!==shop+'/pages/'+r.id||!canonical(h,'/pages/'+r.id)||!h.includes('<p>'+r.title+'</p>')||
    !body.includes('Zur Verstärkung unseres Teams in Weilheim suchen wir Sie als '+r.title)||
    !body.includes('Neugierig geworden?')||!h.includes('href="mailto:jobs@aplantis-ingredients.de"')||
    /nicht mehr verfügbar|bereits besetzt|bewerbungsfrist/i.test(body)||!sections)
   fail('Aplantis Arbeitgeberdetail oder Bewerbungsstatus verändert');
 return {...r,needs_detail_review:false,locations:[{city:'Weilheim in Oberbayern',region:'Bayern',country:'DE'}],
   description:'Deine Aufgaben:\n'+sections[1]+'\nDein Profil:\n'+sections[2]};
}
export async function fetchAplantis(s,client,robots){
 if(s.company_id!=='aplantis'||s.endpoint!==shop+'/pages/karriere'||s.board_url!==s.endpoint)
   fail('Aplantis Stellenliste nicht bestätigt');
 // JSON represents a Shopify page shell here. Request the HTML variant by
 // content negotiation, leaving robots, rate limiting and host checks intact.
 const opts={hosts:s.allowed_hosts,headers:{accept:'text/html'}};
 const first=await client.get(s.endpoint,opts),result=reviewList(aplantisList(first.body));
 for(const [i,r] of result.jobs.entries()){
   if(r.id!=='marketing-manager-m-w-d')continue;
   await robots(s,r.url);
   result.jobs[i]=aplantisDetail((await client.get(r.url,opts)).body,r);
 }
 return result;
}
export async function fetchIller(s,client,first,robots){
 if(s.detail_template==='swabia-watch')return reviewList(swabiaList(first.body,s));
 const result=reviewList(illerList(first.body,s));
 if(s.discovery_only||!['burka-metallbau','denkinger'].includes(s.company_id))return result;
 for(const [i,r] of result.jobs.entries()){
   await robots(s,r.url);
   const detail=await client.get(r.url,{hosts:s.allowed_hosts});
   result.jobs[i]=illerDetail(detail.body,r,s);
 }
 return result;
}

// ESTA publishes its non-training channel through a v4 widget. Its volatile
// client parameter belongs only in the outgoing request, never in the registry.
export function estaCards(data){
 if(!Array.isArray(data.advertisements)||data.pagination!==''||data.advertisements.length>100)
   fail('ESTA unvollständiges Widget');
 const ids=new Set();
 return data.advertisements.map(a=>{
   const url=a.url?.href;
   if(!/^[a-f0-9]{40}$/.test(a.hash)||ids.has(a.hash)||a.custom_field1!=='Stellen'||
      !text(a.title)||url!=='https://karriere.esta.com/jobposting/'+a.hash)fail('ESTA Identität geändert');
   ids.add(a.hash);
   return {id:a.hash,url,title:text(a.title),locations:[],description:'',needs_detail_review:true};
 });
}
export async function fetchEsta(s,client,first,robots){
 const widget=first.body,key=widget.match(/var e,t,n="([a-z0-9]{40})"/i)?.[1];
 if(s.company_id!=='esta-apparatebau'||s.endpoint!=='https://cs-assets.b-ite.com/esta/jobs-api/main-listing.min.js'||
    s.board_url!=='https://www.esta.com/de/stellenangebote/'||!key||!widget.includes('l(e,"#stellen","Stellen","customField2")')||
    !widget.includes('filters:{channel:0,language:"de",customField1:l}'))fail('ESTA Kanal nicht bestätigt');
 const u=new URL('https://jobs.b-ite.com/adsapi/jobads');
 u.search=new URLSearchParams([['apikey',key],['channel','0'],...['title','description','jobSite'].map(v=>['columns[]',v]),
   ['custom_field1[filter][enable]','true'],['custom_field1[filter][value]','Stellen'],
   ['language[filter][enable]','true'],['language[filter][value]','de'],['order','asc'],['sort','custom_field2']]).toString();
 await robots(s,u.href);
 let data;
 try{
   const response=await client.get(u.href,{hosts:s.allowed_hosts,headers:{'X-BITE-Origin':s.board_url,'Content-Type':'application/json;charset=utf-8'}});
   data=JSON.parse(response.body);
 }catch{fail('ESTA Stellenliste nicht abrufbar');}
 return reviewList(estaCards(data));
}
