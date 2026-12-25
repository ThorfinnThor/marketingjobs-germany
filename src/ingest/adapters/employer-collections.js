import {plain,decode,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

const fail=message=>{throw new PartialError(message);};
const text=v=>plain(v).replace(/\s+/g,' ').trim();
const unique=rows=>{
  if(!rows.length||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!r.id||!r.title))
    fail('Stellensammlung leer, mehrdeutig oder unvollständig');
  return rows;
};
const between=(body,start,end)=>{
  const a=start.exec(body);
  if(!a)fail('Abschnitt fehlt');
  const rest=body.slice(a.index+a[0].length),b=end.exec(rest);
  if(!b||b.index<20)fail('Abschnittsgrenze fehlt');
  return rest.slice(0,b.index).trim();
};
function sections(tasks,profile){
  if(text(tasks).length<20||text(profile).length<20)fail('Aufgaben oder Anforderungen fehlen');
  return 'Deine Aufgaben:\n'+text(tasks)+'\nDein Profil:\n'+text(profile);
}

// These URLs are embedded by the employers in the public d.vinci widget.
// The Mey filter is for headquarters. Retail stores are a separate collection.
export const collections={
  'wanzl-dvinci':['wanzl','https://wanzl-karriere.dvinci-hr.com/jobPublication/list.json?fields=small'],
  'mey-dvinci':['mey','https://mey.dvinci-hr.com/jobPublication/list.json?fields=small&orgUnitId=2&targetGroup=PROFESSIONALS&targetGroup=ABSOLVENTEN&targetGroup=SONSTIGES'],
  'flix-cards':['feed-837a79566eb24f6e','https://flix.careers/jobs'],
  'check24-marketing':['check24-native','https://jobs.check24.de/de/jobs/?categories=marketing-kommunikation'],
  'aboutyou-marketing':['about-you','https://corporate.aboutyou.de/de/career/marketing']
};

function dvinciRow(j,s){
  const job=j.jobOpening,id=String(j.id),title=text(j.position),url=j.jobPublicationURL;
  const root=new URL(s.endpoint).origin+'/de/jobs/'+id;
  const employer=s.detail_template==='mey-dvinci'?
    job?.company?.name==='Mey GmbH & Co. KG'&&job.orgUnit?.name==='Headquarter'&&job.orgUnit.id===2:
    job?.orgUnit?.name==='Wanzl GmbH & Co. KGaA';
  if(!employer||!/^\d+$/.test(id)||!title||!job.id||!url?.startsWith(root+'/')||
    !/^[a-z0-9-]+$/.test(url.slice(root.length+1))||j.applicationFormURL!==root+'/apply'||
    !Array.isArray(job.locations)||!job.locations.length)fail('d.vinci: Arbeitgeber, Identität oder Joblink abweichend');
  const locations=job.locations.filter(l=>l.country?.isoA2==='DE').map(l=>{
    const city=l.address?.city||l.name;
    if(!city||l.address?.country?.isoA2&&l.address.country.isoA2!=='DE')fail('d.vinci: Ortsangabe widersprüchlich');
    return {city,label:city,country:'DE',...(city==='Albstadt-Lautlingen'?{region:'Baden-Württemberg'}:{})};
  });
  if(j.endDate&&!Number.isFinite(Date.parse(j.endDate)))fail('d.vinci: unbekannte Frist');
  const times=job.workingTimes?.map(t=>t.name)||[];
  return {id,title,url,position_id:String(job.id),locations,description:'',date_posted:null,
    valid_through:j.endDate?new Date(j.endDate).toISOString():null,
    employment_type:times.length===1&&['Vollzeit','Teilzeit'].includes(times[0])?times[0]:null};
}
export function parseDvinciList(body,s){
  const data=JSON.parse(body);
  if(!Array.isArray(data))fail('d.vinci: unerwartete Liste');
  return unique(data.map(j=>dvinciRow(j,s)));
}
export function parseDvinciDetail(body,r,s){
  const d=JSON.parse(body),row=dvinciRow(d,s);
  // The small list may omit the working time supplied by the detail.
  if(hash(row)!==hash({...r,employment_type:r.employment_type||row.employment_type}))
    fail('d.vinci: Liste und Stellenanzeige widersprechen sich');
  return {...row,description:sections(d.tasks,d.profile)};
}

const germanCities=new Map(Object.entries({Berlin:'Berlin',Cologne:'Köln',Hamburg:'Hamburg',Munich:'München',
  Stuttgart:'Stuttgart',Leipzig:'Leipzig',Frankfurt:'Frankfurt am Main',Nuremberg:'Nürnberg',Dortmund:'Dortmund'}));
export function parseFlixList(html,s){
  const count=html.match(/<strong class="countjobs">(\d+)<\/strong>/)?.[1];
  const cards=[...html.matchAll(/<div class="([^"]* card)"><a href="([^"]+)"[^>]*><h6>([\s\S]*?)<\/h6>[\s\S]*?<div class="hidden-v hide jobSearchContent">([\s\S]*?)<\/div><\/div>/gi)];
  if(!html.includes('</html>')||cards.length!==Number(count))fail('Flix: unvollständige Kartenliste');
  return unique(cards.map(m=>{
    const id=m[2].match(/^\/job\/\?jobid=(\d+)$/)?.[1];
    const place=text(m[0].match(/<span class="location">([^<]+)<\/span>/)?.[1]);
    if(!id||!place||!text(m[4]))fail('Flix: unvollständige Karte');
    const locations=place.split(/,\s*/).filter(l=>germanCities.has(l)).map(l=>({label:l,city:germanCities.get(l),country:'DE'}));
    return {id,title:text(m[3]),url:new URL(m[2],s.endpoint).href,place,locations,description:'',date_posted:null,listing_hash:hash(text(m[4]))};
  }));
}
function checkPage(h,r){
  const canonical=h.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1];
  if(!h.includes('</html>')||canonical!==r.url||text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==r.title)
    fail('Geänderte Detailidentität');
}
export function parseFlixDetail(h,r){
  checkPage(h,r);
  const position=h.match(/id="greenhouse-internal-id" data-internal-id="(\d+)"/)?.[1];
  const city=text(h.match(/<strong>(?:City|Standort):<\/strong>\s*([^<]+)<br>/)?.[1]);
  if(!position||city!==r.place||!h.includes('href="#JobForm"'))fail('Flix: Position, Ort oder Bewerbung fehlt');
  const t=text(h),profile=/About you\s*:?|Über dich\s*:?/i;
  const description=sections(between(t,/About the role|Deine Aufgaben\s*:|Über die Rolle/i,profile),between(t,profile,/What We Offer|Was wir bieten/i));
  return {...r,position_id:position,description,language:/<strong>City:/.test(h)?'en':'de',
    remote_type:/Hybrid work model|Hybrides Arbeitsmodell/i.test(t)?'Hybrid':null,
    employment_type:/\bintern\b|praktikant/i.test(r.title)?'Praktikum':null};
}

export function parseCheckList(h,s){
  const count=h.match(/<span id="mobile-job-count">(\d+)<\/span>\s*Jobs anzeigen/)?.[1];
  const cards=[...h.matchAll(/<a href="([^"]+)" class="no-effect ch24-search-single-result">([\s\S]*?)<\/a>/g)];
  if(!h.includes('</html>')||cards.length!==Number(count)||/rel="next"/.test(h))fail('CHECK24: Stellenzahl unvollständig');
  return unique(cards.map(([,link,card])=>{
    const id=link.match(/^\/de\/jobs\/marketing-kommunikation\/(ref[a-z0-9]+)-[a-z0-9-]+\?categories=marketing-kommunikation$/)?.[1]?.toUpperCase();
    const title=text(card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1]);
    if(!id||!text(card).includes('Möbel Berlin'))fail('CHECK24: neue Unternehmens- oder Standortvorlage prüfen');
    return {id,title,url:new URL(link,s.endpoint).href,locations:[{city:'Berlin',country:'DE'}],description:'',date_posted:null,listing_hash:hash(text(card))};
  }));
}
export function parseCheckDetail(h,r){
  const t=text(h),path=new URL(r.url).pathname;
  const german=h.match(/<link rel="alternate" hreflang="de" href="([^"]+)"/)?.[1];
  const apply=h.match(/href="(https:\/\/jobs\.check24\.de\/de\/jobs\/[^"]+\/apply\/\?[^"]+)"/)?.[1];
  const url=apply&&new URL(decode(apply));
  if(!h.includes('</html>')||german?.toLowerCase()!==path||text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==r.title||
     !t.includes('CHECK24 Möbel GmbH in Berlin')||url?.pathname!==path+'/apply/'||url.searchParams.get('jobid')!==r.id)
    fail('CHECK24: Stellen- oder Bewerbungsidentität abweichend');
  const tasks=/Zu Deinen Aufgaben zählen/i;
  return {...r,description:sections(between(t,tasks,/Was wir Dir bieten/i),between(t,/Was Du mitbringst/i,tasks)),
    employment_type:/^Praktikum/i.test(r.title)?'Praktikum':null};
}

export function parseAboutList(h,s){
  const count=text(h).match(/(\d+) Stellen gefunden/)?.[1];
  const cards=[...h.matchAll(/<a href="(\/de\/career\/jobs\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  if(!h.includes('</html>')||cards.length!==Number(count)||/rel="next"/.test(h))fail('ABOUT YOU: unvollständige Teamliste');
  return unique(cards.map(([,link,card])=>{
    const title=text(card.match(/<span class="text-intro block shrink-1">([^<]+)<\/span>/)?.[1]);
    const city=text(card.match(/<span class="text-copy block shrink-0 lg:ml-auto">([^<]+)<\/span>/)?.[1]);
    if(!city||!/^\/de\/career\/jobs\/[a-z0-9-]+$/.test(link))fail('ABOUT YOU: Kartendaten unvollständig');
    return {id:link.split('/').at(-1),title,url:new URL(link,s.endpoint).href,city,description:'',date_posted:null};
  }));
}
export function parseAboutDetail(h,r){
  checkPage(h,r);
  const ads=[...h.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .flatMap(m=>JSON.parse(m[1])['@graph']||[]).filter(j=>j['@type']==='JobPosting');
  const j=ads[0],a=j?.jobLocation?.address;
  const position=h.match(/href="https:\/\/jobs\.smartrecruiters\.com\/oneclick-ui\/company\/ABOUTYOUGmbH\/publication\/([0-9a-f-]{36})\?/i)?.[1];
  if(!position||ads.length!==1||j['@id']!==r.url+'#/schema/job-posting/1'||text(j.title)!==r.title||
     j.hiringOrganization?.name!=='ABOUT YOU'||a?.addressCountry!=='DE'||a.addressLocality!==r.city+', Germany'||text(j.description).length<30)
    fail('ABOUT YOU: unvollständige Stellenidentität');
  // datePosted changes on rendering. Only carry a real deadline.
  return {...r,position_id:position,locations:[{city:r.city,country:'DE'}],valid_through:j.validThrough||null,
    description:'Deine Aufgaben:\n'+text(j.description),
    employment_type:['Vollzeit','Teilzeit','Praktikum'].includes(j.employmentType)?j.employmentType:null};
}

const parsers={
  'mey-dvinci':[parseDvinciList,parseDvinciDetail],
  'wanzl-dvinci':[parseDvinciList,parseDvinciDetail],
  'flix-cards':[parseFlixList,parseFlixDetail],
  'check24-marketing':[parseCheckList,parseCheckDetail],
  'aboutyou-marketing':[parseAboutList,parseAboutDetail]
};
export async function fetchCollection(s,client,first,robots,previous={},now){
  const type=s.detail_template,[company,endpoint]=collections[type]||[];
  if(!company||s.company_id!==company||s.endpoint!==endpoint||first.status===304)fail('Ungeprüfte oder unvollständige Stellensammlung');
  const [list,detail]=parsers[type],jobs=list(first.body,s),observed_ids=jobs.map(r=>r.id),reused_ids=[],detail_cache={};
  for(const [i,r] of jobs.entries()){
    if(r.locations&&!r.locations.length||!shouldFetchMarketingDetail(r.title)&&!/content creator/i.test(r.title))continue;
    if(type==='aboutyou-marketing'&&/product strategy manager/i.test(r.title))continue;
    if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
    await robots(s,r.url);
    let response;
    try{response=await client.get(r.url,{hosts:s.allowed_hosts});}catch(e){
      if(e.message==='HTTP 410'||e.message==='HTTP 404'&&type==='aboutyou-marketing'&&r.id==='intern-retail-media-all-genders-hamburg-germany'){
        r.closed=true;continue;
      }
      throw e;
    }
    jobs[i]=detail(response.body,r,s);
    detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
  }
  return {status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
