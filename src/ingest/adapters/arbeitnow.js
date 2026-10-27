import {PartialError} from '../http.js';

// Official free Job Board API. Pages can overlap; a slug is one provider posting.
// A source is complete only when the actual next link is null. Rate failures or
// pagination/schema changes discard the entire attempt and preserve the snapshot.
export async function fetchArbeitnow(source,client,first,checkRobots) {
  const jobs=new Map();let response=first,page=1;
  while(true){
    const payload=JSON.parse(response.body);
    if(!Array.isArray(payload.data)||payload.meta?.current_page!==page||!payload.links||!Object.hasOwn(payload.links,'next'))throw new PartialError('Arbeitnow: unvollständige Pagination');
    for(const row of payload.data){
      if(!row.slug||!row.title||!row.company_name||typeof row.description!=='string'||typeof row.location!=='string')throw new PartialError('Arbeitnow: Pflichtfelder fehlen');
      const url=new URL(row.url);
      if(!['https://www.arbeitnow.com','https://www.arbeitnow.co.uk','https://www.arbeitnow.fr','https://www.arbeitnow.ch','https://www.arbeitnow.nl'].includes(url.origin)||!url.pathname.startsWith('/jobs/'))throw new PartialError('Arbeitnow: unerwartete Anzeigen-URL');
      if(!jobs.has(row.slug))jobs.set(row.slug,{id:row.slug,title:row.title,company_name:row.company_name,description:row.description,locations:[row.location],remote_type:row.remote===true?'Remote':null,url:url.href,date_posted:null});
    }
    if(payload.links.next===null)break;
    if(page>=(source.max_pages||40))throw new PartialError('Arbeitnow: Seitenbudget erreicht');
    const next=new URL(payload.links.next);
    if(next.origin!=='https://www.arbeitnow.com'||next.pathname!=='/api/job-board-api'||next.search!==`?page=${page+1}`)throw new PartialError('Arbeitnow: unerwarteter Folgelink');
    await checkRobots(source,next.href);
    // The provider asks for restrained API usage; a single daily traversal only.
    client.check();await client.sleep(3000);client.check();
    response=await client.get(next.href,{hosts:source.allowed_hosts});page++;
  }
  return {status:'complete',jobs:[...jobs.values()],etag:null,last_modified:null};
}
