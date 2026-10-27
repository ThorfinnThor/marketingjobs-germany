import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { sortById } from './safe.js';
import { effectiveStatus } from './normalize.js';

export const readJson = async path => JSON.parse(await readFile(path,'utf8'));
export async function atomicJson(path,value) {
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp,`${JSON.stringify(value,null,2)}\n`,{mode:0o600});
  await rename(temp,path);
}
export function mergeSource(previous,incoming,result,now) {
  if (!['complete','not_modified'].includes(result.status)) return previous;
  if (result.status === 'not_modified') return previous.map(j=>{
    if(j.status==='closed')return j;
    const observed=result.observed_ids ? result.observed_ids.includes(j.source_job_id) : !j.missing_count;
    if(observed)return {...j,last_seen:now,missing_count:0,status:j.status==='stale'?'active':j.status};
    const missing=(j.missing_count||0)+1;
    return {...j,missing_count:missing,status:missing>=2?'closed':effectiveStatus(j,now)};
  });
  const current = new Map(incoming.map(j=>[j.id,j]));
  for (const old of previous) {
    if(result.unconfirmed_ids?.includes(old.source_job_id)){current.set(old.id,{...old,status:'review'});continue;}
    if(result.closed_ids?.includes(old.source_job_id)){current.set(old.id,{...old,last_seen:now,status:'closed'});continue;}
    const next = current.get(old.id);
    if (next) {
      next.first_seen=old.first_seen;
      next.missing_count=0;
    } else if (result.observed_ids?.includes(old.source_job_id)) {
      // A job still present but failing classification must enter review, never remain published.
      current.set(old.id,{...old,last_seen:now,status:'review'});
    } else {
      const missing=(old.missing_count||0)+1;
      current.set(old.id,{...old,missing_count:missing,status:missing>=2?'closed':effectiveStatus(old,now)});
    }
  }
  return sortById([...current.values()]);
}
export async function saveSnapshot(root,{jobs,state,review}) {
  await mkdir(join(root,'data'),{recursive:true});
  // All values validated before any rename. jobs.json is the public snapshot commit point.
  await atomicJson(join(root,'data/review.json'),sortById(review));
  await atomicJson(join(root,'data/source-state.json'),Object.fromEntries(Object.entries(state).sort(([a],[b])=>a.localeCompare(b))));
  await atomicJson(join(root,'data/jobs.json'),sortById(jobs));
}
