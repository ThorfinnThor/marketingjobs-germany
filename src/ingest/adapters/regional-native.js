import {decode,plain,hash,slugify} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {reusableDetail} from '../detail-cache.js';
import {PartialError} from '../http.js';

// Bounded first-party layouts, not a general-purpose website crawler.
function elements(html,tag,test){
  const result=[],tokens=new RegExp(`<\\/?${tag}\\b[^>]*>`,'gi');let match;
  while((match=tokens.exec(html))){
    if(match[0].startsWith('</')||!test(match[0]))continue;
    const start=match.index;let depth=1,next;
    while(depth&&(next=tokens.exec(html)))depth+=next[0].startsWith('</')?-1:1;
    if(depth)throw new PartialError('Regionale Quelle: abgeschnittener HTML-Bereich');
    result.push(html.slice(start,tokens.lastIndex));
  }
  return result;
}
const schema=html=>[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>{const j=JSON.parse(m[1]);return j['@graph']||[j];});
function row(title,href,source,extra={}){
  const url=new URL(decode(href),source.board_url);
  if(url.origin!==new URL(source.board_url).origin)throw new PartialError('Regionale Quelle: fremde Stellenreferenz');
  return {id:url.pathname.split('/').filter(Boolean).at(-1),title:plain(title),url:url.href,description:'',date_posted:null,...extra};
}
function structured(j,raw){
  if(j?.['@type']!=='JobPosting'||plain(j.title)!==plain(raw.title)||!j.description||!j.jobLocation)throw new PartialError('Regionale Quelle: Stellenidentität/Beschreibung fehlt');
  const locations=[j.jobLocation].flat().map(l=>{
    const a=l.address;if(!a?.addressLocality||!a.addressCountry)throw new PartialError('Regionale Quelle: Arbeitsort fehlt');
    return {label:a.addressLocality,city:a.addressLocality,country:typeof a.addressCountry==='string'?a.addressCountry:a.addressCountry.name,region:a.addressRegion};
  });
  return {...raw,description:j.description,locations,date_posted:j.datePosted||null,valid_through:j.validThrough||null,
    employment_type:[j.employmentType].flat().map(t=>({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit',INTERN:'Praktikum'})[t]).filter(Boolean).join(' / ')||null};
}
function bounded(text,start,end){
  const a=start.exec(text);if(!a)throw new PartialError('Regionale Quelle: Aufgaben fehlen');
  const rest=text.slice(a.index),b=end.exec(rest);
  if(!b||b.index<80)throw new PartialError('Regionale Quelle: Aufgaben-/Profilgrenze fehlt');
  return rest.slice(0,b.index);
}
export function parseRegionalList(html,source){
  const template=source.detail_template;let jobs;
  if(template==='sfx-native'){
    if(!plain(html).includes('Marketing Jobs am Bodensee'))throw new PartialError('SFX: aktuelle Stellenliste fehlt');
    jobs=[...html.matchAll(/<a\b[^>]*href=(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)].flatMap(m=>{
      const url=new URL(m[1]||m[2]||m[3],source.board_url);
      if(!/^\/jobs\/[^/]+$/.test(url.pathname))return [];
      return [row(plain(m[4]),url.href,source)];
    });
    jobs=[...new Map(jobs.map(j=>[j.id,j])).values()];
  }else if(template==='intersem-native'){
    if(!plain(html).includes('Jobs Online-Marketing'))throw new PartialError('INTERSEM: Stellenliste fehlt');
    jobs=elements(html,'div',t=>/class="panel-grid-cell"/.test(t)).flatMap(block=>{
      const a=[...block.matchAll(/href="([^"]+)"/g)].find(m=>/\/jobs-online-marketing\/[^/]+\/$/.test(m[1]));
      if(!a)return [];
      const title=block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1];
      if(!title)throw new PartialError('INTERSEM: Titel fehlt');
      return [row(title,a[1],source)];
    });
    if(!jobs.length)throw new PartialError('INTERSEM: geprüfte Stellenkarten fehlen');
  }else if(template==='itlogware-native'){
    jobs=elements(html,'article',t=>/class="[^"]*\belementor-post\b/.test(t)).flatMap(block=>{
      const m=block.match(/<h3[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      return m?[row(m[2],m[1],source)]:[];
    });
    if(!jobs.length||!plain(html).includes('Unsere offenen Stellen'))throw new PartialError('ITLOGWARE: Stellenliste fehlt');
  }else if(template==='provitex-native'){
    jobs=elements(html,'article',()=>true).flatMap(block=>{
      const href=block.match(/href="(\/karriere\/[^"#]+)"/)?.[1];
      if(!href||href==='/karriere/bewerben')return [];
      const title=block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1];
      if(!title)throw new PartialError('Provitex: Titel fehlt');
      return [row(title,href,source,{id:slugify(href)})];
    });
    if(!jobs.length||!plain(html).includes('Offene Stellenangebote'))throw new PartialError('Provitex: Stellenliste fehlt');
  }else if(template==='mihalca-native'&&html.includes('<details class="job"')){
    const cards=elements(html,'details',tag=>tag.startsWith('<details class="job"'));
    const total=plain(html).match(/(\d+) von (\d+) Stellen/);
    if(!total||total[1]!==total[2]||cards.length!==Number(total[1]))throw new PartialError('Mihalca: unvollständige Stellenliste');
    jobs=cards.map(card=>{
      const title=plain(card.match(/<h3>([\s\S]*?)<\/h3>/)?.[1]);
      const application=card.match(/href="(\/bewerbung\/\?stelle=([a-z0-9-]+))"/);
      if(!application||!title)throw new PartialError('Mihalca: Stellenidentität fehlt');
      // Retain historical identities across the employer's CMS migration.
      const key=application[2],id=({'content-marketing':'heading-3113362','ki-manager':'heading-2ba903d'})[key]||key;
      const raw=row(title,source.board_url,source,{id,apply_url:new URL(application[1],source.board_url).href});
      if(!shouldFetchMarketingDetail(title))return raw;
      const body=plain(card);
      if(!card.includes('data-ort="ulm"')||!card.includes('data-zeit="vollzeit"')||!body.includes('Ulm Vollzeit')||
         !(key==='content-marketing'&&title==='Content Creator & Marketing Manager (m/w/d)'||
           key==='ki-manager'&&source.withheld_job_ids?.includes(id)))throw new PartialError('Mihalca: neue Marketingrolle prüfen');
      const description=bounded(body,/Wir suchen zum nächstmöglichen Zeitpunkt|Deine Aufgaben/i,/Was wir bieten/i);
      return {...raw,description:'Deine Aufgaben:\n'+description.replace(/Was wir suchen/i,'Dein Profil'),locations:[{city:'Ulm',country:'DE'}],employment_type:'Vollzeit'};
    });
  }else if(template==='mihalca-native'){
    const headings=[...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].filter(m=>/\(m\/w\/d\)/.test(plain(m[1])));
    if(!headings.length||!plain(html).includes('Unsere Stellenanzeigen'))throw new PartialError('Mihalca: Stellenliste fehlt');
    jobs=headings.map((m,i)=>{
      const title=plain(m[1]).replace(/\.$/,''),id=[...html.slice(Math.max(0,m.index-450),m.index).matchAll(/data-id="([\da-f]+)"/g)].at(-1)?.[1];
      if(!id)throw new PartialError('Mihalca: stabile CMS-Identität fehlt');
      const text=plain(html.slice(m.index,headings[i+1]?.index||html.indexOf('Mihalca Homes GmbH',m.index)));
      const raw=row(title,source.board_url,source,{id:'heading-'+id});
      if(!shouldFetchMarketingDetail(title))return raw;
      if(!/Büro in Ulm/.test(text))throw new PartialError('Mihalca: Arbeitsort nicht belegt');
      return {...raw,description:'Deine Aufgaben:\n'+bounded(text,/Wir suchen zum nächstmöglichen Zeitpunkt/i,/Was wir bieten/i).replace(/Was wir suchen/i,'Dein Profil'),locations:[{city:'Ulm',country:'DE',label:'Ulm'}],employment_type:'Vollzeit'};
    });
  }else if(template==='lucent-schema'){
    const data=schema(html),list=data.find(j=>j['@type']==='ItemList');
    const count=plain(html).match(/Aktuell (\d+) offene Positionen/i)?.[1];
    if(!list||!Array.isArray(list.itemListElement)||!count||list.itemListElement.some((j,i)=>j.position!==i+1))throw new PartialError('Lucent: vollständige Stellenliste fehlt');
    const filled=new Set(),hybrid=new Set();
    if(Number(count)!==list.itemListElement.length||html.includes('Plätze aktuell vergeben')){
      // The list also links to filled jobs accepting speculative applications.
      const cards=[...html.matchAll(/<a [^>]+href="(\/karriere\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].filter(m=>plain(m[2]).includes('Zur Stelle'));
      if(cards.length!==list.itemListElement.length||new Set(cards.map(m=>m[1])).size!==cards.length)throw new PartialError('Lucent: Stellenkarten unvollständig');
      for(const [,path,card]of cards){
        const href=new URL(path,source.board_url).href,item=list.itemListElement.find(e=>e.url===href);
        const body=plain(card);
        if(!item||!body.startsWith(item.name))throw new PartialError('Lucent: abweichende Kartenidentität');
        if(body.includes('Plätze aktuell vergeben'))filled.add(href);
        if(/· Hybrid\s/.test(body))hybrid.add(href);
      }
      if(cards.length-filled.size!==Number(count)||data.filter(j=>j['@type']==='JobPosting').length!==Number(count))throw new PartialError('Lucent: widersprüchlicher Besetzungsstatus');
    }
    jobs=list.itemListElement.map(item=>{
      const entry=item.item||item,raw=row(entry.name||entry.title,entry.url,source),j=data.find(j=>j['@type']==='JobPosting'&&(j.url===raw.url||plain(j.title)===raw.title));
      if(filled.has(raw.url)){
        if(j)throw new PartialError('Lucent: besetzte Position enthält JobPosting');
        return {...raw,closed:true};
      }
      if(j){
        if(j.url&&j.url!==raw.url)throw new PartialError('Lucent: abweichende Detail-URL');
        return {...structured(j,raw),...(hybrid.has(raw.url)?{remote_type:'Hybrid'}:{}),...(/Werkstudent/i.test(raw.title)?{employment_type:'Werkstudent'}:{})};
      }
      if(filled.size||shouldFetchMarketingDetail(raw.title))throw new PartialError('Lucent: Marketing-Anzeige ohne strukturierte Detailangaben');
      return raw;
    });
  }else if(template==='unitex-accordion'){
    if(!html.includes('elementor-accordion-item'))throw new PartialError('unitex: geprüfte Stellenliste fehlt');
    jobs=elements(html,'div',t=>/class="elementor-accordion-item"/.test(t)).flatMap(block=>{
      const heading=block.match(/<h4\b[^>]*id="(elementor-tab-title-\d+)"[^>]*>([\s\S]*?)<\/h4>/),title=plain(heading?.[2]);
      if(!heading)throw new PartialError('unitex: Überschrift fehlt');
      if(title==='ausgeblendet')return [];
      const body=elements(block,'div',t=>/id="elementor-tab-content-\d+"/.test(t))[0];
      if(!body)throw new PartialError('unitex: Anzeigenbereich fehlt');
      const raw={...row(title,source.board_url,source),id:heading[1],section_id:heading[1],url:source.board_url+'#'+heading[1]};
      if(!shouldFetchMarketingDetail(title))return [raw];
      const text=plain(body),description=bounded(text,/Deine Aufgaben|Was erwartet Dich\?/i,/Und was bieten wir|Wir freuen uns auf Deine Bewerbung|Haben wir Dein Interesse|Das erwartet Dich bei uns/i);
      // Neu-Ulm is explicitly stated in the senior opening and in the careers
      // page's shared workplace section. Registry evidence records that section.
      if(!/Neu-Ulm/.test(plain(html)))throw new PartialError('unitex: Standortbeleg fehlt');
      return [{...raw,description:description.replace(/Was erwartet Dich\?/i,'Deine Aufgaben:'),locations:[{label:'Neu-Ulm',city:'Neu-Ulm',country:'DE'}],remote_type:/Vor Ort/i.test(text)?'Vor Ort':null,employment_type:/Vollzeit/i.test(text)?'Vollzeit':null}];
    });
  }else if(template==='attacke-blocks'){
    const blocks=elements(html,'div',t=>/class="row attreferenzabs"/.test(t));
    jobs=blocks.flatMap(block=>{
      const title=plain(block.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
      if(!title)throw new PartialError('ATTACKE: Jobtitel fehlt');
      if(!shouldFetchMarketingDetail(title))return [];
      if(!/Social Media Manager/.test(title)||!/<h3>Ab sofort\.<\/h3>/.test(block))throw new PartialError('ATTACKE: neue Marketing-Vorlage prüfen');
      const text=plain(block),start=text.search(/wir suchen|du für uns|du bringst|deine aufgaben/i);
      // This reviewed block includes only this opening, never other roles/footer.
      if(!/Meta|Facebook|Kampagn/i.test(text))throw new PartialError('ATTACKE: Marketingaufgaben fehlen');
      return [{...row(title,source.board_url,source),description:'Deine Aufgaben:\n'+text.slice(start>=0?start:0),locations:[{label:'Ulm',city:'Ulm',country:'DE'}]}];
    });
    if(!blocks.length)throw new PartialError('ATTACKE: vollständige Jobbereiche fehlen');
  }else if(template==='pn21-sections'){
    jobs=elements(html,'section',t=>/class="[^"]*\bcta\b/.test(t)).flatMap(block=>{
      const links=[...block.matchAll(/<a[^>]*href="([^"]+)"[^>]*>/g)].filter(m=>/^\/[a-z0-9-]+$/.test(m[1])&&!/bewerbung/.test(m[1]));
      return [...new Set(links.map(m=>m[1]))].map(href=>{
        const title=({'/online-marketing-managerin-mwd':'Online-Marketing-Manager/in (m/w/d)','/mitarbeiter-vertriebsinnendienst-mwd':'Mitarbeiter Vertriebsinnendienst (m/w/d)','/video-fotograin-mwd':'Video-/Fotograf (m/w/d)'})[href];
        if(!title)throw new PartialError('PN21: neue Stellenkarte prüfen');
        return row(title,href,source,{locations:[{label:'Ulm',city:'Ulm',country:'DE'}]});
      });
    });
    if(!jobs.length)throw new PartialError('PN21: bekannte Stellenliste fehlt');
  }else if(template==='baetter-cards'){
    jobs=elements(html,'div',t=>/data-slot="card"/.test(t)).flatMap(block=>{
      const title=block.match(/data-slot="card-title"[^>]*>([\s\S]*?)<\/div>/)?.[1],href=block.match(/href="(\/jobs\/[^"/]+)"/)?.[1];
      if(!title&&!href)return [];
      if(!title||!href||!block.includes('Stuttgart / Berlin / Remote'))throw new PartialError('baetter: Stellenkarte/Arbeitsort verändert');
      return [row(title,href,source,{locations:[{label:'Stuttgart',city:'Stuttgart',country:'DE'},{label:'Berlin',city:'Berlin',country:'DE'}],employment_type:/Vollzeit/.test(plain(block))?'Vollzeit':null})];
    });
    if(!/Offene Stellen/.test(plain(html)))throw new PartialError('baetter: Liste fehlt');
  }else if(template==='userwerk-headings'){
    const grid=elements(html,'div',t=>/class="elementor-loop-container elementor-grid"/.test(t))[0];
    if(!grid)throw new PartialError('userwerk: aktuelle Stellenliste fehlt');
    jobs=[...grid.matchAll(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h2>/g)].map(m=>row(m[2],m[1],source));
  }else if(template==='bergfreunde-cards'){
    jobs=[...html.matchAll(/<a\b[^>]*aria-label="([^"]+)"[^>]*href="(\/jobs\/[^"/]+)"[^>]*>/g)].map(m=>row(m[1],m[2],source));
    if(!html.includes('Finde das passende Team')||!jobs.length)throw new PartialError('Bergfreunde: vollständige Stellenkarten fehlen');
  }else throw new PartialError('Nicht freigegebenes regionales Template');
  const unique=[...new Map(jobs.map(j=>[j.id,j])).values()];
  if(unique.length!==jobs.length)throw new PartialError('Regionale Quelle: doppelte Stellen-IDs');
  return unique;
}
export function parseRegionalDetail(html,raw,source){
  const template=source.detail_template,text=plain(html);
  if(template==='sfx-native'){
    const blocks=[...html.matchAll(/<script[^>]*type=(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)];
    const j=blocks.map(m=>JSON.parse(m[1])).find(j=>j['@type']==='JobPosting');
    const description=plain(j?.description||'');
    if(raw.id!=='SEA-Manager'||!j?.title||!description.includes('Weingarten')||!description.includes('16-32 Wochenstunden'))throw new PartialError('SFX: geprüfte Detailidentität/Teilzeit verändert');
    return {...raw,title:plain(j.title),description:bounded(description,/Deine Aufgaben/i,/Wir bieten/i).replace(/Deine Qualifikationen/i,'Dein Profil'),locations:[{label:'Weingarten',city:'Weingarten',country:'DE',region:'Baden-Württemberg'}],employment_type:'Teilzeit',date_posted:null};
  }
  if(template==='intersem-native'){
    const visible=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    const title=plain(visible.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||''),canonical=html.match(/rel="canonical" href="([^"]+)"/)?.[1];
    if(canonical!==raw.url||!title||!text.includes('Bad Waldsee')||!(raw.id==='werkstudent'?/^Werkstudent.*Online-Marketing/.test(title):raw.id==='online-marketing-manager'?/Online-Marketing/.test(title):title===raw.title))throw new PartialError('INTERSEM: Stellenidentität/Arbeitsort abweichend');
    const description=bounded(text,/Deine Aufgaben|Ihre Aufgaben|Dein Aufgabenbereich/i,/Das ist unser Angebot|Unser Angebot|Ihre Vorteile|Deine Vorteile|Wir bieten/i).replace(/Das ist dein Profil/i,'Dein Profil');
    return {...raw,title,description,locations:[{label:'Bad Waldsee',city:'Bad Waldsee',country:'DE'}],employment_type:/Werkstudent/.test(title)?'Werkstudent':/Vollzeit, Teilzeit/.test(text)?'Vollzeit / Teilzeit':null};
  }
  if(template==='provitex-native'){
    const h1=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
    if(h1!==raw.title||!text.includes('Reutlingen (Innenstadt)')||!text.includes('min. 1 Tag/Woche in der Agentur'))throw new PartialError('Provitex: Stellenidentität/Arbeitsort fehlt');
    return {...raw,description:bounded(text,/Deine Aufgaben/i,/Das bieten wir dir/i),locations:[{label:'Reutlingen',city:'Reutlingen',country:'DE'}],remote_type:'Hybrid',employment_type:/Teilzeit 60 - 80%/.test(text)?'Teilzeit':null};
  }
  if(template==='itlogware-native'){
    const h1=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
    if(h1!==raw.title||!text.includes('Standort in Ehningen'))throw new PartialError('ITLOGWARE: Stellenidentität/Arbeitsort fehlt');
    return {...raw,description:bounded(text,/Deine Aufgaben/i,/Das bieten wir Dir/i),locations:[{label:'Ehningen',city:'Ehningen',country:'DE'}],employment_type:'Werkstudent / Praktikum'};
  }
  if(template==='pn21-sections'){
    if(!plain(html.match(/<meta[^>]*property="og:title"[^>]*content="([^"]+)"/)?.[1]||'').includes('Online-Marketing'))throw new PartialError('PN21: Detailidentität fehlt');
    const tasks=elements(html,'section',t=>/data-id="6adc6e9d-ab5b-42da-b630-4cf1369c6eb6"/.test(t))[0],profile=elements(html,'section',t=>/data-id="b58de23b-cf17-4d91-a6b9-ce16828fc3a9"/.test(t))[0];
    if(!tasks||!profile||!plain(tasks).includes('Wie sieht dein Alltag')||!plain(profile).includes('Passt du zu uns'))throw new PartialError('PN21: Aufgaben-/Profilbereich verändert');
    return {...raw,description:'Deine Aufgaben:\n'+plain(tasks).replace(/Jetzt Bewerben/gi,'')+'\nDein Profil:\n'+plain(profile).replace(/Jetzt Bewerben/gi,''),apply_url:new URL('/bewerbung-online-marketing-manager-mwd',source.board_url).href};
  }
  const h1=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
  if(h1!==raw.title)throw new PartialError('Regionale Quelle: Detailidentität abweichend');
  if(template==='bergfreunde-cards'){
    const j=schema(html).find(j=>j['@type']==='JobPosting');return structured(j,raw);
  }
  const description=bounded(text,/Deine Aufgaben/i,template==='userwerk-headings'?/Benefits/i:/Deine Benefits/i);
  if(template==='userwerk-headings'){
    const main=html.slice(html.indexOf('<h1'),html.indexOf('Deine Aufgaben'));
    if(!/Ulm/.test(plain(main)))throw new PartialError('userwerk: Stellenort fehlt');
    return {...raw,description,locations:[{label:'Ulm',city:'Ulm',country:'DE'}],employment_type:/Vollzeit/.test(plain(main))?'Vollzeit':null};
  }
  return {...raw,description};
}
export async function fetchRegional(source,client,first,checkRobots,previous,now){
  const jobs=parseRegionalList(first.body,source),observed_ids=jobs.map(j=>String(j.id)),reused_ids=[],detail_cache={};
  for(let i=0;i<jobs.length;i++){
    const raw=jobs[i];if(raw.closed||raw.description||!shouldFetchMarketingDetail(raw.title))continue;
    const fingerprint=hash(raw);
    if(reusableDetail(previous,raw,source.id,now)){reused_ids.push(String(raw.id));detail_cache[raw.id]=previous.detail_cache[raw.id];continue;}
    await checkRobots(source,raw.url);
    let response;try{response=await client.get(raw.url,{hosts:source.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){raw.closed=true;continue;}throw e;}
    jobs[i]=parseRegionalDetail(response.body,raw,source);detail_cache[raw.id]={fingerprint,verified_at:now};
  }
  return {status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(String(j.id))),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
