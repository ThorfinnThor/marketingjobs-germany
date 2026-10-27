import {plain} from '../../lib/safe.js';
import {parsePersonioDetail} from './personio-html.js';

// Only the complete, observed Softgarden vacancies template, not arbitrary HTML.
export function parseSoftgardenBoard(html,source) {
  const ids=html.match(/var complete_job_id_list\s*=\s*jobs_selected\s*=\s*(\[[\d,\s]*\]);/)?.[1];
  if(!ids)throw new Error('Softgarden-Template ohne vollständige ID-Liste');
  const expected=JSON.parse(ids),blocks=[...html.matchAll(/<div class="matchElement" id="job_id_(\d+)">/g)];
  const jobs=blocks.map((m,i)=>{
    const block=html.slice(m.index,blocks[i+1]?.index??html.indexOf('</section>',m.index));
    const anchor=block.match(/class="matchValue title"[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if(!anchor||!plain(anchor[2]))throw new Error('Softgarden-Position ohne Titel/Link');
    const url=new URL(anchor[1].replace(/&amp;/g,'&'),source.board_url);
    if(url.origin!==new URL(source.board_url).origin||!url.pathname.startsWith('/job/'+m[1]+'/'))throw new Error('Softgarden-Position außerhalb des verifizierten Boards');
    return {id:m[1],title:plain(anchor[2]),url:url.href,description:'',locations:[...block.matchAll(/<span class="location-view-item">([\s\S]*?)<\/span>/g)].map(m=>({label:plain(m[1])}))};
  });
  const actual=new Set(jobs.map(j=>j.id));
  if(actual.size!==jobs.length||new Set(expected).size!==expected.length||expected.length!==jobs.length||expected.some(id=>!actual.has(String(id))))throw new Error('Softgarden-Liste unvollständig oder doppelt');
  return jobs;
}
export function parseSoftgardenDetail(html,raw) {
  const canonical=html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
  if(!canonical||new URL(canonical).origin!==new URL(raw.url).origin||!new URL(canonical).pathname.startsWith('/job/'+raw.id+'/'))throw new Error('Softgarden-Detailidentität abweichend');
  const detail=parsePersonioDetail(html,raw);
  return {...detail,locations:[...raw.locations,...detail.locations]};
}
