import {PartialError} from '../http.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';

const configUrl='https://cs-assets.b-ite.com/mueller/jobs-api/main-listing-2.min.js';
const searchUrl='https://jobs.b-ite.com/api/v1/postings/search';
export function parseBitePage(data,offset){
  if(!Array.isArray(data.jobPostings)||data.page?.offset!==offset||!Number.isInteger(data.page.total)||data.page.total<0||data.jobPostings.length>500)throw new PartialError('BITE: unbekannte/unvollständige Pagination');
  return data.jobPostings.map(j=>{
    if(!j.id||!j.title||!j.url||!j.rootHash)throw new PartialError('BITE: unvollständige Stellenidentität');
    const url=new URL(j.url),apply=new URL(j.applyUrl||j.url);
    if(url.origin!=='https://karriere.mueller.de'||apply.origin!==url.origin||url.pathname!==`/jobposting/${j.rootHash}0`)throw new PartialError('BITE: abweichende Arbeitgeber-Stellenreferenz');
    const a=j.address,c=j.custom||{},description=shouldFetchMarketingDetail(j.title)?`Deine Aufgaben:\n${c.siewollenmehr||''}\nDein Profil:\n${c.siekoennenmehr||''}`:'';
    if(shouldFetchMarketingDetail(j.title)&&(!c.siewollenmehr||!c.siekoennenmehr||!a?.city||!a.country))throw new PartialError('BITE: Aufgaben/Anforderungen/Arbeitsort fehlen');
    return {id:j.id,position_id:j.rootHash,title:j.title,url:j.url,apply_url:j.applyUrl||j.url,description,
      locations:a?.city?[{label:a.city,city:a.city,country:a.country}]:[],
      employment_type:c.zeitmodell?.includes('vollzeit')?'Vollzeit':c.zeitmodell?.includes('teilzeit')?'Teilzeit':null,
      // Activation/creation can be administrative republication, not original date.
      date_posted:null,valid_through:j.endsOn||null};
  });
}
export async function fetchBite(source,client,first,checkRobots){
  if(source.endpoint!==configUrl||source.company_id!=='mueller')throw new PartialError('Nicht freigegebenes BITE-Arbeitgebertemplate');
  // Public widget configuration, read at runtime. Never store its client key.
  const key=first.body.match(/createClient\(\{key:"([^"\s]+)"/)?.[1];
  if(!key)throw new PartialError('BITE: veröffentlichte Widget-Konfiguration verändert');
  await checkRobots(source,searchUrl);
  const jobs=[];let total=null;
  for(let offset=0;offset===0||offset<total;offset+=500){
    if(offset>=2000)throw new PartialError('BITE: Seitenbudget überschritten');
    const payload={key,channel:0,locale:'de',sort:{by:'title',order:'asc'},filter:{'custom.zuordnung_homepage':{in:['DE']},locale:{in:['*']}},page:{num:500,offset},origin:source.board_url};
    const response=await client.post(searchUrl,payload,{hosts:source.allowed_hosts});
    const data=JSON.parse(response.body),page=parseBitePage(data,offset);
    if(total!==null&&data.page.total!==total)throw new PartialError('BITE: Anzahl während Abruf verändert');
    total=data.page.total;
    if(page.length!==Math.min(500,total-offset))throw new PartialError('BITE: abgeschnittene Seite');
    jobs.push(...page);
  }
  if(jobs.length!==total||new Set(jobs.map(j=>j.id)).size!==total)throw new PartialError('BITE: Liste doppelt/unvollständig');
  return {status:'complete',jobs,raw_count:jobs.length,observed_ids:jobs.map(j=>String(j.id)),etag:null,last_modified:null};
}
