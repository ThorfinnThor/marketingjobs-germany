import {PartialError} from '../http.js';

export async function fetchJobicy(source,client,first,checkRobots,previous){
  const jobs=new Map(),cursors=new Set();let response=first,url=source.endpoint;
  for(let page=1;;page++){
    const p=JSON.parse(response.body);
    if(p.success!==true||p.statusCode!==200||!Array.isArray(p.jobs)||p.jobCount!==p.jobs.length||typeof p.hasMore!=='boolean'||p.hasMore!==(typeof p.nextCursor==='string'&&!!p.nextCursor)||!p.hasMore&&p.nextCursor!==null)throw new PartialError('Jobicy: unvollständige Pagination');
    if(p.appliedFilters?.geo!=='germany'||p.appliedFilters?.industry!=='marketing')throw new PartialError('Jobicy: Filter nicht bestätigt');
    for(const j of p.jobs){
      const u=new URL(j.url);
      if(!Number.isInteger(j.id)||!j.jobTitle||!j.companyName||typeof j.jobDescription!=='string'||typeof j.jobGeo!=='string'||u.origin!=='https://jobicy.com'||!u.pathname.startsWith('/jobs/'))throw new PartialError('Jobicy: unvollständige Position');
      jobs.set(String(j.id),{id:String(j.id),title:j.jobTitle,company_name:j.companyName,url:u.href,description:j.jobDescription,
        locations:[],remote_type:'Remote',eligible_countries:/\bGermany\b/i.test(j.jobGeo)?['DE']:[],date_posted:j.pubDate});
    }
    if(!p.hasMore)break;
    if(page>=15||cursors.has(p.nextCursor))throw new PartialError('Jobicy: Seitenbudget oder wiederholter Cursor');
    cursors.add(p.nextCursor);const next=new URL(source.endpoint);next.searchParams.set('cursor',p.nextCursor);url=next.href;
    await checkRobots(source,url);response=await client.get(url,{hosts:source.allowed_hosts});
  }
  // The discovery feed only covers seven days. Older vacancies require an
  // explicit status check; absence from discovery is not evidence of closure.
  const stored=(previous.accepted_ids||[]).filter(id=>!jobs.has(id)),reused_ids=[],closed_ids=[],unconfirmed_ids=[];
  for(let i=0;i<stored.length;i+=100){
    const ids=stored.slice(i,i+100),statusUrl=`https://jobicy.com/api/jobs/status?ids=${ids.join(',')}`;
    await checkRobots(source,statusUrl);const p=JSON.parse((await client.get(statusUrl,{hosts:source.allowed_hosts})).body);
    if(p.success!==true||p.statusCode!==200||p.count!==ids.length||!Array.isArray(p.jobs)||new Set(p.jobs.map(j=>String(j.id))).size!==ids.length||p.jobs.some(j=>!ids.includes(String(j.id))||!['active','closed','unknown'].includes(j.status)))throw new PartialError('Jobicy: Statusprüfung unvollständig');
    for(const j of p.jobs)(j.status==='active'?reused_ids:j.status==='closed'?closed_ids:unconfirmed_ids).push(String(j.id));
  }
  return {status:'complete',jobs:[...jobs.values()],raw_count:jobs.size,observed_ids:[...jobs.keys(),...reused_ids],reused_ids,closed_ids,unconfirmed_ids,etag:null,last_modified:null};
}
