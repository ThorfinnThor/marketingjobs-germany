import {plain,keyText} from '../../lib/safe.js';

export function parseUnitedBoard(html,source){
  const count=html.match(/Es wurden\s+(\d+)\s+Ergebnisse gefunden/),rows=[...html.matchAll(/<a href="([^"]*\/stellenangebot\/[^"#]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  if(!count||rows.length!==Number(count[1]))throw new Error('United Internet: Liste unvollständig');
  const jobs=new Map();
  for(const [,href,block] of rows){
    const title=plain(block.match(/<div class="joboffer-title[^"\n]*show-for-large"[^>]*>([\s\S]*?)<\/div>/)?.[1]);
    const field=icon=>plain(block.match(new RegExp(`<i class="[^"\\n]*fa-${icon}"></i>([\\s\\S]*?)</div>`))?.[1]);
    const id=field('hashtag'),city=field('map-marker-alt'),url=new URL(href,source.board_url);
    if(!id||!title||!city||url.origin!==new URL(source.board_url).origin)throw new Error('United Internet: Position ohne Pflichtangaben');
    // Two IONOS event postings share a reference but differ in title, scope
    // and location. Quarantine this reviewed pair without combining locations.
    const native=url.pathname.match(/stellenangebot\/(?:[a-z]+-)?(\d+)-/i)?.[1];
    if(id==='I-1681'&&source.withheld_job_ids?.includes(id)){
      const expected={'5027358101':'Event Manager (w/m/d)','5027317101':'Event Marketing Manager (w/m/d)'};
      if(expected[native]!==title)throw new Error('United Internet: geänderte Event-Referenz');
      if(!jobs.has(id)||native==='5027317101')jobs.set(id,{id,title,description:'',locations:[city],url:url.href,detail_native_id:native});
      continue;
    }
    const previous=jobs.get(id);
    if(previous){if(keyText(previous.title).replace(/[^a-z0-9]/g,'')!==keyText(title).replace(/[^a-z0-9]/g,''))throw new Error('United Internet: widersprüchliche Referenz');previous.locations.push(city);continue;}
    jobs.set(id,{id,title,description:'',locations:[city],url:url.href,detail_native_id:url.pathname.match(/stellenangebot\/(?:[a-z]+-)?(\d+)-/i)?.[1],employment_type:field('clock')||null});
  }
  return [...jobs.values()];
}
export function parseUnitedDetail(html,job){
  const native=html.match(/class="joboffer-details"\s+data-job-id="([^"]+)"/)?.[1];
  const structured=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).filter(p=>p['@type']==='JobPosting');
  if(native!==job.detail_native_id||structured.length!==1||plain(structured[0].title)!==job.title||!structured[0].description)throw new Error('United Internet: Detailidentität nicht bestätigt');
  const p=structured[0],locations=[p.jobLocation].flat().map(l=>({city:l.address?.addressLocality,country:l.address?.addressCountry,region:l.address?.addressRegion}));
  if(locations.some(l=>!l.city||!l.country))throw new Error('United Internet: Detailstandort fehlt');
  return {...job,description:p.description,locations,date_posted:p.datePosted||null,valid_through:p.validThrough||null};
}
