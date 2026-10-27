import {PartialError} from '../http.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {hash} from '../../lib/safe.js';
import {reusableDetail} from '../detail-cache.js';

export async function fetchVodafone(source,client,first,checkRobots,previous={},now=new Date().toISOString()){
  let response=first,total=null,start=0;const positions=new Map();
  while(true){
    const p=JSON.parse(response.body),data=p.data;
    if(p.status!==200||p.error?.message||p.error?.body||!Number.isInteger(data?.count)||!Array.isArray(data.positions)||data.count>2000)throw new PartialError('Vodafone: ungültige Suchantwort');
    total??=data.count;
    if(data.count!==total||!data.positions.length&&start<total)throw new PartialError('Vodafone: Suchbestand während Pagination verändert');
    for(const j of data.positions){if(!j.id||!j.name||!Array.isArray(j.locations)||positions.has(String(j.id)))throw new PartialError('Vodafone: doppelte/unvollständige Position');positions.set(String(j.id),j);}
    start+=data.positions.length;if(start>=total)break;
    const next=new URL(source.endpoint);next.searchParams.set('start',String(start));await checkRobots(source,next.href);
    response=await client.get(next.href,{hosts:source.allowed_hosts});
  }
  if(positions.size!==total)throw new PartialError('Vodafone: Pagination unvollständig');
  const jobs=[],reused_ids=[],detail_cache={};
  for(const j of positions.values()){
    const raw={id:String(j.id),position_id:String(j.atsJobId||j.id),title:j.name,locations:j.locations,date_posted:Number.isFinite(j.postedTs)?new Date(j.postedTs*1000).toISOString():null,description:'',url:new URL(j.positionUrl,source.board_url).href};
    if(shouldFetchMarketingDetail(j.name)){
      if(reusableDetail(previous,raw,source.id,now)){reused_ids.push(raw.id);detail_cache[raw.id]=previous.detail_cache[raw.id];continue;}
      const fingerprint=hash(raw);
      const endpoint=`https://jobs.vodafone.com/api/pcsx/position_details?position_id=${encodeURIComponent(j.id)}&domain=vodafone.com&hl=en`;
      await checkRobots(source,endpoint);const p=JSON.parse((await client.get(endpoint,{hosts:source.allowed_hosts})).body),detail=p.data;
      if(p.status!==200||p.error?.message||p.error?.body||p.metadata?.isFallback===true||String(detail?.id)!==String(j.id)||typeof detail.jobDescription!=='string')throw new PartialError('Vodafone: Detail nicht bestätigt');
      raw.description=detail.jobDescription;raw.url=detail.publicUrl||raw.url;
      const apply=detail.positionUserActions?.applyAction?.status;
      if(['expired','closed'].includes(apply))raw.closed=true;
      else if(apply!=='allowed')throw new PartialError('Vodafone: Bewerbungsstatus unklar');
      detail_cache[raw.id]={fingerprint,verified_at:now};
    }
    jobs.push(raw);
  }
  return {status:'complete',jobs,observed_ids:[...positions.keys()],raw_count:positions.size,reused_ids,detail_cache,etag:null,last_modified:null};
}
