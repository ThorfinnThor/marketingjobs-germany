import{plain,decode,hash}from'../../lib/safe.js';
import{shouldFetchMarketingDetail}from'../../lib/taxonomy.js';
import{PartialError}from'../http.js';import{reusableDetail}from'../detail-cache.js';
const fail=m=>{throw new PartialError(m);},arr=v=>Array.isArray(v)?v:v==null?[]:[v];
const training=t=>/ausbildung|duales studium|handelsmanagement.*\(b\.a\.\)/i.test(t);
const candidate=t=>!training(t)&&(shouldFetchMarketingDetail(t)||/united membership program operations/i.test(t));
function url(v,s,base=s.board_url){if(typeof v!=='string'||!v.trim())fail('Regionale Arbeitgeber: Stellenlink fehlt');const u=new URL(decode(v),base);if(u.protocol!=='https:'||u.username||u.password||!s.allowed_hosts.includes(u.hostname))fail('Regionale Arbeitgeber: fremder Stellenlink');return u.href;}
function unique(rows){if(new Set(rows.map(r=>r.id)).size!==rows.length)fail('Regionale Arbeitgeber: doppelte Quell-ID');return rows;}
function section(body,start,end){const a=start.exec(body);if(!a)fail('Regionale Arbeitgeber: Aufgaben/Profil fehlt');const rest=body.slice(a.index+a[0].length),b=end.exec(rest);if(!b||b.index<20)fail('Regionale Arbeitgeber: Abschnittsgrenze fehlt');return rest.slice(0,b.index).trim();}
function base(id,title,link,s,more={}){if(!id||!plain(title))fail('Regionale Arbeitgeber: Identität fehlt');return{id:String(id),title:plain(title),url:url(link,s),description:'',date_posted:null,...more};}
const schema=html=>[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>{const d=JSON.parse(m[1]);return d['@graph']||[d];}).find(j=>j['@type']==='JobPosting');

export function parseCarnegieaList(html,s){
 // The visible CMS list is authoritative; its unrelated Marketplace schema is stale.
 if(!html.includes('</html>')||!html.includes('fs-list-element="list"')||!plain(html).includes('Aktuelle Positionen')||/class="[^"]*w-pagination-next/.test(html))fail('Carnegiea: vollständige sichtbare Liste fehlt');
 const cards=[...html.matchAll(/<div role="listitem" class="w-dyn-item">([\s\S]*?)(?=<div role="listitem" class="w-dyn-item">|<\/section>)/g)];
 const jobs=cards.map(m=>{const title=m[1].match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1],href=m[1].match(/href="(https:\/\/bewerbermanagement\.net\/jobposting\/([a-f0-9]{40})0)"/)?.[1],id=href?.match(/\/([a-f0-9]{40})0$/)?.[1],employment=plain(m[1].match(/fs-list-field="filter"[^>]*>([^<]+)/)?.[1]||'');return base(id,title,href,s,{employment_type:employment||null});});
 if(!jobs.length||jobs.length!==[...html.matchAll(/href="https:\/\/bewerbermanagement\.net\/jobposting\//g)].length)fail('Carnegiea: unvollständige Stellenkarten');
 return unique(jobs);
}
export function parseCarnegieaDetail(html,r,s){
 const j=schema(html),title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||''),canonical=html.match(/<link[^>]*href="([^"]+)"[^>]*rel="canonical"/)?.[1];
 if(!j||j.identifier?.value!==r.id||j.hiringOrganization?.name!=='Carnegiea GmbH'||plain(j.title)!==title||!canonical||new URL(url(canonical,s)).pathname!=='/jobposting/'+r.id)fail('Carnegiea: abweichende kanonische Detailidentität');
 // The student role has a shorter card title; no arbitrary title substitution.
 if(title!==r.title&&!(r.employment_type==='Werkstudent'&&title==='Werkstudent '+r.title.replace('Manager','Management')))fail('Carnegiea: Kartentitel widersprüchlich');
 const a=j.jobLocation?.address;if(!a?.addressLocality||a.addressCountry?.toUpperCase()!=='DE')fail('Carnegiea: konkreter deutscher Arbeitsplatz fehlt');
 const body=plain(html),tasks=section(body,/Deine Aufgaben/i,/Das bringst Du mit/i),profile=section(body,/Das bringst Du mit/i,/Das bieten wir/i);
 return{...r,title,url:url(canonical,s),description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:a.addressLocality,city:a.addressLocality,region:a.addressRegion==='BW'?'Baden-Württemberg':a.addressRegion,country:'DE'}],date_posted:j.datePosted||null,valid_through:j.validThrough||null};
}
export function parseZwickList(html,s){
 const count=(html.match(/class="joboffer_container"/g)||[]).length;
 if(!html.includes('</html>')||!plain(html).includes('alle offenen Stellen der ZwickRoell Gruppe')||/class="[^"]*(?:pagination|page-numbers)|id="joblist_navigator"/.test(html))fail('ZwickRoell: vollständige ungefilterte Liste fehlt');
 const cards=[...html.matchAll(/<div class="joboffer_container"[^>]*>([\s\S]*?)(?=<div class="joboffer_container"|<div id="rexx_footer")/g)];
 const jobs=cards.map(m=>{const a=m[1].match(/<a[^>]*href="([^"]+-de-j(\d+)\.html)"[^>]*>([\s\S]*?)<\/a>/);if(!a)fail('ZwickRoell: Stellenlink fehlt');return base(a[2],a[3],a[1],s);});
 if(!count||jobs.length!==count)fail('ZwickRoell: abgeschnittene Stellenliste');return unique(jobs);
}
export function parseZwickDetail(html,r,s){
 const j=schema(html),title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
 if(!j||plain(j.title)!==r.title||title!==r.title||!j.responsibilities||!j.qualifications||j.hiringOrganization?.name!=='ZwickRoell GmbH & Co. KG')fail('ZwickRoell: Detailidentität/Aufgaben fehlen');
 const a=j.jobLocation?.address;if(!a?.addressLocality||a.addressCountry!=='DE')fail('ZwickRoell: deutscher Arbeitsplatz fehlt');
 // Schema entities include German named entities, decoded by a transient HTML wrapper.
 const clean=v=>plain(String(v).replace(/&(auml|ouml|uuml|Auml|Ouml|Uuml|szlig);/g,(_,n)=>({auml:'ä',ouml:'ö',uuml:'ü',Auml:'Ä',Ouml:'Ö',Uuml:'Ü',szlig:'ß'}[n])));
 return{...r,description:'Deine Aufgaben:\n'+clean(j.responsibilities)+'\nDein Profil:\n'+clean(j.qualifications),locations:[{label:a.addressLocality,city:a.addressLocality,region:a.addressRegion,country:'DE'}],date_posted:j.datePosted||null,valid_through:j.validThrough||null,employment_type:j.employmentType==='FULL_TIME'?'Vollzeit':null,remote_type:/an einzelnen Tagen im Homeoffice/.test(plain(html))?'Hybrid':null};
}
export function parseShopDirect(html,s){
 if(!html.includes('</html>')||!plain(html).includes('Offene Stellen:')||!html.includes('id="stellenAccordion"')||!plain(html).includes('Fragen rund um deine Bewerbung bei ShopDirect'))fail('ShopDirect: vollständige Inline-Liste fehlt');
 const list=html.slice(html.indexOf('id="stellenAccordion"'),html.indexOf('Fragen rund um deine Bewerbung bei ShopDirect')),heads=[...list.matchAll(/<h3 class="accordion-header" id="(heading\d+)">([\s\S]*?)<\/h3>/g)];
 if(!heads.length||heads.length!==(list.match(/class="accordion-item"/g)||[]).length)fail('ShopDirect: abgeschnittene Stellenbereiche');
 return unique(heads.map((m,i)=>{const body=plain(list.slice(m.index,heads[i+1]?.index||list.length)),r=base(m[1],m[2],s.board_url+'#'+m[1],s,{section_id:m[1]});if(!candidate(r.title))return r;
  const tasks=section(body,/Deine Hauptaufgaben\s*:/i,/Das bringst du mit\s*:|So bist du\s*:/i),profile=section(body,/Das bringst du mit\s*:|So bist du\s*:/i,/Das bieten wir(?: dir)?\s*:/i);
  // Shared careers context establishes a German office; the HQ alone does not
  // establish the individual job's city. Leave it unknown until stated per role.
  if(!plain(html).includes('Headquarter in Blaubeuren')||!plain(html).includes('persönliche Präsenz'))fail('ShopDirect: deutscher Präsenz-/Standortkontext fehlt');
  return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:'Deutschland',country:'DE'}],employment_type:/Werkstudent/i.test(r.title)?'Werkstudent':/Praxissemester/.test(r.title)?'Praktikum':null,remote_type:/Hybrides Arbeiten|Homeoffice/.test(body)?'Hybrid':null};
 }));
}
export function parseLandig(html,s){
 if(!html.includes('</html>')||!plain(html).includes('Aktuelle Stellenangebote')||/class="[^"]*(?:page-numbers|pagination-next)/.test(html))fail('Landig: vollständige native Liste fehlt');
 const cards=[...html.matchAll(/<a class="jobs-item"([^>]*)>([\s\S]*?)<\/a>/g)];
 const embedded=(html.match(/"@type"\s*:\s*"JobPosting"/g)||[]).length;
 const separate=!embedded&&html.includes('<div class="jobs-container">')&&!html.includes('JobPosting');
 if(!cards.length||cards.length!==(html.match(/<a class="jobs-item"/g)||[]).length||(!separate&&cards.length!==embedded))fail('Landig: Karten/JobPosting-Anzahl widersprüchlich');
 return unique(cards.map(m=>{const href=m[1].match(/href="([^"]+)"/)?.[1],id=href?.match(/\/job-detail\/(\d+)\/[^/]+\/$/)?.[1],title=m[1].match(/data-title="([^"]+)"/)?.[1],r=base(id,title,href,s),j=schema(m[2]);
  if(separate){
   if(!m[1].includes('data-occupation-category=')||!plain(m[2]).replace(/\s+/g,' ').includes(r.title))fail('Landig: sichtbare Stellenkarte unvollständig');
   return r;
  }
  return landigFields(j,r);
 }));
}
export function parseLandigDetail(html,r,s){
 const canonical=html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1],j=schema(html);
 if(!html.includes('</html>')||!canonical||url(canonical,s)!==r.url||j?.['@id']!==r.url+'#jobposting'||
   String(j?.identifier?.value)!==r.id||plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==r.title||
   !plain(html).includes('Jetzt online bewerben'))fail('Landig: aktuelle Detailidentität fehlt');
 return landigFields(j,r);
}
function landigFields(j,r){
  if(!j||plain(j.title)!==r.title||plain(j.hiringOrganization?.name)!=='Landig + Lava GmbH & Co. KG')fail('Landig: strukturierte Kartenidentität fehlt');
  if(!candidate(r.title))return r;
  const body=plain(j.description),tasks=section(body,/Deine Aufgaben/i,/Dein Profil/i),profile=section(body,/Dein Profil/i,/Wer wir sind/i),a=j.jobLocation?.address;
  if(!a?.addressLocality||a.addressCountry!=='DE')fail('Landig: tatsächlicher Arbeitsplatz fehlt');
  return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:a.addressLocality,city:a.addressLocality,region:a.addressRegion,country:'DE'}],employment_type:arr(j.employmentType).includes('FULL_TIME')?'Vollzeit':null,remote_type:/Home-Office teilweise möglich/.test(body)?'Hybrid':null,date_posted:j.datePosted||null,valid_through:j.validThrough||null};
}
export function parseCompassioList(html,s){
 const count=html.match(/<h2>\s*<span>(\d+) Stellen<\/span>\s*gefunden<\/h2>/)?.[1];
 if(!html.includes('</html>')||!html.includes('<div class="results">')||!(html.includes('row footer')||count&&html.includes('<footer class="site-footer">'))||/<a[^>]*class="[^"]*(?:page-numbers|next page-numbers)|<div class="compassio-pagination"/.test(html))fail('compassio: vollständige native Liste fehlt');
 const cards=[...html.matchAll(/<a class="srow"[^>]*data="([^"]+)"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
 if(!cards.length||count&&cards.length!==Number(count)||cards.length!==(html.match(/<a class="srow"/g)||[]).length)fail('compassio: abgeschnittene Stellenliste');
 return unique(cards.map(m=>{const id=m[1].match(/_(\d+-\d+-\d+)$/)?.[1],href=url(m[2],s);if(new URL(href).pathname.replace(/\/$/,'')!=='/stellen/'+m[1])fail('compassio: URL/Stellen-ID widersprüchlich');return base(id,m[3].match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1],href,s);}));
}
export function parseCompassioDetail(html,r,s){
 const j=schema(html),title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||''),canonical=html.match(/rel="canonical"[^>]*href="([^"]+)"/)?.[1];
 if(!j||plain(j.title)!==r.title||title!==r.title||!canonical||url(canonical,s).replace(/\/$/,'')!==r.url.replace(/\/$/,'')||!plain(html).includes('JETZT ONLINE BEWERBEN'))fail('compassio: aktuelle Detailidentität fehlt');
 const a=j.jobLocation?.address;if(!a?.addressLocality||a.addressCountry!=='DE')fail('compassio: konkreter deutscher Arbeitsplatz fehlt');
 const body=plain(html).replace(/\s+/g,' '),qualifications=/Das bist du\. Deine Qualifikation\.|Das bringst du mit/i;
 const tasks=section(body,/Das erwartet dich bei uns\. Deine Aufgaben\./i,qualifications),profile=section(body,qualifications,/Klingt nach deinem nächsten Karriereschritt/i);
 // The schema has a repeated placeholder ID (1234567) and a render date.
 // Neither establishes an opening identity or its original publication date.
 return{...r,url:url(canonical,s),description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:a.addressLocality,city:a.addressLocality,country:'DE'}],employment_type:arr(j.employmentType).includes('FULL_TIME')?'Vollzeit':null,remote_type:/Hybrides Arbeiten/.test(body)?'Hybrid':null,date_posted:null,valid_through:j.validThrough||null};
}

export function parseLidlPage(d,s,page){
 const m=d.meta;if(!Array.isArray(d.jobs)||!m||m.page!==page||m.resultsPerPage!==10||m.count!==d.jobs.length||!Number.isInteger(m.totalCount)||m.totalCount<0||m.totalCount>120||d.jobs.length!==Math.min(10,Math.max(0,m.totalCount-(page-1)*10)))fail('Lidl: unvollständige/geänderte Pagination');
 const jobs=unique(d.jobs.map(j=>{const r=base(j.requisitionId,j.title,j.jobDetailUrl,s);if(!new URL(r.url).pathname.endsWith('-'+r.id))fail('Lidl: URL/Stellen-ID widersprüchlich');if(!candidate(r.title))return r;
  const body=plain(j.descResponsibilities),tasks=section(body,/Deine Aufgaben/i,/Dein Profil/i),profile=section(body,/Dein Profil/i,/Wir bieten|Deine Vorteile/i),l=j.location;if(!l?.city||l.country!=='DE')fail('Lidl: konkreter deutscher Arbeitsort fehlt');
  return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{city:l.city,label:l.city,country:'DE'}],employment_type:j.categories?.contract_type?.value||null,valid_through:j.closingDate||j.onlineUntil||null,language:j.language==='de'?'de':null};
 }));return{jobs,total:m.totalCount};
}
export function parseDecathlonPage(d,s){
 if(!Array.isArray(d.items)||!Number.isInteger(d.count)||d.count<0||d.count>120||d.items.length>20)fail('Decathlon: unvollständige/geänderte Liste');
 const jobs=unique(d.items.map(j=>{if(!/^\d+-\d+$/.test(j.id)||!Number.isInteger(j.job_ad_id)||!j.id.startsWith(j.job_ad_id+'-')||j.is_external!==false||j.is_aggregated!==false||j.career_domain!=='joinus.decathlon-karriere.de'||!j.location)fail('Decathlon: fremde/aggregierte Stellenidentität');
  // Literal URL slug plus the /de/annonce/ route declared by its linked client.
  if(!new RegExp('^'+j.job_ad_id+'(?:-|/\\d+-)').test(j.url||''))fail('Decathlon: URL/Stellen-ID widersprüchlich');
  return base(j.id,j.title,'https://joinus.decathlon-karriere.de/de/annonce/'+j.url,s,{position_id:String(j.job_ad_id),locations:[{label:j.location}],detail_address:j.url.includes('/')?j.id.split('-')[1]:null});
 }));return{jobs,total:d.count};
}
export function parseDecathlonDetail(d,r,s){
 const j=d.jsonld,a=d.address;if(d.id!==r.id||String(d.job_ad_id)!==r.position_id||plain(d.title)!==r.title||j?.['@type']!=='JobPosting'||j.identifier?.value!==r.id||plain(j.title)!==r.title||!a?.city||a.country!=='Germany'||d.career_domain!=='joinus.decathlon-karriere.de'||d.is_external!==false||url('https://joinus.decathlon-karriere.de/de/annonce/'+d.url,s)!==r.url)fail('Decathlon: Detailidentität/Arbeitsort fehlt');
 if(d.job_ad_status!==1)return{...r,closed:true};
 const body=plain(d.profile),tasks=section(body,/Deine Mission|DAFÜR BIST DU VERANTWORTLICH|YOUR RESPONSIBILITIES/i,/DAS BRINGST DU MIT|YOUR PROFILE/i),profileStart=/DAS BRINGST DU MIT|YOUR PROFILE/i.exec(body),rest=body.slice(profileStart.index+profileStart[0].length),profile=rest.split(/\*Bitte habe Verständnis/i)[0];if(profile.trim().length<20)fail('Decathlon: Profil fehlt');
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:a.city,city:a.city,region:a.state,country:'DE'}],date_posted:j.datePosted||null,valid_through:j.validThrough||null,employment_type:/Werkstudent|Working Student/i.test(r.title)?'Werkstudent':d.working_time||null};
}
export function parseMotorList(html,s){
 const total=plain(html).match(/(\d+) offene Stellen/),shown=html.match(/Es werden <b>(\d+)<\/b> Stellen angezeigt/),matches=[...html.matchAll(/<td class="index-job-portal-title-link"><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
 if(!total||!shown||total[1]!==shown[1]||matches.length!==Number(total[1])||!html.includes('</html>'))fail('Motor Presse: unvollständige Liste');
 return unique(matches.map(m=>base(m[1].match(/^\/(\d+)-/)?.[1],m[2],m[1],s)));
}
export function parseMotorDetail(html,r,s){
 const j=schema(html);if(!j||plain(j.title)!==r.title)fail('Motor Presse: abweichende Detailidentität');const body=plain(j.description),tasks=section(body,/Diese Aufgaben erwarten Dich/i,/Das bringst Du mit/i),profile=section(body,/Das bringst Du mit/i,/It's a match/i),ls=arr(j.jobLocation).map(l=>{const a=l.address;if(!a?.addressLocality)fail('Motor Presse: Arbeitsort fehlt');return{city:a.addressLocality,label:a.addressLocality,country:a.addressCountry||null};});
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:ls,employment_type:/Werkstudent/i.test(r.title)?'Werkstudent':null,remote_type:/hybrides Arbeiten/i.test(body)?'Hybrid':null,date_posted:j.datePosted||null,valid_through:j.validThrough||null};
}
export function parseMetzlerInline(html,s){
 const root='https://metzlergmbh.de/jobs';
 if(s.company_id!=='metzler'||s.endpoint!==root||!s.allow_source_sections||
    !html.includes('rel="canonical" href="'+root+'"')||!html.includes('</html>')||
    !plain(html).includes('Online bewerben und mit Metzler')||html.includes('rel="next"'))
   fail('Metzler: Stellenbereich nicht bestätigt');
 const cards=[...html.matchAll(/<details\s+class="mz-job" id="([a-z][a-z0-9-]+)">([\s\S]*?)<\/details>/g)];
 if(!cards.length||cards.length!==(html.match(/class="mz-job__title"/g)||[]).length||
    cards.length!==(html.match(/class="mz-job__body"/g)||[]).length||
    !cards.some(m=>m[1]==='initiativbewerbung'))fail('Metzler: unvollständiger Stellenbereich');
 return unique(cards.map(([,anchor,card])=>{
   const title=plain(card.match(/class="mz-job__title">([^<]+)<\/span>/)?.[1]);
   const [schedule,place]=plain(card.match(/class="mz-job__meta">([^<]+)<\/span>/)?.[1]).split(' · ');
   if(!title||!schedule||!place||!/<a\s+class="btn btn-primary"[^>]+href="[^"]+">Jetzt per E-Mail bewerben<\/a>/.test(card))
     fail('Metzler: Stellenidentität oder Bewerbung fehlt');
   // Preserve the historical identity after the move from a separate WP page to a genuine HTML anchor.
   const id=anchor==='werkstudent-content'&&title==='Werkstudent*in für Content Erstellung / Optimierung (m/w/d)'
     ?hash('https://metzlergmbh.de/werkstudent-content-erstellung-optimierung/').slice(0,16):anchor;
   const r=base(id,title,root+'#'+anchor,s,{section_id:anchor,locations:[]});
   if(!candidate(title))return r;
   if(place!=='Reutlingen – Deutschland')fail('Metzler: Arbeitsort verändert');
   const body=plain(card),tasks=section(body,/Ihre Aufgaben/i,/Das bieten wir/i);
   const profile=section(body,/Ihr Profil/i,/Jetzt per E-Mail bewerben/i);
   return {...r,locations:[{city:'Reutlingen',country:'DE'}],
     employment_type:/Werkstudent/i.test(title)?'Werkstudent':/^(Teilzeit|Vollzeit)$/.test(schedule)?schedule:null,
     description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile};
 }));
}
export function parseMetzlerList(html,s){
 if(!html.includes('</html>')||!plain(html).includes('Online bewerben und mit Metzler'))fail('Metzler: vollständige Liste fehlt');
 const cards=[...html.matchAll(/<p><strong>([\s\S]*?)<\/strong><br\s*\/?>\s*([^<]*)<br\s*\/?>\s*([^<]*)<\/p>/g)];if(!cards.length)fail('Metzler: Stellenkarten fehlen');
 return unique(cards.map((m,i)=>{const part=html.slice(m.index+m[0].length,cards[i+1]?.index||html.length),href=part.match(/<a class="elementor-button[^>]*href="([^"]+)"/)?.[1],link=url(href,s),title=plain(m[1]),place=plain(m[3]);if(candidate(title)&&place!=='Reutlingen – Deutschland')fail('Metzler: Karten-Arbeitsort verändert');return base(hash(link).slice(0,16),title,link,s,{locations:place==='Reutlingen – Deutschland'?[{label:'Reutlingen',city:'Reutlingen',country:'DE'}]:[],employment_type:plain(m[2])});}));
}
export function parseMetzlerDetail(html,r,s){
 const heading=[...html.matchAll(/<p><strong>([\s\S]*?)<\/strong><\/p>/gi)].some(m=>plain(m[1])===r.title),canonical=html.match(/rel="canonical"[^>]*href="([^"]+)"/)?.[1];if(!heading||url(canonical,s)!==r.url||!plain(html).includes('Reutlingen – Deutschland'))fail('Metzler: abweichende Detailidentität/Arbeitsort');const body=plain(html),tasks=section(body,/Ihre Aufgaben/i,/Das bieten wir/i),profile=section(body,/Ihr Profil/i,/Wir freuen uns auf Ihre Bewerbung/i);
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile};
}
const decathlonApi='https://api.digitalrecruiters.com/public/v1/careers-site/job-ads',decathlonBrands=['2185','2201','3401','1953'];
function decathlonListUrl(page){const u=new URL(decathlonApi);u.search=new URLSearchParams({domainName:'joinus.decathlon-karriere.de',limit:'20',page:String(page),locale:'de_DE'});return u.href;}
export async function fetchCommerce(s,client,first,robots,previous,now){
 const type=s.detail_template;let jobs=[],total;
 if(type==='lidl-public'){
  const p=parseLidlPage(JSON.parse(first.body),s,1);jobs=p.jobs;total=p.total;
  for(let page=2;(page-1)*10<total;page++){const u=new URL(s.endpoint),g=JSON.parse(u.searchParams.get('general'));g.page=page;u.searchParams.set('general',JSON.stringify(g));await robots(s,u.href);const n=parseLidlPage(JSON.parse((await client.get(u.href,{hosts:s.allowed_hosts})).body),s,page);if(n.total!==total)fail('Lidl: Gesamtzahl verändert');jobs.push(...n.jobs);}
 }else if(type==='decathlon-public'){
  if(s.endpoint!==decathlonListUrl(1))fail('Decathlon: ungeprüfter Suchendpoint');
  for(let page=1;page===1||(page-1)*20<total;page++){const endpoint=decathlonListUrl(page);await robots(s,endpoint);const n=parseDecathlonPage(JSON.parse((await client.post(endpoint,{filters:{brands:decathlonBrands}},{hosts:s.allowed_hosts})).body),s);if(total!==undefined&&n.total!==total)fail('Decathlon: Gesamtzahl verändert');total=n.total;if(n.jobs.length!==Math.min(20,total-(page-1)*20))fail('Decathlon: abgeschnittene Seite');jobs.push(...n.jobs);}
 }else if(type==='motor-native')jobs=parseMotorList(first.body,s);
 else if(type==='metzler-native')jobs=parseMetzlerList(first.body,s);
 else if(type==='metzler-inline')jobs=parseMetzlerInline(first.body,s);
 else if(type==='carnegiea-native')jobs=parseCarnegieaList(first.body,s);
 else if(type==='zwick-native')jobs=parseZwickList(first.body,s);
 else if(type==='shopdirect-inline')jobs=parseShopDirect(first.body,s);
 else if(type==='landig-native')jobs=parseLandig(first.body,s);
 else if(type==='compassio-native')jobs=parseCompassioList(first.body,s);else fail('Ungeprüfte regionale Arbeitgeberquelle');
 unique(jobs);if(total!==undefined&&jobs.length!==total)fail('Regionale Arbeitgeber: unvollständige Gesamtzahl');
 const raw_count=jobs.length,observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
 for(let i=0;i<jobs.length;i++){const r=jobs[i];if(r.description||!candidate(r.title))continue;if(type==='lidl-public')continue;
  if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
  let endpoint=r.url;if(type==='decathlon-public'){const u=new URL(decathlonApi+'/'+r.position_id);u.search=new URLSearchParams({domainName:'joinus.decathlon-karriere.de',locale:'de_DE',external:'0',withJsonld:'1',preview:'0',...(r.detail_address?{addressId:r.detail_address}:{})});endpoint=u.href;}
  await robots(s,endpoint);let response;try{response=await client.get(endpoint,{hosts:s.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){r.closed=true;continue;}throw e;}
  jobs[i]=type==='decathlon-public'?parseDecathlonDetail(JSON.parse(response.body),r,s):type==='motor-native'?parseMotorDetail(response.body,r,s):type==='carnegiea-native'?parseCarnegieaDetail(response.body,r,s):type==='zwick-native'?parseZwickDetail(response.body,r,s):type==='landig-native'?parseLandigDetail(response.body,r,s):type==='compassio-native'?parseCompassioDetail(response.body,r,s):parseMetzlerDetail(response.body,r,s);detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return{status:'complete',jobs:jobs.filter(j=>!training(j.title)&&!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count,etag:null,last_modified:null};
}
