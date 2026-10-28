// ROMA-specific scope: do not broaden the existing Müller BITE adapter.
import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

export const romaConfigUrl='https://cs-assets.b-ite.com/roma/jobs-api/main-listing.min.js';
export const romaSearchUrl='https://jobs.b-ite.com/api/v1/postings/search';
export const romaBoardUrl='https://www.roma.de/karriere/stellenangebote';
const origin='https://karriere.roma.de';
const fail=message=>{throw new PartialError(`ROMA: ${message}`);};
function exactUrl(value,path){
  let u;try{u=new URL(value);}catch{fail('ungültige Stellenreferenz');}
  if(u.origin!==origin||u.username||u.password||u.search||u.hash||u.pathname!==path)fail('abweichende Arbeitgeber-Stellenreferenz');
  return u.href;
}
function json(value){try{return JSON.parse(value);}catch{fail('ungültige JSON-Antwort');}}
function validateIdentity(j){
  if(!j||typeof j.id!=='string'||!/^[a-f0-9]{40}$/.test(j.rootHash)||j.id!==j.rootHash||typeof j.title!=='string'||!plain(j.title))fail('unvollständige Stellenidentität');
  exactUrl(j.url,`/jobposting/${j.rootHash}0`);
  exactUrl(j.applyUrl,`/de/jobposting/${j.rootHash}0/apply`);
}
export function parseRomaPage(data,offset){
  if(!data||!Array.isArray(data.jobPostings)||data.page?.offset!==offset||!Number.isInteger(data.page.total)||data.page.total<0||data.page.total>2000||data.jobPostings.length>500||offset+data.jobPostings.length>data.page.total)fail('unbekannte/unvollständige Pagination');
  if(!data.jobPostings.length&&offset<data.page.total)fail('leere Seite vor Listenende');
  return data.jobPostings.map(j=>{
    validateIdentity(j);
    const a=j.address;
    return {id:j.id,position_id:j.rootHash,title:plain(j.title),url:j.url,apply_url:j.applyUrl,description:'',
      locations:a?.city?[{label:a.city,city:a.city,country:a.country?String(a.country).toUpperCase():null}]:[],
      employment_type:Array.isArray(j.employmentType)&&j.employmentType.length===1&&j.employmentType[0]==='full_time'?'Vollzeit':null,
      // startsOn can reflect administrative activation. Never imply a fresh publication.
      date_posted:null,valid_through:j.endsOn||null};
  });
}
export function parseRomaDetail(html,j){
  if(typeof html!=='string'||!html.includes('</html>'))fail('unvollständiges Stellendetail');
  const root=j.position_id;
  exactUrl(j.url,`/jobposting/${root}0`);
  exactUrl(j.apply_url,`/de/jobposting/${root}0/apply`);
  // The official detail fetched at rootHash0 declares canonical rootHash (no zero).
  // Both are constrained to this exact job, never another host/path/hash.
  const canonical=decode(html.match(/<link\b[^>]*href="([^"]+)"[^>]*rel="canonical"[^>]*>/i)?.[1]||'');
  if(canonical!==`${origin}/jobposting/${root}`&&canonical!==j.url)fail('abweichende Detail-Canonical');
  const structured=[...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>json(m[1])).filter(d=>d['@type']==='JobPosting');
  if(structured.length!==1)fail('eindeutige JobPosting-Identität fehlt');
  const d=structured[0],title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'');
  if(title!==j.title||d.title!==j.title||d.identifier?.value!==root||d.hiringOrganization?.name!=='ROMA KG'||d.hiringOrganization?.url!==romaBoardUrl)fail('abweichender Detailtitel/Arbeitgeber/Bezeichner');
  if(!html.includes(`href="${j.apply_url}"`)||!html.includes(`href="${romaBoardUrl}"`))fail('native Bewerbung oder offizieller Listenrücklink fehlt');
  const a=d.jobLocation?.address,listed=j.locations?.[0];
  if(!listed?.city||!a||a.addressLocality!==listed.city||String(a.addressCountry).toUpperCase()!=='DE'||listed.country!=='DE')fail('Arbeitsort nicht durch Liste und Detail belegt');
  // Only role tasks and profile: generic benefits contain a Performance-Marketing
  // training phrase even for the videographer; that phrase is not job scope.
  const tasks=html.match(/bite-job-posting-identifier="tasks"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  const profile=html.match(/bite-job-posting-identifier="profile"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  if(!tasks||!profile||plain(tasks).length<30||plain(profile).length<30)fail('Aufgaben/Profil fehlen oder verändert');
  const intro=plain(html.match(/<div class="__bjp-cnt--block-80 intro">([\s\S]*?)<\/div>/)?.[1]||'');
  if(!intro.includes(`Standort in ${listed.city}`))fail('konkreter Arbeitsort im Rollenintro fehlt');
  return {...j,description:`Deine Aufgaben:\n${plain(tasks)}\nDein Profil:\n${plain(profile)}`,
    locations:[{label:listed.city,city:listed.city,country:'DE'}],
    valid_through:d.validThrough||j.valid_through};
}
export async function fetchRoma(source,client,first,checkRobots,previous={},now=new Date().toISOString()){
  if(source.company_id!=='roma'||source.endpoint!==romaConfigUrl||source.board_url!==romaBoardUrl)fail('nicht freigegebenes Arbeitgebertemplate');
  if(!source.allowed_hosts?.includes('karriere.roma.de')||!source.allowed_hosts?.includes('jobs.b-ite.com'))fail('Arbeitgeber-/API-Hosts fehlen');
  // This public widget key exists in RAM only. Never log payload/first.body.
  const key=first.body.match(/createClient\(\{key:"([^"\s]+)"/)?.[1];
  if(!key||!first.body.includes('custom.fachbereiche')||!first.body.includes('custom.standort'))fail('veröffentlichte Widget-Konfiguration verändert');
  await checkRobots(source,romaSearchUrl);
  const jobs=[];let total=null,offset=0,pages=0;
  do{
    if(++pages>30||offset>=2000)fail('Seitenbudget überschritten');
    // Exact SDK contract: empty filters are removed, offset advances by actual
    // returned rows. No unpublished tenant endpoint or page.num assumption.
    const payload={key,channel:0,locale:'de',sort:{by:'title',order:'asc'},filter:{},page:{offset},origin:romaBoardUrl};
    const response=await client.post(romaSearchUrl,payload,{hosts:source.allowed_hosts,headers:{'Content-Type':'application/json;charset=utf-8','Bite-JobsApi-Client':'v5-20230925-9df79de'}});
    const data=json(response.body),page=parseRomaPage(data,offset);
    if(total!==null&&data.page.total!==total)fail('Anzahl während Abruf verändert');
    total=data.page.total;jobs.push(...page);offset+=page.length;
  }while(offset<total);
  if(jobs.length!==total||new Set(jobs.map(j=>j.id)).size!==total)fail('Liste doppelt/unvollständig');
  const observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
  for(let i=0;i<jobs.length;i++){
    const j=jobs[i];
    if(!shouldFetchMarketingDetail(j.title)||/duales studium|ausbildung/i.test(j.title)||j.locations?.some(l=>l.country&&l.country!=='DE'))continue;
    if(reusableDetail(previous,j,source.id,now)){reused_ids.push(j.id);detail_cache[j.id]=previous.detail_cache[j.id];continue;}
    await checkRobots(source,j.url);
    let response;try{response=await client.get(j.url,{hosts:source.allowed_hosts});}
    catch(e){if(e.message==='HTTP 410'){jobs[i]={...j,closed:true};continue;}throw e;}
    jobs[i]=parseRomaDetail(response.body,j);
    detail_cache[j.id]={fingerprint:hash(j),verified_at:now};
  }
  return {status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
