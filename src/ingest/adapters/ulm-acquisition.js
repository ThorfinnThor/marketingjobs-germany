import {collect,expiry,posting,postings,requireData,text} from './corporate.js';

export function rossi(s,html){
  const entries=postings(html),jobs=[];
  requireData(entries.length&&entries.every(j=>j.hiringOrganization?.name==='Rossi Group')&&
    entries.length===(html.match(/<article\b[^>]*\bid="[^"]+"/gi)||[]).length,'Rossi: Stellenliste unvollständig');
  for(const entry of entries){
    if(!/^Head of Performance Marketing\b/i.test(entry.title))continue;
    const url=s.board_url+'#marketing';
    const article=html.match(/<article\b[^>]*\bid="marketing"[^>]*>([\s\S]*?)<\/article>/i)?.[1];
    const location=entry.jobLocation?.address;
    const types=[].concat(entry.employmentType);
    requireData(entry.url===url&&article&&/Head of Performance Marketing/i.test(text(article))&&
      /href="#bewerben"/.test(article)&&/id="bewerben"/.test(html)&&location?.addressLocality==='Ulm'&&
      location.addressCountry==='DE'&&/Paid Ads/i.test(entry.description),'Rossi: Stellenanker oder Standort geändert');
    if(!types.includes('FULL_TIME'))continue;
    const mixed=types.includes('PART_TIME');
    requireData(/Vollzeit/i.test(text(article))&&mixed===/Teilzeit/i.test(text(article)),'Rossi: Arbeitszeit widersprüchlich');
    jobs.push({id:'marketing',section_id:'marketing',url,title:'Leitung Performance Marketing – Paid Ads',
      locations:[{label:'Ulm'}],employment_type:mixed?'Vollzeit / Teilzeit':'Vollzeit',
      date_posted:entry.datePosted,valid_through:expiry(entry.validThrough),description:'Aufgaben: '+text(entry.description)});
  }
  requireData(jobs.length<=1,'Rossi: doppelte Position');
  return {jobs,raw_count:entries.length,status:'complete'};
}

function rsuDetail(row,html){
  const j=posting(html),locations=[].concat(j.jobLocation).map(l=>l?.address);
  requireData(j.hiringOrganization?.name==='RSU'&&text(j.title)===row.title&&/\bBewerben\b/.test(text(html))&&
    locations.length===1&&locations[0]?.addressLocality==='Ulm'&&locations[0].addressRegion==='DE-BW',
    'RSU: Anzeige, Bewerbungsstatus oder Ort geändert');
  if(j.employmentType!=='FULL_TIME')return null;
  requireData(/Arbeitszeit Vollzeit Standort/.test(text(html)),'RSU: Arbeitszeit unklar');
  const tasks=text(j.responsibilities);
  let title;
  if(/Newsletter/i.test(row.title)&&/E-Mail-Marketing/i.test(tasks))title='E-Mail-Marketing-Manager – Newsletter';
  else if(/performance marketing/i.test(row.title)&&/Kampagnen|Ads/i.test(tasks))title='Performance Marketing – Kampagnenmanagement';
  else if(/\bCRM\b/i.test(row.title)&&/Kundenbindung|Newsletter|Lifecycle/i.test(tasks))title='CRM-Marketing – Kundenbindung';
  else if(/growth marketing/i.test(row.title)&&/Wachstum|Growth/i.test(tasks))title='Growth Marketing';
  else requireData(false,'RSU: neue Aufgaben prüfen');
  return {id:row.id,url:row.url,title,locations:[{label:'Ulm'}],employment_type:'Vollzeit',
    date_posted:j.datePosted,valid_through:expiry(j.validThrough),description:'Aufgaben: '+tasks};
}

function artdecoDetail(row,html){
  const j=posting(html),locations=[].concat(j.jobLocation);
  requireData(j.hiringOrganization?.name==='ARTDECO cosmetic'&&text(j.title)===row.title&&
    locations.length===1&&locations[0]?.address?.addressLocality==='Karlsfeld'&&locations[0].address.addressRegion==='DE-BY'&&
    /\bBewerben\b/.test(text(html)),'ARTDECO: Stelle, Bewerbung oder Ort prüfen');
  if(j.employmentType!=='FULL_TIME')return null;
  const tasks=text(j.responsibilities);
  requireData(/Arbeitszeit Vollzeit Standort/.test(text(html))&&/paid-social-kampagnen/i.test(tasks)&&
    /Schwerpunkt Meta/i.test(tasks),'ARTDECO: Zeit oder Aufgaben abweichend');
  return {id:row.id,url:row.url,title:'Paid Social und Native Ads – Schwerpunkt Meta',employment_type:'Vollzeit',
    locations:[{label:'Karlsfeld',city:'Karlsfeld',country:'DE',region:'Bayern'}],
    date_posted:j.datePosted,valid_through:expiry(j.validThrough),description:'Aufgaben: '+tasks};
}

export async function fetchUlmAcquisition(s,client,{body},robots){
  if(s.company_id==='rossi-group')return rossi(s,body);
  const art=s.company_id==='artdeco';
  requireData((art?/ARTDECO \| Stellenportal/.test(body):s.company_id==='rsu'&&/RSU Jobs/.test(body))&&/HRworks/i.test(body)&&
    !/rel=['"]next['"]|\bpagination\b/i.test(body),'HRworks: Liste oder Seitennavigation geändert');
  const cards=[...body.matchAll(/<a\b[^>]*href=['"]\/de\?id=([a-f0-9]+)['"](?:[^>"']|"[^"]*"|'[^']*')*>\s*(?:<span[^>]*><\/span>)?\s*<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)];
  requireData(cards.length&&cards.length===new Set([...body.matchAll(/href=['"]\/de\?id=([^'"]+)/gi)].map(m=>m[1])).size&&
    new Set(cards.map(m=>m[1])).size===cards.length,'HRworks: unvollständige Stellenkarten');
  const list=cards.map(([,id,title])=>({id,title:text(title),url:s.board_url+'?id='+id}))
    .filter(j=>art?/paid social.*native ads/i.test(j.title):/newsletter|e-mail-marketing|performance marketing|growth marketing|\bcrm\b/i.test(j.title));
  return collect(s,client,robots,list,art?artdecoDetail:rsuDetail,cards.length,8);
}
