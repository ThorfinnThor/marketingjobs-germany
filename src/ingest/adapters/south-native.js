import {decode,plain,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

// Explicit, reviewed first-party templates. This is not an arbitrary-site crawler.
export function parseDeitron(html,source){
  const scripts=[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  const list=scripts.find(j=>j['@type']==='ItemList');
  if(!list||!Array.isArray(list.itemListElement)||list.numberOfItems!==list.itemListElement.length)throw new PartialError('Deitron: vollständige Stellenliste fehlt');
  return list.itemListElement.map(({item:j})=>{
    if(j?.['@type']!=='JobPosting'||!j.title||!j.description||!j.sameAs)throw new PartialError('Deitron: unvollständige Stelle');
    const u=new URL(j.sameAs),a=j.jobLocation?.address;
    if(u.origin!==new URL(source.endpoint).origin||!u.pathname.startsWith('/karriere/')||!a?.addressLocality)throw new PartialError('Deitron: Stellenidentität/Ort fehlt');
    return {id:u.pathname.split('/').filter(Boolean).at(-1),title:j.title,url:u.href,description:j.description,date_posted:j.datePosted,valid_through:j.validThrough||null,
      locations:[{label:a.addressLocality,city:a.addressLocality,country:a.addressCountry,region:a.addressRegion}],
      // The page also describes office attendance/home-office after probation.
      // TELECOMMUTE alone does not establish fully remote work.
      remote_type:null,employment_type:Array.isArray(j.employmentType)?j.employmentType.map(t=>({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[t]).filter(Boolean).join(' / ')||null:null};
  });
}

export function parseEmbeddedRecruitee(html,source){
  const value=html.match(/data-component="PublicApp"[^>]*data-props="([^"]+)"/)?.[1];
  if(!value)throw new PartialError('Recruitee: eingebettetes vollständiges Board fehlt');
  const app=JSON.parse(decode(value)).appConfig;
  if(app?.site?.host!==new URL(source.board_url).hostname||!Array.isArray(app.offers)||!Array.isArray(app.locations))throw new PartialError('Recruitee: Boardidentität abweichend');
  return app.offers.map(j=>{
    const t=j.translations?.[j.primaryLangCode];
    if(!j.id||!j.slug||!t?.title||!t.descriptionHtml||j.status!=='published')throw new PartialError('Recruitee: ungültiges öffentliches Angebot');
    const locations=j.locationIds.map(id=>{
      const l=app.locations.find(l=>l.id===id),v=l?.translations?.[j.primaryLangCode];
      if(!v)throw new PartialError('Recruitee: Standortreferenz fehlt');
      return {label:v.name||v.city,city:v.city,country:l.countryCode,region:v.state};
    });
    return {id:String(j.id),title:t.title,description:`${t.descriptionHtml}\nYour qualifications: ${t.requirementsHtml||''}`,url:new URL(`/o/${j.slug}`,source.board_url).href,
      locations,remote_type:j.hybrid?'Hybrid':j.remote?'Remote':j.onSite?'Vor Ort':null,date_posted:null,
      // This board advertises identical duties/requirements under several titles.
      // Use exact substantive content + location, never title similarity alone.
      position_id:hash({description:plain(t.descriptionHtml),locations}),
      employment_type:({fulltime_permanent:'Vollzeit',parttime_permanent:'Teilzeit',internship:'Praktikum'})[j.employmentType]||null};
  });
}

export function nuxtData(html,key){
  const text=html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if(!text)throw new PartialError('OMR: strukturierte Seitendaten fehlen');
  const table=JSON.parse(text),cache=new Map();
  function read(i){
    if(i<0)return null;
    if(!Number.isInteger(i)||i>=table.length)throw new PartialError('OMR: ungültige Datenreferenz');
    if(cache.has(i))return cache.get(i);
    const v=table[i];
    if(Array.isArray(v)){
      if(['Reactive','ShallowReactive','Ref','ShallowRef'].includes(v[0]))return read(v[1]);
      if(v[0]==='null'){const out={};cache.set(i,out);for(let k=1;k<v.length;k+=2)out[v[k]]=read(v[k+1]);return out;}
      const out=[];cache.set(i,out);for(const n of v)out.push(read(n));return out;
    }
    if(v&&typeof v==='object'){const out={};cache.set(i,out);for(const [k,n]of Object.entries(v))out[k]=read(n);return out;}
    return v;
  }
  const node=table.find(v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.hasOwn(v,key));
  if(!node)throw new PartialError(`OMR: ${key} fehlt`);
  return read(node[key]);
}

export function parseOmrList(html){
  const data=nuxtData(html,'jobs-list');
  if(!Number.isInteger(data.jobCount)||data.perPage!==20||!Array.isArray(data.jobs))throw new PartialError('OMR: unbekannte Pagination');
  const jobs=data.jobs.map(j=>{
    if(!j.id||!j.title||!j.companyName||!Array.isArray(j.locations))throw new PartialError('OMR: unvollständige Listenposition');
    return {id:j.id,title:j.title,company_name:j.companyName,url:`https://omr.com/de/jobs-hr/jobs/${j.id}`,description:'',
      locations:j.locations.map(l=>({label:l.name})),date_posted:j.publishedAt||null,
      remote_type:j.locationOptions?.includes('hybrid')?'Hybrid':j.locationOptions?.includes('on_site')?'Vor Ort':null};
  });
  return {jobs,total:data.jobCount};
}

export function parseBurdaList(html,source){
  if(html.includes('class="job-search-count"')){
    const total=Number(html.match(/class="job-search-count"><strong>(\d+)<\/strong>\s*Suchergebnisse/)?.[1]);
    const page=Number(html.match(/aria-current="page">(\d+)<\/span>/)?.[1]);
    const pages=Math.ceil(total/10);
    if(!total||!page||page>pages||page<pages&&!html.includes('href="/de/karriere/jobs-bewerbung/jobsuche/page-'+(page+1)+'"'))throw new PartialError('Burda: Seitenfolge fehlt');
    const jobs=[...html.matchAll(/<a class="job-result" href="([^"]+)">([\s\S]*?)<\/a>/g)].map(([,href,card])=>{
      const url=new URL(href,source.board_url),id=url.pathname.match(/^\/de\/karriere\/jobs-bewerbung\/jobsuche\/detail\/[a-z0-9-]+-(\d+)$/)?.[1];
      const title=plain(card.match(/class="job-result-title"[^>]*>([\s\S]*?)<\/span>/)?.[1]||'');
      const label=plain(card.match(/class="job-result-location">([\s\S]*?)<\/span>/)?.[1]||'');
      if(!id||!title||!label||url.origin!==new URL(source.board_url).origin)throw new PartialError('Burda: Stellenkarte unvollständig');
      return {id,title,url:url.href,description:'',locations:[{label}],date_posted:null};
    });
    if(jobs.length!==Math.min(10,total-(page-1)*10))throw new PartialError('Burda: Seitenlänge abweichend');
    return {jobs,page,pages,total,modern:true};
  }
  const count=html.match(/<strong>(\d+)<\/strong>\s*Suchergebnisse/),page=html.match(/Seite\s*<strong>(\d+)\/(\d+)<\/strong>/);
  if(!count||!page)throw new PartialError('Burda: vollständige Listenzählung fehlt');
  const starts=[...html.matchAll(/<div class="section-job-list__job">/g)];
  const jobs=starts.map((m,i)=>{
    const block=html.slice(m.index,starts[i+1]?.index??html.indexOf('</main>',m.index));
    const a=block.match(/class="section-job-list__job__title"\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/),loc=block.match(/class="section-job-list__job__location">([\s\S]*?)<\/div>/);
    if(!a||!loc)throw new PartialError('Burda: unvollständige Listenposition');
    const url=new URL(a[1],source.board_url),id=url.pathname.match(/^\/de\/karriere\/suche\/(\d+)\/$/)?.[1];
    if(!id||url.origin!==new URL(source.board_url).origin)throw new PartialError('Burda: unbekannte Stellenreferenz');
    return {id,title:plain(a[2]),url:url.href,description:'',locations:[{label:plain(loc[1])}],date_posted:null};
  });
  return {jobs,total:Number(count[1]),page:Number(page[1]),pages:Number(page[2])};
}

export function parsePilotList(html,source){
  const list=html.match(/<ul class="b-teamtailor-teaser__item-list" id="tt-item-list">([\s\S]*?)<\/ul>/)?.[1];
  if(!list||!html.includes('id="tt-pagination"'))throw new PartialError('pilot: vollständiges lokales Stellenwidget fehlt');
  return [...list.matchAll(/<li class="b-teamtailor-teaser__job-entry"[\s\S]*?<\/li>/g)].map(([block])=>{
    const href=block.match(/<a href="([^"]+)"/)?.[1],title=block.match(/class="tt-title">([\s\S]*?)<i /)?.[1],loc=block.match(/class="tt-city job-locations">([\s\S]*?)<\/span>/)?.[1];
    if(!href||!title||!loc)throw new PartialError('pilot: unvollständige Stelle');
    const url=new URL(href);
    if(url.origin!==new URL(source.endpoint).origin||!/^\/job\/[a-z0-9-]+\/$/.test(url.pathname))throw new PartialError('pilot: fremde Stellenreferenz');
    return {id:url.pathname.split('/')[2],title:plain(title),url:url.href,description:'',locations:[{label:plain(loc)}],date_posted:null};
  });
}

export async function fetchNative(source,client,first,checkRobots,previous,now){
  if(source.detail_template==='matchandmake-recruitee')return {status:'complete',jobs:parseEmbeddedRecruitee(first.body,source)};
  const omr=source.detail_template==='omr-nuxt',deitron=source.detail_template==='deitron-itemlist',pilot=source.detail_template==='pilot-widget';
  if(!omr&&!deitron&&!pilot&&source.detail_template!=='burda-html')throw new PartialError('Nicht freigegebenes natives Template');
  let parsed=deitron||pilot?{jobs:deitron?parseDeitron(first.body,source):parsePilotList(first.body,source),pages:1}:omr?parseOmrList(first.body):parseBurdaList(first.body,source);
  if(deitron||pilot)parsed.total=parsed.jobs.length;
  const total=parsed.total,jobs=[...parsed.jobs],pages=omr?Math.ceil(total/20):parsed.pages;
  const modernBurda=parsed.modern;
  if(modernBurda&&parsed.page!==1)throw new PartialError('Burda: erste Seite fehlt');
  if(pages>15)throw new PartialError('Native Quelle: Seitenbudget überschritten');
  for(let page=2;page<=pages;page++){
    const url=omr?`${source.endpoint}/p/${page}`:modernBurda?`${source.endpoint}/page-${page}`:`${source.endpoint}?page=${page}`;
    await checkRobots(source,url);const r=await client.get(url,{hosts:source.allowed_hosts});
    parsed=omr?parseOmrList(r.body):parseBurdaList(r.body,source);
    if(parsed.total!==total||parsed.modern!==modernBurda||!omr&&(parsed.page!==page||parsed.pages!==pages))throw new PartialError('Native Quelle: Pagination während Abruf verändert');
    jobs.push(...parsed.jobs);
  }
  if(jobs.length!==total||new Set(jobs.map(j=>j.id)).size!==total)throw new PartialError('Native Quelle: Liste unvollständig oder doppelt');
  const reused_ids=[],detail_cache={},observed_ids=jobs.map(j=>String(j.id));
  for(let i=0;i<jobs.length;i++){
    const raw=jobs[i];if(!shouldFetchMarketingDetail(raw.title))continue;
    const fingerprint=hash(raw);
    if(reusableDetail(previous,raw,source.id,now)){reused_ids.push(String(raw.id));detail_cache[raw.id]=previous.detail_cache[raw.id];continue;}
    await checkRobots(source,raw.url);
    let r;try{r=await client.get(raw.url,{hosts:source.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){raw.closed=true;continue;}throw e;}
    if(omr){
      const j=nuxtData(r.body,'job');
      if(j.id!==raw.id||plain(j.title)!==plain(raw.title)||j.companyName!==raw.company_name)throw new PartialError('OMR: Detailidentität abweichend');
      const descriptions=Object.entries(j).filter(([k,v])=>/description/i.test(k)&&typeof v==='string').map(([,v])=>v);
      if(!descriptions.length)throw new PartialError('OMR: Aufgabenbeschreibung fehlt');
      if(typeof j.expired!=='boolean'||typeof j.draft!=='boolean'||!j.expiryAt)throw new PartialError('OMR: Status/Ablaufdatum fehlt');
      jobs[i]={...raw,description:descriptions.join('\n'),valid_through:j.expiryAt,closed:j.expired||j.draft,
        locations:raw.locations.map(l=>({...l,...(j.country==='Deutschland'?{country:'DE'}:{})})),
        remote_type:j.locationOptions?.includes('hybrid')?'Hybrid':j.locationOptions?.includes('remote')?'Remote':raw.remote_type};
    }else if(deitron||pilot){
      const h1=plain(r.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
      if(h1!==plain(raw.title))throw new PartialError('Native Detailidentität abweichend');
      if(deitron){
        const start=r.body.indexOf('<div class="jobs-title">'),end=r.body.indexOf('So läuft das Bewerbungsverfahren',start);
        const main=start>=0&&end>start?r.body.slice(start,end):null;
        if(!main||!main.includes('jobs-content'))throw new PartialError('Deitron: Aufgabenbereich fehlt');
        jobs[i]={...raw,description:main};
      }else{
        const text=plain(r.body),tasks=text.match(/Das erwartet dich bei uns:([\s\S]*?)Das solltest du mitbringen:/)?.[1],profile=text.match(/Das solltest du mitbringen:([\s\S]*?)Und das gibt/)?.[1];
        const schema=[...r.body.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).find(j=>j['@type']==='JobPosting');
        if(!tasks||!profile||plain(schema?.title)!==plain(raw.title))throw new PartialError('pilot: Aufgaben/Anforderungen fehlen');
        jobs[i]={...raw,description:`Deine Aufgaben: ${tasks}\nDein Profil: ${profile}`,valid_through:schema.validThrough||null,date_posted:schema.datePosted||null};
      }
    }else if(modernBurda){
      const h1=plain(r.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
      const postings=[...r.body.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
        .flatMap(m=>JSON.parse(m[1])['@graph']||[]).map(d=>d.mainEntity).filter(j=>j?.['@type']==='JobPosting');
      const j=postings[0];
      if(postings.length!==1||h1!==raw.title||plain(j.title)!==raw.title||String(j.identifier?.value)!==raw.id||
        !r.body.includes('career_job_req_id='+raw.id+'&amp;career_ns=job_application'))throw new PartialError('Burda: Identität oder Bewerbung unklar');
      const text=plain(j.description);
      const parts=text.match(/Was Du bei uns bewegst([\s\S]+?)Was Du mitbringst([\s\S]+?)Was wir Dir bieten/i);
      if(!parts?.[1].trim()||!parts[2].trim())throw new PartialError('Burda: Abschnitte fehlen');
      jobs[i]={...raw,description:'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2],date_posted:j.datePosted||null,valid_through:j.validThrough||null};
    }else{
      const h1=plain(r.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
      if(h1!==plain(raw.title)||!r.body.includes('section-job-detail'))throw new PartialError('Burda: Detailidentität/Template abweichend');
      const body=r.body.match(/class="section-job-detail__content[\s\S]*?(?=class="section-job-detail__info)/)?.[0];
      if(!body)throw new PartialError('Burda: Aufgabenbeschreibung fehlt');
      jobs[i]={...raw,description:body};
    }
    detail_cache[raw.id]={fingerprint,verified_at:now};
  }
  return {status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(String(j.id))),raw_count:jobs.length,observed_ids,reused_ids,detail_cache,etag:null,last_modified:null};
}
