import {plain} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

const fail=m=>{throw new PartialError('Donau: '+m);};
const millId='0cf4a7dd37b8672f55b18ad35d2e9e56007e7ebf';
export const millPosting='https://bewerbermanagement.net/jobposting/'+millId;
export const millJob='https://schapfenmuehle.de/karriere/stellenangebote/offene-stellen-1/einkaeufer-fuer-getreide-m-w-d-1-1';
export const ventisBoard='https://jobs.e-ventis.de/';
function posting(html){
  const items=[...html.matchAll(/<script\b[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
  if(items.length!==1||!items[0].title||!items[0].description)fail('JobPosting nicht eindeutig');
  return items[0];
}

// Only this one role was independently confirmed in the employer's careers
// list and on its own detail page. The old slug is unrelated to the job title.
// The matching, dated BITE posting serves as the daily validity check.
export function millDetail(html){
  const j=posting(html),address=j.jobLocation?.address;
  const parts=plain(j.description).match(/Ihr Aufgabengebiet:\s*(.{60,}?)Ihr Profil:\s*(.{40,}?)Wir bieten:/s);
  if(!html.includes('href="'+millPosting+'" rel="canonical"')||j.identifier?.value!==millId||
    j.hiringOrganization?.name!=='SchapfenMühle GmbH & Co. KG'||j.title!=='Produkt-/Marketingmanager (m/w/d)'||
    address?.postalCode!=='89081'||address.addressLocality!=='Ulm'||address.addressCountry?.toUpperCase()!=='DE'||
    address.streetAddress!=='Franzenhauserweg 21'||!parts||!parts[1].includes('Verpackungsmanagement')||
    !parts[1].includes('Produktrelaunches')||!parts[1].includes('Social-Media-Kanals')||
    !html.includes('href="https://jobs.b-ite.com/de/jobposting/'+millId+'0/apply"')||
    !Number.isFinite(Date.parse(j.validThrough))||!Number.isFinite(Date.parse(j.datePosted)))fail('SchapfenMühle: Stelle nicht bestätigt');
  return {id:millId,title:j.title,url:millJob,apply_url:millPosting,
    description:'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2],
    date_posted:j.datePosted,valid_through:j.validThrough,locations:[{city:'Ulm',country:'DE'}],
    employment_type:j.employmentType?.length===1&&j.employmentType[0]==='FULL_TIME'?'Vollzeit':null};
}
export async function fetchMill(source,client){
  if(source.company_id!=='schapfenmuehle'||source.endpoint!==millPosting||source.board_url!==millJob)fail('Ungeprüfte Einzelstelle');
  let response;
  try{response=await client.get(millPosting,{hosts:source.allowed_hosts});}
  catch(e){
    // 410 for this exact individual vacancy is a confirmed withdrawal, not
    // an empty company board. Keep the validated snapshot on all other errors.
    if(e.message!=='HTTP 410')throw e;
    return {status:'complete',jobs:[],raw_count:1,observed_ids:[],closed_ids:[millId]};
  }
  return {status:'complete',jobs:[millDetail(response.body)],raw_count:1};
}

export function ventisList(html){
  if(!html.includes('rel="canonical" href="'+ventisBoard+'"')||!html.includes('</footer>')||!html.includes('Stellenangebote')||
    /rel="next"|data-viewlet-pagination/.test(html))fail('e-ventis: unvollständiges Portal');
  const ids=new Set(),markers=[...html.matchAll(/data-viewlet-job-job-id="(\d+)"/g)];
  if(!markers.length||markers.length!==(html.match(/data-viewlet-job-job-id=/g)||[]).length)fail('e-ventis: Karten fehlen');
  return markers.map((m,i)=>{
    const card=html.slice(m.index,markers[i+1]?.index??html.indexOf('</footer>'));
    const a=card.match(/<a href="(\/de\/job__[a-z0-9-]+__(\d+)\.html)" title="([^"]+)"/);
    if(!a||ids.has(m[1])||a[2]!==m[1]||!card.includes('href="'+a[1]+'" class="ev-box-btn-default ev-btn-details"'))fail('e-ventis: Kartenzuordnung');
    ids.add(m[1]);
    return {id:m[1],title:plain(a[3]),url:new URL(a[1],ventisBoard).href};
  });
}
function localDeadline(raw){
  if(!/^\d{4}-\d\d-\d\dT23:59$/.test(raw))fail('e-ventis: Frist unklar');
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'});
  const dates=['+01:00','+02:00'].map(offset=>new Date(raw+offset));
  const result=dates.find(d=>Number.isFinite(+d)&&fmt.format(d)===raw.replace('T',' '));
  if(!result)fail('e-ventis: Frist ungültig');
  return result.toISOString();
}
export function ventisDetail(html,card){
  const j=posting(html),a=j.jobLocation?.address;
  const section=name=>plain(html.match(new RegExp('<div class="jbm-job-content-'+name+'-body">([\\s\\S]*?)</div>'))?.[1]);
  const tasks=section('tasks'),profile=section('profile');
  if(!html.includes('rel="canonical" href="'+card.url+'"')||!html.includes('>Jetzt bewerben</span>')||
     j.hiringOrganization?.name!=='e-ventis GmbH'||j.hiringOrganization.sameAs!=='https://www.e-ventis.de'||
     j.title!==card.title+' (m/w/d)'||a?.postalCode!=='94481'||a.addressCountry!=='DE'||a.addressLocality!=='Grafenau'||
     tasks.length<40||profile.length<30||!Number.isFinite(Date.parse(j.datePosted)))fail('e-ventis: Detail geändert');
  return {...card,title:j.title,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,
    locations:[{city:'Grafenau',region:'Bayern',country:'DE'}],date_posted:j.datePosted,valid_through:localDeadline(j.validThrough),
    employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[j.employmentType]||null};
}
export async function fetchVentis(source,client,first,robots){
  if(source.company_id!=='e-ventis'||source.endpoint!==ventisBoard)fail('e-ventis: unbekannter Host');
  const cards=ventisList(first.body),jobs=[];
  for(const card of cards.filter(c=>shouldFetchMarketingDetail(c.title))){
    await robots(source,card.url);
    jobs.push(ventisDetail((await client.get(card.url,{hosts:source.allowed_hosts})).body,card));
  }
  return {status:'complete',jobs,observed_ids:cards.map(c=>c.id),raw_count:cards.length};
}
