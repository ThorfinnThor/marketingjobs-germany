import {decode,plain} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

const root='https://www.hws.de/karriere';
const fail=()=>{throw new PartialError('HWS: Seite, Stellenliste oder Navigation unvollständig');};
function link(href,detail){
  const u=new URL(decode(href),root),q=u.searchParams;
  const prefix=detail?'tx_nspersonio_pi2':'tx_nspersonio_pi1';
  const id=q.get(prefix+(detail?'[job]':'[currentPage]'));
  if(u.origin!=='https://www.hws.de'||u.username||u.password||u.hash||
     u.pathname!==(detail?'/karriere/stellenangebot':'/karriere')||
     q.size!==(detail?4:3)||q.get(prefix+'[controller]')!=='Jobs'||
     detail&&q.get(prefix+'[action]')!=='detail'||!/^[1-9]\d*$/.test(id)||
     !/^[a-f0-9]{32}$/.test(q.get('cHash')||''))fail();
  return {id,url:u.href};
}
// HWS publishes a paged employer list through its own site. Its local IDs
// are not public ATS posting IDs. Use only links actually present on the page.
export async function fetchHws(s,client,first,robots){
  if(s.company_id!=='hws-holding'||s.board_url!==root||s.endpoint!==root||!s.discovery_only)fail();
  let body=first.body;
  const seen=new Set(),jobs=[];
  for(let page=1;page<=16;page++){
    const nav=body.match(/<div class="ns-personio-pagination">\s*<ul[^>]*>([\s\S]*?)<\/ul>/)?.[1];
    if(!body.includes('</html>')||!nav||
       !/^HWS\s+\/\/\/\s+Karriere$/.test(plain(body.match(/<title[^>]*>([^<]+)<\/title>/)?.[1]||'')))fail();
    const active=[...nav.matchAll(/<a class="ns-page-link active paginate pagination-link"\s+href="([^"]+)"\s*>(\d+)<\/a>/g)];
    if(active.length!==1||Number(active[0][2])!==page||Number(link(active[0][1],false).id)!==page)fail();
    const cards=[...body.matchAll(/<a class="ns-personio-job-teaser"\s+href="([^"]+)">\s*<div class="ns-personio-job__meta">\s*<h3>([^<]+)<\/h3>/g)];
    if(!cards.length||cards.length>10||cards.length!==(body.match(/class="ns-personio-job-teaser"/g)||[]).length)fail();
    for(const [,href,text] of cards){
      const {id,url}=link(href,true),title=plain(text);
      if(seen.has(id)||!title)fail();
      seen.add(id);
      if(shouldFetchMarketingDetail(title))jobs.push({id,title,url,locations:[],description:'',needs_detail_review:true});
    }
    const next=nav.match(/<li class="page-nav">\s*<a class="ns-page-link paginate pagination-link"\s+href="([^"]+)"/);
    const numbers=[...nav.matchAll(/>(\d+)<\/a>/g)].map(m=>Number(m[1]));
    if(!next){
      if(nav.includes('page-nav')||numbers.at(-1)!==page||/pagination-link--disable/.test(nav.slice(nav.indexOf(active[0][0]))))fail();
      return {jobs,raw_count:seen.size,status:'complete'};
    }
    const {id,url}=link(next[1],false);
    if(page===16||Number(id)!==page+1||!numbers.includes(page+1)||cards.length!==10)fail();
    await robots(s,url);
    body=(await client.get(url,{hosts:s.allowed_hosts})).body;
  }
  fail();
}
