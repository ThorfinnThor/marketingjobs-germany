import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readJson,saveSnapshot,mergeSource,atomicJson } from '../lib/store.js';
import { normalizeJob } from '../lib/normalize.js';
import { HttpClient,PartialError,robotsAllowed,unavailableRobots } from './http.js';
import { fetchBoard } from './adapters/index.js';
import { validateData } from '../lib/validate.js';
import { readFile } from 'node:fs/promises';
import { hash } from '../lib/safe.js';
import { feedCompany } from '../lib/feed-companies.js';
import { dailyGroup,resolveGroup } from './schedule.js';

const root=fileURLToPath(new URL('../..',import.meta.url));
export async function ingest({rootDir=root,client=new HttpClient(),now=new Date().toISOString(),sourceIds=null,group='all'}={}) {
  resolveGroup(null,group);
  const [sources,companies,oldJobs,oldState,oldReview]=await Promise.all(['sources','companies','jobs','source-state','review'].map(f=>readJson(join(rootDir,`data/${f}.json`))));
  if(client instanceof HttpClient)for(const s of sources.filter(s=>s.enabled&&Number.isFinite(s.min_request_spacing_ms)))for(const host of s.allowed_hosts)client.hostSpacing[host]=Math.max(client.hostSpacing[host]||0,s.min_request_spacing_ms,1000);
  const processingVersion=hash(await Promise.all(['lib/normalize.js','lib/taxonomy.js','lib/skills.js','lib/geo.js','lib/municipalities.json','lib/feed-companies.js','ingest/adapters/arbeitnow.js','ingest/adapters/vodafone.js','ingest/adapters/united-internet.js','ingest/adapters/hirschen.js','ingest/adapters/personio.js','ingest/adapters/personio-html.js','ingest/adapters/ashby.js','ingest/adapters/greenhouse.js','ingest/adapters/smarketer.js','ingest/adapters/softgarden.js','ingest/adapters/recruitee.js','ingest/adapters/havas.js','ingest/adapters/south-native.js','ingest/adapters/regional-native.js','ingest/adapters/bite.js','ingest/adapters/donau-bite.js','ingest/adapters/south-agencies.js','ingest/adapters/media-jobs.js','ingest/adapters/eyes-more.js','ingest/adapters/innovationsregion.js','ingest/adapters/donau-marketing.js','ingest/adapters/tchibo.js','ingest/adapters/rewe.js','ingest/adapters/sixt.js','ingest/adapters/donau-careers.js','ingest/adapters/iller-careers.js','ingest/adapters/swabia-watch.js','ingest/adapters/falch.js','ingest/adapters/roma.js','ingest/adapters/rehm.js','ingest/adapters/agency-jobs.js','ingest/adapters/fischerappelt.js','ingest/adapters/southern-careers.js','ingest/adapters/ulm-employers.js','ingest/adapters/rexx-collections.js','ingest/adapters/local-retail.js','ingest/adapters/southern-expansion.js','ingest/adapters/employer-collections.js','ingest/adapters/employer-watch.js','ingest/adapters/employer-native.js','ingest/adapters/trade-industry.js','ingest/adapters/regional-commerce.js','ingest/adapters/jobicy.js','ingest/adapters/yubhub.js','ingest/adapters/retail-media-de.js','ingest/adapters/south-acquisition.js','ingest/adapters/ulm-acquisition.js','ingest/adapters/index.js','ingest/detail-cache.js'].map(f=>readFile(new URL(`../${f}`,import.meta.url),'utf8'))));
  const state={...oldState}, bySource=new Map(sources.map(s=>[s.id,oldJobs.filter(j=>j.source_id===s.id)]));
  const configured=sources.filter(s=>s.enabled&&(!sourceIds||sourceIds.includes(s.id))&&(group==='all'||dailyGroup(s)===group));
  const selected=new Set(configured.map(s=>s.id));
  const review=oldReview.filter(j=>!selected.has(j.source_id));
  const robots=new Map();
  async function checkRobots(source,url) {
    const u=new URL(url),origin=u.origin;
    if(!robots.has(origin))robots.set(origin,(async()=>{
      try {return (await client.get(`${origin}/robots.txt`,{hosts:source.allowed_hosts})).body;}catch(e){if(unavailableRobots(e,source))return '';throw e;}
    })());
    if(!robotsAllowed(await robots.get(origin),u.pathname+u.search)) throw new Error('robots.txt untersagt den Endpoint');
  }
  // Existing open jobs are checked daily. Boards with no accepted/open jobs are
  // rediscovered weekly, leaving the bounded daily budget for current vacancies.
  const hasOpen=id=>oldJobs.some(j=>j.source_id===id&&j.status==='active'&&j.classification.decision==='publish');
  const fresh=new Set();
  const enabled=configured.filter(s=>{
    const last=oldState[s.id]?.last_success,age=Date.parse(now)-Date.parse(last);
    // Jobicy asks for at most one automated traversal per hour, including
    // manual refresh workflows. Preserve the already confirmed snapshot.
    if(s.ats==='jobicy-api'&&last&&age>=0&&age<3600000){fresh.add(s.id);return false;}
    // Only one completed daily traversal of the paginated partner feed,
    // including when a manual refresh follows the scheduled workflow.
    if(s.ats==='arbeitnow-api'&&last&&age>=0&&last.slice(0,10)===now.slice(0,10)){fresh.add(s.id);return false;}
    const prev=oldState[s.id],empty=prev?.accepted_count===0&&prev.last_success&&!prev.accepted_ids?.length&&!hasOpen(s.id)&&['complete','not_modified'].includes(prev.status);
    if(sourceIds||!empty||s.check_empty_daily===true)return true;
    const emptyAge=Date.parse(now)-Date.parse(prev.last_success),day=Number.parseInt(hash(s.id).slice(0,8),16)%7;
    return emptyAge>=8*86400000||emptyAge>=20*3600000&&new Date(now).getUTCDay()===day;
  // When a bounded run ends early, retry the oldest open snapshots first.
  // Alphabetical order alone can repeatedly starve the same later employers.
  }).sort((a,b)=>(Date.parse(oldState[a.id]?.last_success)||0)-(Date.parse(oldState[b.id]?.last_success)||0)
    ||Number(hasOpen(b.id))-Number(hasOpen(a.id))
    ||a.id.localeCompare(b.id));
  const skipped=new Set(configured.filter(s=>!enabled.includes(s)).map(s=>s.id));
  review.push(...oldReview.filter(j=>skipped.has(j.source_id)));
  // Fixed worker pool, at most three global requests; client serializes each host.
  let next=0;
  async function worker() {while(next<enabled.length){
    const source=enabled[next++],prev=oldState[source.id]||{};
    const sourceProcessingVersion=hash({processingVersion,ats:source.ats,...(source.focus_fulltime?{focus_fulltime:true}:{}),retail_companies:source.retail_companies,agency_companies:source.agency_companies,jobs_sitemap:source.jobs_sitemap,reviewed_pdfs:source.reviewed_pdfs,endpoint:source.endpoint,board_url:source.board_url,reuse:source.reuse,...(source.detail_template?{detail_template:source.detail_template}:{}),language:source.language||null,location_evidence:source.location_evidence||[],withheld_job_ids:source.withheld_job_ids||[],allow_source_sections:source.allow_source_sections||false,position_aliases:source.position_aliases||{},role_sections:source.role_sections||{},metadata_conflicts:source.metadata_conflicts||{},...(source.publisher_companies?{publisher_companies:source.publisher_companies}:{}),inline_positions:source.inline_positions||{},withheld_job_reasons:source.withheld_job_reasons||{}});
    try {
      if(source.approval!=='metadata-only-approved'||!source.official_link_verified||!source.endpoint_verified_at||!source.terms_reviewed_at)throw new Error('Quellenfreigabe unvollständig');
      await checkRobots(source,source.endpoint);
      const cache=prev.processing_version===sourceProcessingVersion?prev:
        source.ats==='jobicy-api'?{accepted_ids:prev.accepted_ids}:
        source.ats==='yubhub-api'&&prev.complete_snapshot?{observed_ids:prev.observed_ids}:{};
      const result=await fetchBoard(source,client,cache,checkRobots,now);
      const discovered=[];
      const normalized=result.jobs.map(j=>{
        if(source.ats!=='arbeitnow-api'&&!source.multi_employer)return normalizeJob(j,source,now);
        const company=feedCompany(j.company_name,[...companies,...discovered],source);
        const job=normalizeJob(j,{...source,company_id:company.id},now);
        if(job.classification.decision!=='reject'&&!companies.some(c=>c.id===company.id)&&!discovered.some(c=>c.id===company.id))discovered.push(company);
        return job;
      });
      const reused=new Set(result.reused_ids||[]);
      const reusable=new Map([...(bySource.get(source.id)||[]),...oldReview.filter(j=>j.source_id===source.id)].map(j=>[j.id,j]));
      normalized.push(...[...reusable.values()].filter(j=>reused.has(j.source_job_id)).map(j=>({...j,last_seen:now,...(source.ats==='jobicy-api'?{status:'active',missing_count:0}:{})})));
      const observed=result.status==='not_modified'?prev.observed_ids:result.observed_ids||result.jobs.map(j=>String(j.id));
      const accepted=normalized.filter(j=>j.classification.decision==='publish');
      const uncertain=normalized.filter(j=>j.classification.decision==='review');
      // Quarantine suspicious empty/massive drops; only two independently complete confirmations release them.
      const oldCount=prev.raw_count||0, newCount=result.raw_count??result.jobs.length;
      const suspicious=source.ats!=='jobicy-api'&&result.status==='complete'&&oldCount>0&&(newCount===0||newCount<oldCount*0.5);
      const repeat=suspicious&&prev.pending_drop_count===newCount;
      if(suspicious&&!repeat) {
        state[source.id]={...prev,status:'review',last_attempt:now,error:'Leeres/stark eingebrochenes Board zur Bestätigung zurückgestellt',pending_drop_count:newCount};
        review.push(...oldReview.filter(j=>j.source_id===source.id));continue;
      }
      const closed_ids=[...new Set([...normalized.filter(j=>j.status==='closed').map(j=>j.source_job_id),...(result.closed_ids||[])])];
      companies.push(...discovered.filter(c=>!companies.some(existing=>existing.id===c.id)));
      bySource.set(source.id,mergeSource(bySource.get(source.id)||[],accepted,{status:result.status,observed_ids:observed,closed_ids,unconfirmed_ids:result.unconfirmed_ids},now));
      review.push(...uncertain);
      state[source.id]={status:result.status,last_attempt:now,last_success:now,complete_snapshot:true,raw_count:result.status==='not_modified'?prev.raw_count:newCount,
        accepted_count:result.status==='not_modified'?prev.accepted_count:accepted.length,observed_ids:observed,processing_version:sourceProcessingVersion,etag:result.etag,last_modified:result.last_modified,error:null,
        ...(result.detail_cache?{detail_cache:result.detail_cache}:{})};
      if(source.ats==='jobicy-api')state[source.id].accepted_ids=[...new Set([...accepted.filter(j=>j.status==='active').map(j=>j.source_job_id),...(result.unconfirmed_ids||[])])];
      if(result.status==='not_modified')review.push(...oldReview.filter(j=>j.source_id===source.id));
    } catch(error) {
      state[source.id]={...prev,status:error instanceof PartialError?'partial':'error',last_attempt:now,error:error.message};
      review.push(...oldReview.filter(j=>j.source_id===source.id));
    }
  }}
  await Promise.all(Array.from({length:Math.min(3,enabled.length)},worker));
  const snapshot={jobs:[...bySource.values()].flat(),state,review};
  validateData({...snapshot,companies,sources});
  await atomicJson(join(rootDir,'data/companies.json'),companies.sort((a,b)=>a.id.localeCompare(b.id)));
  await saveSnapshot(rootDir,snapshot);
  const report={...client.metrics(),group,configured:configured.length,skipped_empty:skipped.size-fresh.size,...(fresh.size?{skipped_fresh:fresh.size}:{}),attempted:enabled.length,successful:enabled.filter(s=>['complete','not_modified'].includes(state[s.id]?.status)).length,
    failed:enabled.filter(s=>['error','partial','review'].includes(state[s.id]?.status)).length,
    active:snapshot.jobs.filter(j=>j.status==='active').length,review:review.length};
  await atomicJson(join(rootDir,'work/last-ingest.json'),report).catch(()=>{});
  console.log(JSON.stringify(report));
  return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const group=resolveGroup(process.env.ATLAS_SCHEDULE,process.env.ATLAS_GROUP||'all');
  await ingest({group});
}
