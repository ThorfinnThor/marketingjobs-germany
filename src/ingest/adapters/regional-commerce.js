import{plain,decode,hash}from'../../lib/safe.js';
import{shouldFetchMarketingDetail}from'../../lib/taxonomy.js';
import{PartialError}from'../http.js';import{reusableDetail}from'../detail-cache.js';
const fail=m=>{throw new PartialError(m);},arr=v=>Array.isArray(v)?v:v==null?[]:[v];
const training=t=>/ausbildung|duales studium|handelsmanagement.*\(b\.a\.\)/i.test(t);
const candidate=t=>!training(t)&&(shouldFetchMarketingDetail(t)||/united membership program operations/i.test(t));
function url(v,s,base=s.board_url){if(typeof v!=='string'||!v.trim())fail('Regionale Arbeitgeber: Stellenlink fehlt');const u=new URL(decode(v),base);if(u.protocol!=='https:'||u.username||u.password||!s.allowed_hosts.includes(u.hostname))fail('Regionale Arbeitgeber: fremder Stellenlink');return u.href;}
function unique(rows){if(new Set(rows.map(r=>r.id)).size!==rows.length)fail('Regionale Arbeitgeber: doppelte Quell-ID');return rows;}
function section(body,start,end){const a=start.exec(body);if(!a)fail('Regionale Arbeitgeber: Aufgaben/Profil fehlt');const rest=body.slice(a.index+a[0].length),b=end.exec(rest);if(!b||b.index<20)fail('Regionale Arbeitgeber: Abschnittsgrenze fehlt');return rest.slice(0,b.index).trim();}
function base(id,title,link,s,more={}){if(!id||!plain(title))fail('Regionale Arbeitgeber: Identität fehlt');return{id:String(id),title:plain(title),url:url(link,s),description:'',date_posted:null,...more};}
const schema=html=>[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>{const d=JSON.parse(m[1]);return d['@graph']||[d];}).find(j=>j['@type']==='JobPosting');

export function parseLidlPage(d,s,page){
 const m=d.meta;if(!Array.isArray(d.jobs)||!m||m.page!==page||m.resultsPerPage!==10||m.count!==d.jobs.length||!Number.isInteger(m.totalCount)||m.totalCount<0||m.totalCount>120||d.jobs.length!==Math.min(10,Math.max(0,m.totalCount-(page-1)*10)))fail('Lidl: unvollständige/geänderte Pagination');
 const jobs=unique(d.jobs.map(j=>{const r=base(j.requisitionId,j.title,j.jobDetailUrl,s);if(!new URL(r.url).pathname.endsWith('-'+r.id))fail('Lidl: URL/Stellen-ID widersprüchlich');if(!candidate(r.title))return r;
  const body=plain(j.descResponsibilities),tasks=section(body,/Deine Aufgaben/i,/Dein Profil/i),profile=section(body,/Dein Profil/i,/Wir bieten|Deine Vorteile/i),l=j.location;if(!l?.city||l.country!=='DE')fail('Lidl: konkreter deutscher Arbeitsort fehlt');
  return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{city:l.city,label:l.city,country:'DE'}],employment_type:j.categories?.contract_type?.value||null,valid_through:j.closingDate||j.onlineUntil||null,language:j.language==='de'?'de':null};
 }));return{jobs,total:m.totalCount};
}
export function parseDecathlonPage(d,s){
 if(!Array.isArray(d.items)||!Number.isInteger(d.count)||d.count<0||d.count>120||d.items.length>20)fail('Decathlon: unvollständige/geänderte Liste');
 const jobs=unique(d.items.map(j=>{if(!/^\d+-\d+$/.test(j.id)||!Number.isInteger(j.job_ad_id)||!j.id.startsWith(j.job_ad_id+'-')||j.is_external!==false||j.is_aggregated!==false||j.career_domain!=='joinus.decathlon-karriere.de'||!j.location)fail('Decathlon: fremde/aggregierte Stellenidentität');
  // Literal URL slug plus the /de/annonce/ route declared by its linked client.
  if(!new RegExp('^'+j.job_ad_id+'(?:-|/\\d+-)').test(j.url||''))fail('Decathlon: URL/Stellen-ID widersprüchlich');
  return base(j.id,j.title,'https://joinus.decathlon-karriere.de/de/annonce/'+j.url,s,{position_id:String(j.job_ad_id),locations:[{label:j.location}],detail_address:j.url.includes('/')?j.id.split('-')[1]:null});
 }));return{jobs,total:d.count};
}
export function parseDecathlonDetail(d,r,s){
 const j=d.jsonld,a=d.address;if(d.id!==r.id||String(d.job_ad_id)!==r.position_id||plain(d.title)!==r.title||j?.['@type']!=='JobPosting'||j.identifier?.value!==r.id||plain(j.title)!==r.title||!a?.city||a.country!=='Germany'||d.career_domain!=='joinus.decathlon-karriere.de'||d.is_external!==false||url('https://joinus.decathlon-karriere.de/de/annonce/'+d.url,s)!==r.url)fail('Decathlon: Detailidentität/Arbeitsort fehlt');
 if(d.job_ad_status!==1)return{...r,closed:true};
 const body=plain(d.profile),tasks=section(body,/Deine Mission|DAFÜR BIST DU VERANTWORTLICH|YOUR RESPONSIBILITIES/i,/DAS BRINGST DU MIT|YOUR PROFILE/i),profileStart=/DAS BRINGST DU MIT|YOUR PROFILE/i.exec(body),rest=body.slice(profileStart.index+profileStart[0].length),profile=rest.split(/\*Bitte habe Verständnis/i)[0];if(profile.trim().length<20)fail('Decathlon: Profil fehlt');
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:a.city,city:a.city,region:a.state,country:'DE'}],date_posted:j.datePosted||null,valid_through:j.validThrough||null,employment_type:/Werkstudent|Working Student/i.test(r.title)?'Werkstudent':d.working_time||null};
}
export function parseMotorList(html,s){
 const total=plain(html).match(/(\d+) offene Stellen/),shown=html.match(/Es werden <b>(\d+)<\/b> Stellen angezeigt/),matches=[...html.matchAll(/<td class="index-job-portal-title-link"><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
 if(!total||!shown||total[1]!==shown[1]||matches.length!==Number(total[1])||!html.includes('</html>'))fail('Motor Presse: unvollständige Liste');
 return unique(matches.map(m=>base(m[1].match(/^\/(\d+)-/)?.[1],m[2],m[1],s)));
}
export function parseMotorDetail(html,r,s){
 const j=schema(html);if(!j||plain(j.title)!==r.title)fail('Motor Presse: abweichende Detailidentität');const body=plain(j.description),tasks=section(body,/Diese Aufgaben erwarten Dich/i,/Das bringst Du mit/i),profile=section(body,/Das bringst Du mit/i,/It's a match/i),ls=arr(j.jobLocation).map(l=>{const a=l.address;if(!a?.addressLocality)fail('Motor Presse: Arbeitsort fehlt');return{city:a.addressLocality,label:a.addressLocality,country:a.addressCountry||null};});
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:ls,employment_type:/Werkstudent/i.test(r.title)?'Werkstudent':null,remote_type:/hybrides Arbeiten/i.test(body)?'Hybrid':null,date_posted:j.datePosted||null,valid_through:j.validThrough||null};
}
export function parseMetzlerList(html,s){
 if(!html.includes('</html>')||!plain(html).includes('Online bewerben und mit Metzler'))fail('Metzler: vollständige Liste fehlt');
 const cards=[...html.matchAll(/<p><strong>([\s\S]*?)<\/strong><br\s*\/?>\s*([^<]*)<br\s*\/?>\s*([^<]*)<\/p>/g)];if(!cards.length)fail('Metzler: Stellenkarten fehlen');
 return unique(cards.map((m,i)=>{const part=html.slice(m.index+m[0].length,cards[i+1]?.index||html.length),href=part.match(/<a class="elementor-button[^>]*href="([^"]+)"/)?.[1],link=url(href,s),title=plain(m[1]),place=plain(m[3]);if(candidate(title)&&place!=='Reutlingen – Deutschland')fail('Metzler: Karten-Arbeitsort verändert');return base(hash(link).slice(0,16),title,link,s,{locations:place==='Reutlingen – Deutschland'?[{label:'Reutlingen',city:'Reutlingen',country:'DE'}]:[],employment_type:plain(m[2])});}));
}
export function parseMetzlerDetail(html,r,s){
 const heading=[...html.matchAll(/<p><strong>([\s\S]*?)<\/strong><\/p>/gi)].some(m=>plain(m[1])===r.title),canonical=html.match(/rel="canonical"[^>]*href="([^"]+)"/)?.[1];if(!heading||url(canonical,s)!==r.url||!plain(html).includes('Reutlingen – Deutschland'))fail('Metzler: abweichende Detailidentität/Arbeitsort');const body=plain(html),tasks=section(body,/Ihre Aufgaben/i,/Das bieten wir/i),profile=section(body,/Ihr Profil/i,/Wir freuen uns auf Ihre Bewerbung/i);
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile};
}
const decathlonApi='https://api.digitalrecruiters.com/public/v1/careers-site/job-ads',decathlonBrands=['2185','2201','3401','1953'];
function decathlonListUrl(page){const u=new URL(decathlonApi);u.search=new URLSearchParams({domainName:'joinus.decathlon-karriere.de',limit:'20',page:String(page),locale:'de_DE'});return u.href;}
export async function fetchCommerce(s,client,first,robots,previous,now){
 const type=s.detail_template;let jobs=[],total;
 if(type==='lidl-public'){
  const p=parseLidlPage(JSON.parse(first.body),s,1);jobs=p.jobs;total=p.total;
  for(let page=2;(page-1)*10<total;page++){const u=new URL(s.endpoint),g=JSON.parse(u.searchParams.get('general'));g.page=page;u.searchParams.set('general',JSON.stringify(g));await robots(s,u.href);const n=parseLidlPage(JSON.parse((await client.get(u.href,{hosts:s.allowed_hosts})).body),s,page);if(n.total!==total)fail('Lidl: Gesamtzahl verändert');jobs.push(...n.jobs);}
 }else if(type==='decathlon-public'){
  if(!first.body.includes('joinus.decathlon-karriere.de')||!first.body.includes('jobAdsListing-'))fail('Decathlon: freigegebene Arbeitgeberseite verändert');
  for(let page=1;page===1||(page-1)*20<total;page++){const endpoint=decathlonListUrl(page);await robots(s,endpoint);const n=parseDecathlonPage(JSON.parse((await client.post(endpoint,{filters:{brands:decathlonBrands}},{hosts:s.allowed_hosts})).body),s);if(total!==undefined&&n.total!==total)fail('Decathlon: Gesamtzahl verändert');total=n.total;if(n.jobs.length!==Math.min(20,total-(page-1)*20))fail('Decathlon: abgeschnittene Seite');jobs.push(...n.jobs);}
 }else if(type==='motor-native')jobs=parseMotorList(first.body,s);
 else if(type==='metzler-native')jobs=parseMetzlerList(first.body,s);else fail('Ungeprüfte regionale Arbeitgeberquelle');
 unique(jobs);if(total!==undefined&&jobs.length!==total)fail('Regionale Arbeitgeber: unvollständige Gesamtzahl');
 const raw_count=jobs.length,observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
 for(let i=0;i<jobs.length;i++){const r=jobs[i];if(r.description||!candidate(r.title))continue;if(type==='lidl-public')continue;
  if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
  let endpoint=r.url;if(type==='decathlon-public'){const u=new URL(decathlonApi+'/'+r.position_id);u.search=new URLSearchParams({domainName:'joinus.decathlon-karriere.de',locale:'de_DE',external:'0',withJsonld:'1',preview:'0',...(r.detail_address?{addressId:r.detail_address}:{})});endpoint=u.href;}
  await robots(s,endpoint);let response;try{response=await client.get(endpoint,{hosts:s.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){r.closed=true;continue;}throw e;}
  jobs[i]=type==='decathlon-public'?parseDecathlonDetail(JSON.parse(response.body),r,s):type==='motor-native'?parseMotorDetail(response.body,r,s):parseMetzlerDetail(response.body,r,s);detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return{status:'complete',jobs:jobs.filter(j=>!training(j.title)&&!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count,etag:null,last_modified:null};
}
