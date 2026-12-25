import {plain,keyText} from '../../lib/safe.js';
import {PartialError} from '../http.js';

export const yubhubEndpoint='https://api.yubhub.co/stats/by-facet/category/marketing?country=DE&perPage=100';
const fail=issue=>{throw new PartialError('YubHub: '+issue);};
const validId=id=>/^job_[a-f0-9]{8}-[a-f0-9]{3}$/.test(id);
const day=86400000;
function payload(response){
  if(response.headers?.['x-kv-cache']?.toLowerCase()==='stale')fail('veralteter Cache');
  const data=JSON.parse(response.body)?.data;
  if(!data)fail('fehlende Antwort');
  return data;
}
// Only link to verified publisher destinations. Never fetch arbitrary feed URLs.
function approvedTarget(url){
  const u=new URL(url);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.search)return false;
  const sites={
    'job-boards.greenhouse.io':/^\/[\w-]+\/jobs\/\d+\/?$/,
    'jobs.ashbyhq.com':/^\/[\w-]+\/[\da-f-]{36}$/,
    'jobs.lever.co':/^\/[\w-]+\/[\da-f-]{36}$/,
    'jobs.redbull.com':/^\/de\/[\w-]+-ref[a-z0-9]+$/,
    'jobs.smartrecruiters.com':/^\/[\w.-]+\/\d+-[^/]+$/,
    'motorsporthyundai.career.softgarden.de':/^\/jobs\/\d+\/[^/]+\/$/,
  };
  if(Object.hasOwn(sites,u.hostname))return sites[u.hostname].test(u.pathname);
  return /^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/.test(u.hostname)&&/\/job\/.+\/[^/]+/.test(u.pathname)||
    /^[a-z0-9-]+\.fa\.[a-z0-9]+\.oraclecloud\.com$/.test(u.hostname)&&/\/job\/\d+\/?$/.test(u.pathname);
}

function duties(description){
  const text=plain(description.replace(/<\/(?:p|li|h\d)>/gi,'\n')).replace(/[ \t]+/g,' ');
  const parts=text.split(/(?:^|\n)\s*(?:(?:Key |Essential )?Responsibilities(?: include)?|Your tasks will include|Main tasks|About the role \(what you'll be doing\))\s*:?\s*\n/i);
  const tasks=(parts[1]||parts[0]).split(/\n\s*(?:Your (?:Profile|Experience|Background)|What (?:you|we)|What['’]s|About you|Who you are|(?:Required )?Qualifications|Benefits|Requirements|In return|Nice to have|Expertise|Interview Process|Values|Skills|You should have)/i)[0].trim();
  return tasks.length>40?'Your responsibilities:\n'+tasks:'';
}
export function yubhubJob(j,card,now){
  if(!j||!validId(j.id)||j.id!==card.id||typeof j.is_stale!=='boolean'||!j.status)fail('Status oder ID fehlt');
  if(j.is_stale||j.expired_at!=null||['stale','expired','closed'].includes(j.status))return null;
  if(j.status!=='enriched'||!Number.isSafeInteger(j.last_seen_at)||j.last_seen_at>Date.parse(now)+day||
    !j.title||!j.company||typeof j.description!=='string'||j.title!==card.title||j.source_url!==card.source_url||
    j.company!==card.company||j.category!=='Marketing')fail('abweichende Detaildaten');
  if(j.address_country!=='DE'||j.last_seen_at<Date.parse(now)-5*day||!approvedTarget(j.source_url))return null;
  if(j.posted_at!=null&&(!Number.isSafeInteger(j.posted_at)||j.posted_at>Date.parse(now)))return null;
  const remote_type=({hybrid:'Hybrid',remote:'Remote',onsite:'Vor Ort'})[j.work_arrangement]||null;
  const city=(j.city_display||j.address_locality||'').replace(/ - Office$/i,'');
  const description=duties(j.description);
  // Some campus jobs have conflicting address/slug pairs. Never relabel them.
  const mismatch=j.company==='Red Bull'&&/student marketeer/i.test(j.title)&&
    (!city||!keyText(decodeURIComponent(j.source_url)).includes(keyText(city)));
  const octopus=j.source_url.startsWith('https://jobs.lever.co/octoenergy/')&&/^Octopus Energy( Germany)?$/.test(j.company);
  return {id:j.id,title:j.title,company_name:octopus?'Octopus Energy Group':j.company,url:j.source_url,
    locations:!city||remote_type==='Remote'?[{country:'DE'}]:[{country:'DE',city}],
    description,remote_type,date_posted:j.posted_at?new Date(j.posted_at).toISOString():null,
    employment_type:({'full-time':'Vollzeit','part-time':'Teilzeit',internship:'Praktikum'})[j.job_type]||null,
    needs_detail_review:mismatch||!description};
}

export async function fetchYubhub(source,client,response,robots,now,previousIds=[]){
  if(source.endpoint!==yubhubEndpoint||!source.multi_employer||source.company_id!=='yubhub')fail('Quelle unbekannt');
  const get=async url=>{
    await robots(source,url);
    return client.get(url,{hosts:source.allowed_hosts});
  };
  const ids=new Set(),cards=[],jobs=[],closed_ids=[];
  let total;
  for(let page=1;;page++){
    const p=payload(response);
    if(page===1)total=p.count;
    if(p.facet?.type!=='category'||p.facet.value!=='marketing'||!Number.isSafeInteger(total)||total<1||
      total>180||p.count!==total||p.page!==page||p.perPage!==100||p.totalPages!==Math.ceil(total/100)||
      !Array.isArray(p.jobs))fail('Anzahl oder Seite ungültig');
    const gap=Math.min(total-cards.length,100)-p.jobs.length;
    if(gap!==0&&!(gap===1&&p.totalPages===1&&total>1&&previousIds.length===total))
      fail('Anzahl oder Seite ungültig');
    for(const c of p.jobs){
      if(!validId(c.id)||ids.has(c.id)||c.category!=='Marketing'||!c.title||!c.company||!c.source_url)fail('Stellenkarte unvollständig oder doppelt');
      ids.add(c.id);cards.push(c);
    }
    // The total may still include a just-expired position. Reconcile only a
    // single missing ID from an otherwise identical, complete single page.
    // Retain its ID until the counter catches up. Never infer a closure.
    if(gap){
      const missing=previousIds.filter(id=>!ids.has(id));
      if(new Set(previousIds).size!==total||missing.length!==1||!validId(missing[0]))fail('ID-Lücke nicht eindeutig');
      const [id]=missing;
      const d=payload(await get('https://api.yubhub.co/stats/job/'+id));
      if(d.id!==id||d.status!=='expired'||d.is_stale!==true||d.category!=='Marketing'||
        d.address_country!=='DE'||!Number.isSafeInteger(d.expired_at)||d.expired_at<=0||d.expired_at>Date.parse(now))
        fail('Fehlende Stelle nicht als abgelaufen bestätigt');
      ids.add(id);
      closed_ids.push(id);
      break;
    }
    if(cards.length===total)break;
    response=await get(yubhubEndpoint+'&page='+(page+1));
  }
  for(const card of cards){
    const detail=payload(await get('https://api.yubhub.co/stats/job/'+card.id));
    const job=yubhubJob(detail,card,now);
    // Partner freshness does not override an earlier employer deadline.
    const deadline=source.reviewed_deadlines?.[card.id];
    if(job&&deadline){
      if(deadline.url!==job.url||!deadline.reviewed_at||!Number.isFinite(Date.parse(deadline.valid_through)))
        fail('Arbeitgeberfrist nicht mehr eindeutig zuordenbar');
      job.valid_through=deadline.valid_through;
    }
    if(job)jobs.push(job);
    else closed_ids.push(card.id);
  }
  return {status:'complete',jobs,observed_ids:[...ids],closed_ids,raw_count:total};
}
