import {PartialError} from '../http.js';
import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';

export function parseHirschenDetail(html,job){
  const hidden=name=>decode([...html.matchAll(/<input\b[^>]*>/g)].find(m=>m[0].includes(`name="${name}"`))?.[0].match(/value="([^"]*)"/)?.[1]||'');
  const start=html.indexOf('<article class="job-post">'),end=html.indexOf('id="apply-now"',start);
  if(start<0||end<0||hidden('page_id')!==String(job.id)||hidden('wpforms[post_id]')!==String(job.id)||hidden('page_url')!==job.url)throw new PartialError('Hirschen: Detailidentität/Formular fehlt');
  const body=html.slice(start,end),title=plain(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]).replace(/\s+/g,' ');
  if(title!==plain(job.title).replace(/\s+/g,' ')||!body.includes('Was zu tun ist'))throw new PartialError('Hirschen: Detailtitel/Aufgaben fehlen');
  // The article also contains similar jobs after the form. Stop before the form.
  return {...job,description:body,apply_url:job.url+'#apply-now'};
}
export async function fetchHirschen(source,client,first,checkRobots,previous={},now=new Date().toISOString()){
  let response=first,total=null,page=1;const jobs=new Map();
  while(true){
    const p=JSON.parse(response.body);
    if(!Array.isArray(p.posts)||!Number.isInteger(p.meta?.found_posts)||p.meta.paged!==page||p.meta.posts_per_page!==8)throw new PartialError('Hirschen: Pagination geändert');
    total??=p.meta.found_posts;if(total!==p.meta.found_posts||total>1000)throw new PartialError('Hirschen: instabile Ergebniszahl');
    for(const row of p.posts){
      const url=new URL(row.url);
      if(!row.id||!row.title||!row.office||url.origin!=='https://hirschen-group.com'||!/^\/job\/.+-\d+\/$/.test(url.pathname)||jobs.has(String(row.id)))throw new PartialError('Hirschen: ungültige/doppelte Position');
      jobs.set(String(row.id),{id:String(row.id),position_id:url.pathname.match(/-(\d+)\/$/)[1],title:row.title,description:'',locations:[row.office],url:url.href});
    }
    if(page>=Math.ceil(total/8))break;
    const next=new URL(source.endpoint);next.searchParams.set('page',String(++page));await checkRobots(source,next.href);response=await client.get(next.href,{hosts:source.allowed_hosts});
  }
  if(jobs.size!==total)throw new PartialError('Hirschen: Liste unvollständig');
  const result=[],reused_ids=[],detail_cache={};for(const job of jobs.values()){
    if(!shouldFetchMarketingDetail(job.title)){result.push(job);continue;}
    if(reusableDetail(previous,job,source.id,now)){reused_ids.push(job.id);detail_cache[job.id]=previous.detail_cache[job.id];continue;}
    await checkRobots(source,job.url);result.push(parseHirschenDetail((await client.get(job.url,{hosts:source.allowed_hosts})).body,job));
    detail_cache[job.id]={fingerprint:hash(job),verified_at:now};
  }
  return {status:'complete',jobs:result,observed_ids:[...jobs.keys()],raw_count:jobs.size,reused_ids,detail_cache,etag:null,last_modified:null};
}
