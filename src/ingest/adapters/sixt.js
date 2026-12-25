import {plain} from '../../lib/safe.js';
import {PartialError} from '../http.js';

const origin='https://www.sixt.jobs';
export const sixtSearch=origin+'/de/jobs?country=DE&role=3310111';
const fail=message=>{throw new PartialError('SIXT: '+message);};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Native search for Germany / Marketing & Communications. Decode the
// serialized state as data only, and check it against the rendered cards.
export function sixtList(html){
  const encoded=html.match(/window\.__JOB_SEARCH_INITIAL_STATE__ = JSON\.parse\('(.+?)'\);/)?.[1];
  if(!encoded)fail('Suchzustand fehlt');
  const data=JSON.parse(JSON.parse('"'+encoded+'"'));
  const {items,filters}=data;
  const count=html.match(/<span class="js-jobs-counter-animated">(\d+)<\/span>/)?.[1];
  if(filters?.country!=='DE'||filters.role!=='3310111'||filters.q||filters.city||filters.department||filters.level||
     data.page!==1||data.has_more!==false||!Array.isArray(items)||items.length!==data.total||
     items.length!==Number(count)||items.length>20)fail('Suchfilter oder Ergebnisumfang abweichend');
  const ids=new Set();
  return items.map(x=>{
    if(!uuid.test(x.slug)||ids.has(x.slug)||x.trashed!==false||x.country_slug!=='DE'||
       x.role!=='Marketing & Communications'||!x.title||!x.city||x.url!=='/de/jobs/'+x.slug||
       !html.includes('href="'+x.url+'" class="stretched-link '))fail('Stellenkarte unbestätigt');
    ids.add(x.slug);
    return {slug:x.slug,title:plain(x.title),city:x.city,url:origin+x.url};
  });
}
export function sixtDetail(html,card){
  const records=[...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
  const j=records[0],id=j?.identifier?.value,place=j?.jobLocation?.address;
  if(records.length!==1||!/^REF\d+[A-Z]$/.test(id)||plain(j.title)!==card.title||j.hiringOrganization?.name!=='SIXT Germany'||
     j.directApply!==true||!['Germany','DE','Deutschland'].includes(place?.addressCountry)||place.addressLocality!==card.city||
     ![card.url,origin+'/en/jobs/'+card.slug].includes(j.url)||!html.includes('rel="canonical" href="'+card.url+'"')||
     !html.includes('href="/de/jobs/'+card.slug+'/apply"')||!Number.isFinite(Date.parse(j.datePosted))||
     (j.validThrough&&!Number.isFinite(Date.parse(j.validThrough))))fail('Referenz, Arbeitsort oder Bewerbungsweg ungeprüft');
  const parts=plain(j.description).match(/YOURS TO OWN\s*(.{40,}?)YOUR SKILLS MATTER\s*(.{30,}?)WHAT WE OFFER/is);
  if(!parts)fail('Geänderte Aufgaben-/Profilabschnitte');
  return {id,title:card.title,url:card.url,apply_url:card.url+'/apply',
    description:'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2],
    locations:[{city:card.city,country:'DE'}],language:'en',
    date_posted:j.datePosted,valid_through:j.validThrough||null,
    employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit',INTERN:'Praktikum'})[j.employmentType]||null};
}
export async function fetchSixt(source,client,first,robots){
  if(source.company_id!=='sixt'||source.endpoint!==sixtSearch)fail('Nicht geprüftes Portal');
  const cards=sixtList(first.body),unique=new Map();
  for(const card of cards){
    await robots(source,card.url);
    const job=sixtDetail((await client.get(card.url,{hosts:source.allowed_hosts})).body,card);
    // One requisition may have multiple public titles and UUIDs. Use the
    // latest posting for the same workplace, keeping the requisition ID stable.
    const prev=unique.get(job.id);
    if(prev&&prev.locations[0].city!==card.city)fail('Widersprüchliche Standorte derselben Referenz');
    if(!prev||Date.parse(job.date_posted)>Date.parse(prev.date_posted))unique.set(job.id,job);
  }
  return {status:'complete',jobs:[...unique.values()],raw_count:cards.length};
}
