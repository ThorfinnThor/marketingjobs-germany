import {decode,plain} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

const label=x=>plain(x||'').replace(/\s+/g,' ').trim();
const fail=msg=>{throw new PartialError(msg);};
const dfa='https://www.deutsche-friseur-akademie.de';
export const dfaJobs=dfa+'/jobs';

const hensoldt='https://jobs.hensoldt.net';
export const hensoldtJobs=hensoldt+'/search/?q=Marketing&locale=de_DE';

export function hensoldtCards(html){
  const count=html.match(/id="tile-search-results-label">Es werden 1 bis (\d+) von (\d+) Stellen angezeigt</);
  const tiles=html.split('<li class="job-tile job-id-').slice(1),ids=new Set();
  if(!count||!tiles.length||tiles.length!==Number(count[1])||tiles.length!==Number(count[2])||tiles.length>25||
     !html.includes('Suchergebnisse für &quot;Marketing&quot;.')||!html.includes('</html>'))fail('HENSOLDT: Suchseite unvollständig');
  return tiles.map((tile,i)=>{
    const id=tile.match(/^(\d+) job-row-index-/)?.[1];
    const path=decode(tile.match(/data-url="([^"]+)"/)?.[1]||'');
    const link=tile.match(/<a class="jobTitle-link [^"]+"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    const location=label(tile.match(/-desktop-section-multilocation-value">([^<]+)</)?.[1]);
    if(!id||ids.has(id)||!tile.includes('data-row-index="'+(i+1)+'"')||!location||
       !/^\/job\/[^/?#]+\/\d+\/$/.test(path)||!path.endsWith('/'+id+'/')||new URL(path,hensoldt).pathname!==path||
       !link||decode(link[1])!==path||!label(link[2]))fail('HENSOLDT: Jobkarte verändert');
    ids.add(id);
    return {url:hensoldt+path,tileId:id,title:label(link[2]),location};
  });
}

export function hensoldtJob(html,card){
  const canonical=decode(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]||'');
  const title=label(html.match(/itemprop="title"[^>]*>([^<]+)</)?.[1]);
  const id=label(html.match(/data-careersite-propertyid="customfield5"[^>]*>([^<]+)</)?.[1]);
  const org=label(html.match(/data-careersite-propertyid="businessunit"[^>]*>([^<]+)</)?.[1]);
  const place=label(html.match(/<span class="jobGeoLocation">([^<]+)</)?.[1]);
  const city=place.match(/^([^,]+), DE, \d{5}$/)?.[1];
  const date=html.match(/<meta itemprop="datePosted" content="([^"]+)"/)?.[1];
  if(!/^\d+$/.test(id)||!html.includes('"internalId":"'+id+'-de_DE"')||title!==card.title||canonical!==card.url||
     !city||place!==card.location||!html.includes('itemprop="streetAddress" content="'+place+'"')||
     !html.includes('itemprop="hiringOrganization" content="HENSOLDT"')||
     !['HENSOLDT AG','HENSOLDT Sensors GmbH','ESG Elektroniksystem- und Logistik-GmbH'].includes(org)||
     !html.includes('href="/talentcommunity/apply/'+card.tileId+'/?locale=de_DE"')||
     !Number.isFinite(Date.parse(date))||!html.includes('</html>'))fail('HENSOLDT: Stelle nicht bestätigt');
  const parts=html.match(/<strong>(?:Ihre|Deine) Aufgaben<\/strong>([\s\S]*?)<strong>(?:Ihr|Dein) Profil<\/strong>([\s\S]*?)<\/ul>/);
  if(!parts||label(parts[1]).length<40||label(parts[2]).length<40)fail('HENSOLDT: Aufgaben oder Profil fehlen');
  // Language variants have distinct numeric tile IDs but the same requisition.
  return {id,title,url:canonical,date_posted:new Date(date).toISOString().slice(0,10),locations:[{city,country:'DE'}],
    employment_type:/Werkstudent/i.test(title)?'Werkstudent':null,language:'de',
    description:'Deine Aufgaben:\n'+label(parts[1])+'\nDein Profil:\n'+label(parts[2])};
}

export async function fetchHensoldt(source,client,response,robots){
  if(source.company_id!=='hensoldt-group'||source.endpoint!==hensoldtJobs)fail('HENSOLDT: Unbekanntes Portal');
  const cards=hensoldtCards(response.body),jobs=[];
  for(const card of cards.filter(c=>shouldFetchMarketingDetail(c.title))){
    await robots(source,card.url);
    const job=hensoldtJob((await client.get(card.url,{hosts:source.allowed_hosts})).body,card);
    if(jobs.some(j=>j.id===job.id))fail('HENSOLDT: Stellen-ID mehrfach vorhanden');
    jobs.push(job);
  }
  return {status:'complete',jobs,raw_count:cards.length};
}

export function dfaCards(html){
  const cards=html.split('<div class="f-career-card">').slice(1),ids=new Set();
  if(!cards.length||!html.includes('</html>')||cards.length!==(html.match(/data-cta="job-details"/g)||[]).length||
    /rel="next"|w-pagination-next/.test(html))fail('dfa: Umfang der Jobliste unklar');
  return cards.map(c=>{
    const title=label(c.match(/<h2 class="f-sub-heading-regular">([^<]+)</)?.[1]);
    const city=label(c.match(/<div class="dfa-job-meta">([^<]+)</)?.[1]);
    const id=c.match(/data-cta="job-details" href="\/karriere\/([a-z0-9-]+)"/)?.[1];
    const apply=c.match(/data-cta="job-apply" href="(\/bewerbung-[a-z0-9-]+)"/)?.[1];
    const contract=label(c.match(/class="text-block-8">([^<]+)</)?.[1]);
    if(!title||!city||!contract||!apply||!id||ids.has(id))fail('dfa: Unvollständige oder doppelte Stellenkarte');
    ids.add(id);
    return {id,title,city,contract,url:dfa+'/karriere/'+id,apply_url:dfa+apply};
  });
}
export function dfaJob(html,card){
  const posts=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
  const job=posts[0],address=job?.jobLocation?.address;
  const title=label(html.match(/<h1 class="dfa-job-detail-h1">([^<]+)</)?.[1]);
  // The employer uses a non-www URL in the schema and www for canonical links.
  if(posts.length!==1||title!==card.title||job.title!==title||job.identifier?.value!==card.id||
     job.hiringOrganization?.name!=='Deutsche Friseurakademie'||job.directApply!==true||
     ![card.url,card.url.replace('://www.', '://')].includes(job.url)||
     !html.includes('href="'+card.url+'" rel="canonical"')||!html.includes('href="'+new URL(card.apply_url).pathname+'"')||
     address?.addressLocality!==card.city||address?.addressCountry!=='DE'||!Number.isFinite(Date.parse(job.datePosted))||
     !Number.isFinite(Date.parse(job.validThrough))||!html.includes('</html>'))fail('dfa: Job nicht bestätigt');
  const sections=label(job.description).match(/Deine Aufgaben(.{30,}?)Dein Profil(.{30,}?)Wir bieten/);
  if(!sections)fail('dfa: Abschnittswechsel');
  const contract=Array.isArray(job.employmentType)&&job.employmentType.includes('FULL_TIME')&&job.employmentType.includes('PART_TIME')&&card.contract==='Voll- oder Teilzeit'?card.contract:null;
  return {id:card.id,title,url:card.url,apply_url:card.apply_url,language:'de',date_posted:job.datePosted,valid_through:job.validThrough,
    employment_type:contract,locations:[{city:card.city,country:'DE'}],description:'Deine Aufgaben:\n'+sections[1]+'\nDein Profil:\n'+sections[2]};
}

export async function fetchDfa(source,client,response,robots){
  if(source.company_id!=='dfa-neu-ulm'||source.endpoint!==dfaJobs)fail('dfa: Unbekanntes Portal');
  const cards=dfaCards(response.body),jobs=[];
  for(const card of cards.filter(c=>shouldFetchMarketingDetail(c.title))){
    await robots(source,card.url);
    const job=dfaJob((await client.get(card.url,{hosts:source.allowed_hosts})).body,card);
    await robots(source,card.apply_url);
    const form=(await client.get(card.apply_url,{hosts:source.allowed_hosts})).body;
    if(!form.includes('<form id="wf-form-DFA-Bewerbung-Content-Creator"')||
       card.apply_url!==dfa+'/bewerbung-content-creator'||!form.includes('</html>'))fail('dfa: Bewerbungsformular nicht bestätigt');
    jobs.push(job);
  }
  return {status:'complete',jobs,raw_count:cards.length};
}
