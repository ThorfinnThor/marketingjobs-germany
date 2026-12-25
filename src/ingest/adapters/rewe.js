import {decode,plain} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

const origin='https://jobs.rewe-group.com';
const category='Marketing,Unternehmenskommunikation';
export const reweEndpoint=origin+'/jobs/suchen?facilities%5B%5D='+encodeURIComponent(category);
const fail=message=>{throw new PartialError('REWE Group: '+message);};
const brands={rewe:'REWE Markt GmbH',penny:'PENNY Markt GmbH',zooroyal:'ZooRoyal Petcare GmbH',dertour_group:'DERTOUR Deutschland GmbH'};
const clean=s=>plain(s).replace(/\s+/g,' ').trim();

// One group search. Require the selected facet, exact result window and
// original navigation link before requesting another page.
export function rewePage(html,page){
  const window=html.match(/<span class="job-search__pagination-indicator">(\d+)-(\d+) von (\d+)<\/span>/);
  const blocks=html.split('<div class="job-search__item" data-job-id="').slice(1);
  const nav=decode(html.match(/<a href="([^"]+)"[^>]*aria-label="Nächste Seite"[^>]*>/)?.[1]||'');
  const total=Number(window?.[3]),end=Math.min(page*20,total);
  const next='/jobs/suchen?facilities%5B0%5D='+category+'&range=25&index='+(page+1);
  if(!html.includes('value="'+category+'" checked="checked"')||!window||total<1||total>60||
      Number(window[1])!==(page-1)*20+1||Number(window[2])!==end||blocks.length!==end-Number(window[1])+1||
      nav!==(end<total?next:'#'))fail('Filter, Seitenzahl oder Ergebnisumfang verändert');
  const cards=blocks.map(b=>{
    const id=b.split('"')[0],title=clean(b.match(/class="job-search__item-label">([\s\S]*?)<\/p>/)?.[1]);
    const href=decode(b.match(/<a href="([^"]+)"/)?.[1]||'');
    const url=new URL(href,origin),[,section,brand,key]=url.pathname.split('/');
    if(!title||!/^(\d+-de_DE|dertour-\d+)$/.test(id)||key!==id||section!=='jobs'||!/^\/jobs\/[\w-]+\/[\w-]+\/[^/]+\.html$/.test(url.pathname)||
        url.origin!==origin||!href.startsWith('/jobs/')||url.hash)fail('Stellenkarte unvollständig');
    return {id,title,brand,url:url.href};
  });
  return {total,cards,next:end<total?origin+nav:null};
}

export function reweJob(html,card,source){
  const posts=[...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
  const job=posts[0],place=job?.jobLocation?.address,employer=job?.hiringOrganization?.name;
  const canonical=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const title=clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
  const travel=card.brand==='dertour_group';
  const apply=[...html.matchAll(/href="(https:\/\/(?:karriere\.rewe-group\.com|career\.dertour-jobs\.com)\/[^"]+)"/g)]
    .map(m=>new URL(decode(m[1]))).some(u=>travel
      ?u.href==='https://career.dertour-jobs.com/de/jobs/'+card.id.replace(/^dertour-/,'')+'/intro'
      :u.hostname==='karriere.rewe-group.com'&&u.pathname==='/'+card.brand+'/content/apply/'&&u.searchParams.get('extJobId')===card.id);
  if(posts.length!==1||!apply||canonical!==origin+new URL(card.url).pathname||job.identifier?.value!==card.id||
     job.identifier?.name!==card.brand||title!==card.title||clean(job.title)!==title||
     !Object.hasOwn(brands,card.brand)||brands[card.brand]!==employer||!source.retail_companies?.[employer]||
     place?.addressCountry!=='DE'||!place.addressLocality||!Number.isFinite(Date.parse(job.datePosted))||
     (job.validThrough&&!Number.isFinite(Date.parse(job.validThrough))))fail('Identität, Bewerbung, Ort oder Datum ungeprüft');
  const text=clean(job.description);
  const parts=text.match(/Was (?:du|Sie) bei uns beweg(?:st|en|en kannst):(.{30,}?)Was uns überzeugt:(.{30,}?)Was wir (?:dir )?bieten:/i)
    ||(card.brand==='penny'&&text.match(/Du kannst viel bei uns bewegen\.(.{30,}?)Du kannst Teil unseres Teams werden\.(.{30,}?)Du kannst dich auf jede Menge freuen\./i))
    ||(travel&&text.match(/Deine Aufgaben(.{30,}?)Dein Profil(.{30,}?)Wir bieten/i));
  const city=place.addressLocality.replace(/^Frankfurt \(60439\)$/,'Frankfurt am Main');
  return {id:card.id,title,url:canonical,verified_retail_employer:employer,language:'de',
    description:parts?'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2]:'',
    locations:[{city,country:'DE'}],date_posted:job.datePosted,valid_through:job.validThrough||null,
    employment_type:/Werkstudent/i.test(title)?'Werkstudent':/Praktikum/i.test(title)?'Praktikum':
      job.employmentType?.includes('FULL_TIME')?'Vollzeit':job.employmentType?.includes('PART_TIME')?'Teilzeit':null};
}

export async function fetchRewe(source,client,response,robots){
  if(source.company_id!=='rewe-group'||source.endpoint!==reweEndpoint)fail('Nicht geprüftes Portal');
  const get=async url=>{
    await robots(source,url);
    return client.get(url,{hosts:source.allowed_hosts});
  };
  const cards=[],jobs=[];
  let total;
  for(let page=1;;page++){
    const result=rewePage(response.body,page);
    total??=result.total;
    if(total!==result.total)fail('Ergebniszahl hat sich während des Abrufs geändert');
    cards.push(...result.cards);
    if(!result.next)break;
    response=await get(result.next);
  }
  if(new Set(cards.map(c=>c.id)).size!==total)fail('Doppelte oder fehlende Referenz');
  for(const card of cards){
    if(!shouldFetchMarketingDetail(card.title))continue;
    if(!Object.hasOwn(brands,card.brand)){
      jobs.push({...card,description:'',needs_detail_review:true});
      continue;
    }
    jobs.push(reweJob((await get(card.url)).body,card,source));
  }
  return {status:'complete',jobs,raw_count:total};
}
