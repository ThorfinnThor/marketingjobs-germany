import { parsePersonio } from './personio.js';
import { parseAshby } from './ashby.js';
import { parseGreenhouse } from './greenhouse.js';
import { parsePersonioBoard,parsePersonioDetail } from './personio-html.js';
import { parseSmarketerBoard,parseSmarketerDetail } from './smarketer.js';
import { classify } from '../../lib/taxonomy.js';

export async function fetchBoard(source,client,previous={},checkRobots=async()=>{}) {
  const headers={};
  const detailBoard=['personio-html','smarketer-html'].includes(source.ats);
  if(!detailBoard&&previous.complete_snapshot && previous.etag) headers['if-none-match']=previous.etag;
  else if(!detailBoard&&previous.complete_snapshot && previous.last_modified) headers['if-modified-since']=previous.last_modified;
  const response=await client.get(source.endpoint,{hosts:source.allowed_hosts,headers});
  if(response.status===304) {
    if(!previous.complete_snapshot)throw new Error('304 ohne vollständigen Snapshot');
    return {status:'not_modified',jobs:[],etag:previous.etag,last_modified:previous.last_modified};
  }
  if(detailBoard) {
    const jobs=(source.ats==='personio-html'?parsePersonioBoard:parseSmarketerBoard)(response.body,source);
    for(let i=0;i<jobs.length;i++) {
      if(classify(jobs[i].title).decision==='reject')continue;
      await checkRobots(source,jobs[i].url);
      let detail;
      try{detail=await client.get(jobs[i].url,{hosts:source.allowed_hosts});}catch(error){if(error.message==='HTTP 410'){jobs[i].closed=true;continue;}throw error;}
      jobs[i]=(source.ats==='personio-html'?parsePersonioDetail:parseSmarketerDetail)(detail.body,jobs[i]);
    }
    return {status:'complete',jobs,etag:null,last_modified:null};
  }
  const parser={personio:parsePersonio,ashby:parseAshby,greenhouse:parseGreenhouse}[source.ats];
  if(!parser) throw new Error(`Nicht aktivierter Adapter: ${source.ats}`);
  const payload=source.ats==='personio'?response.body:JSON.parse(response.body);
  const jobs=parser(payload,source);
  if(new Set(jobs.map(j=>String(j.id))).size!==jobs.length)throw new Error('Doppelte Quell-IDs im Board');
  return {status:'complete',jobs,etag:response.headers.etag||null,last_modified:response.headers['last-modified']||null};
}
