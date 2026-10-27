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
    return {id:m[1],title:plain(anchor[2]),url:url.href,description:'',locations:[...block.matchAll(/<span class="location-view-item">([\s\S]*?)<\/span>/g)].map(m=>({label:plain(m[1]).replace(/,\s*$/,'')}))};
  });
  const actual=new Set(jobs.map(j=>j.id));
  if(actual.size!==jobs.length||new Set(expected).size!==expected.length||expected.length!==jobs.length||expected.some(id=>!actual.has(String(id))))throw new Error('Softgarden-Liste unvollständig oder doppelt');
  return jobs;
}
export function parseSoftgardenDetail(html,raw,source={}) {
  const canonical=html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
  if(!canonical||new URL(canonical).origin!==new URL(raw.url).origin||new URL(canonical).pathname.match(/^\/job\/(\d+)(?:\/|$)/)?.[1]!==raw.id)throw new Error('Softgarden-Detailidentität abweichend');
  const detail=parsePersonioDetail(html,raw);
  if(source.detail_template==='softgarden-visible-location'){
    const blocks=[...html.matchAll(/<div class="label-location-container">\s*<div class="header-icon [^"]*job-location[^"]*"><\/div>([\s\S]*?)<\/div>/g)];
    const singles=[...html.matchAll(/<li class="job-location">\s*<div class="header-icon location-light-icon">\s*<div class="label-container">([^<]+)<\/div>/g)];
    if(blocks.length+singles.length!==1||!detail.locations.some(l=>/^(Deutschland|DE)$/i.test(l.country)))throw new Error('Softgarden: vollständiger deutscher Standortbereich fehlt');
    const locations=plain((blocks[0]||singles[0])[1]).split(/\s*\/\s*/).map(label=>{if(label==='Deutschland')return{label,country:'DE'};const city=label.match(/\b\d{5}\s+([^\n]+)$/)?.[1];if(!city||!source.location_evidence?.some(e=>e.city===city&&e.country==='DE'))throw new Error('Softgarden: neuen sichtbaren Arbeitsort prüfen');return{label,city,country:'DE'};});
    const remote=html.match(/<li class="job-remotestatus">[\s\S]*?<div class="label-container">\s*(Remote|Hybrid|Vor Ort)\s*<\/div>/)?.[1];
    return{...detail,locations,remote_type:remote||detail.remote_type,employment_type:/Werkstudent/i.test(raw.title)?'Werkstudent':detail.employment_type};
  }
  return {...detail,locations:[...raw.locations,...detail.locations.map(l=>({...l,city:l.city==='-'?null:l.city,region:l.region==='-'?null:l.region,label:l.label==='-'?null:l.label}))]};
}
