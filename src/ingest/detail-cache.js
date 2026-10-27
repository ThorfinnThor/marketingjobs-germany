import {hash} from '../lib/safe.js';

export function reusableDetail(previous,job,sourceId,now){
  const cache=previous.detail_cache?.[String(job.id)],fingerprint=hash(job);
  if(!cache||cache.fingerprint!==fingerprint||!previous.complete_snapshot)return false;
  const age=Date.parse(now)-Date.parse(cache.verified_at),day=Number.parseInt(hash(`${sourceId}:${job.id}`).slice(0,8),16)%7;
  return age>=0&&age<8*86400000&&(age<20*3600000||new Date(now).getUTCDay()!==day);
}
