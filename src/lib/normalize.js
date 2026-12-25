import { hash, plain, canonicalJobUrl, httpUrl, slugify, isoDate, keyText } from './safe.js';
import { classify, extractSkills, seniority, categories } from './taxonomy.js';
import { locations, germanyEligible, explicitGermanRemote } from './geo.js';

const acquisitionRoles=new Set(['performance-marketing','growth-marketing','crm-lifecycle',
  'paid-search','paid-social','paid-media','user-acquisition','email-automation']);

// Only the explicitly scoped boards use this restriction. An ATS may mark a
// student, intern or freelance assignment as full-time in its schedule field.
function matchesFullTimeScope(job) {
  if(!acquisitionRoles.has(job.category))return false;
  const mixed=job.employment_type==='Vollzeit / Teilzeit';
  return (mixed||['Vollzeit','Vollzeit · Befristet'].includes(job.employment_type))&&
    (mixed||!/(?:teilzeit|part[ -]?time)/i.test(job.title))&&
    !/(?:praktik|internship|\bintern\b|werkstudent|working[ -]?student|trainee|ausbildung|duales studium|freelan|studentische|minijob|sales development|crm[ -](?:developer|administrator|architect|entwickl))/i.test(job.title);
}

export function normalizeJob(raw, source, now = new Date().toISOString()) {
  if(raw.corporate_entity){
    const entities=source.detail_template==='porsche-de'?['porsche-ag','porsche-leipzig']:
      source.detail_template==='industrial-groups'?['liebherr-native','liebherr-electronics','liebherr-ochsenhausen','liebherr-ehingen','liebherr-rostock']:
      source.detail_template==='daimler-truck-de'?['daimler-truck','daimler-buses']:[];
    if(source.ats!=='native-approved'||source.company_id!==entities[0]||!entities.includes(raw.corporate_entity))
      throw new Error('Ungeprüfte Konzerngesellschaft');
    source={...source,company_id:raw.corporate_entity};
  }
  if(raw.verified_agency){
    const ajaska=source.detail_template==='agency-south'&&source.company_id==='ajaska';
    if((source.detail_template!=='fischerappelt-group'&&!ajaska)||!Object.hasOwn(source.agency_companies||{},raw.verified_agency))
      throw new Error('Ungeprüfte Agenturzuordnung');
    source={...source,company_id:source.agency_companies[raw.verified_agency]};
  }
  if(raw.verified_retail_employer){
    if(source.detail_template!=='rewe-marketing'||!Object.hasOwn(source.retail_companies,raw.verified_retail_employer))
      throw new Error('Ungeprüfte Handelsgesellschaft');
    source={...source,company_id:source.retail_companies[raw.verified_retail_employer]};
  }
  if(raw.verified_publisher){
    const company_id=source.publisher_companies?.[raw.verified_publisher];
    if(source.detail_template!=='bonnier-publishers'||!company_id)throw new Error('Ungeprüfte Verlagszuordnung');
    source={...source,company_id};
  }
  if (!raw.id || !plain(raw.title) || !httpUrl(raw.url) || !httpUrl(raw.apply_url || raw.url)) throw new Error('Job-Pflichtfelder/URL ungültig');
  const title = plain(raw.title), description = plain(raw.description), classification = classify(title, description);
  const partner=source.multi_employer||source.ats==='arbeitnow-api'||source.detail_template==='innovationsregion',partnerLabel=source.partner_label||'Arbeitnow',partnerHome=source.partner_home||'https://www.arbeitnow.com/';
  const located=(raw.locations||[]).map(value=>{
    const row=typeof value==='string'?{label:value}:value;
    const evidence=source.location_evidence?.find(e=>(!e.job_id||e.job_id===String(raw.id))&&keyText(e.label)===keyText(row.label||'')&&e.country==='DE'&&e.verified_at&&httpUrl(e.evidence_url));
    return evidence&&!row.country?{...row,country:evidence.country,city:evidence.city||row.city,region:evidence.region||row.region}:row;
  });
  const locationRows = locations(located);
  const remoteEvidence=explicitGermanRemote(title,description);
  const eligible = [...new Set((raw.eligible_countries || []).filter(c=>c === 'DE'))];
  const remote = ['Remote','Hybrid','Vor Ort'].includes(raw.remote_type) ? raw.remote_type : remoteEvidence?'Remote':null;
  if(remoteEvidence&&!eligible.includes('DE'))eligible.push('DE');
  // An ATS Germany address explicitly scopes a remote job to Germany, not to its headquarters.
  if (remote === 'Remote' && locationRows.some(l=>l.country==='DE') && !eligible.includes('DE')) eligible.push('DE');
  const skillEvidence = extractSkills(title, description);
  const id = `${source.id}:${raw.id}`;
  const section=source.allow_source_sections&&/^[a-zA-Z][\w-]{0,100}$/.test(raw.section_id||'')&&new URL(raw.url).hash==='#'+raw.section_id?raw.section_id:null;
  // Reviewed CMS records can share one real URL without invented URL fragments.
  const inline=source.ats==='employer-native'&&source.detail_template==='hammer-inline'&&source.inline_positions?.[raw.inline_id]?.title===title&&canonicalJobUrl(raw.url)===canonicalJobUrl(source.board_url)?raw.inline_id:null;
  const job = {
    id, source_job_id:String(raw.id), company_id:source.company_id, source_id:source.id,
    ...(partner?{source_type:'partner-feed',source_label:partnerLabel,source_home:partnerHome}:{}),
    ...(raw.position_id?{source_position_id:String(raw.position_id)}:{}),
    ...(section?{source_section:section}:{}),
    ...(inline?{source_inline_id:inline}:{}),
    title, slug:`${slugify(title)}-${hash(id).slice(0,10)}`, category:classification.category,focus:categories.find(c=>c.id===classification.category)?.broader?'broader':'specialist',
    tags:skillEvidence.map(s=>s.tag).sort(), skill_evidence:skillEvidence,
    seniority:seniority(title), employment_type:raw.employment_type || null,
    experience:raw.experience || null, salary:raw.salary || null,
    locations:locationRows, remote_type:remote, eligible_countries:eligible,geography_evidence:remoteEvidence,
    language:['de','en'].includes(raw.language) ? raw.language : detectLanguage(description),
    description_or_summary:null, description_kind:'own_summary', description_reuse_allowed:false,
    source_url:canonicalJobUrl(raw.url)+(section?'#'+section:''), apply_url:httpUrl(raw.apply_url || raw.url),
    date_posted:isoDate(raw.date_posted), valid_through:isoDate(raw.valid_through),
    first_seen:now, last_seen:now, status:'active', missing_count:0,
    classification, content_hash:null
  };
  const label = locationRows.map(l=>l.city||l.region||'Deutschland').join(', ');
  // Original, factual summary; source descriptions are processed transiently, never republished by default.
  job.description_or_summary = `${title}. ${label ? `Angegebener Standort: ${label}. ` : ''}${remote ? `Arbeitsmodell laut Quelle: ${remote}. ` : ''}Aufgaben, Anforderungen und Bewerbungsbedingungen stehen ${partner&&source.ats!=='yubhub-api'?`in der verlinkten Anzeige bei ${partnerLabel}`:'in der Originalanzeige des Arbeitgebers'}.`;
  if (raw.description_reuse_allowed === true && source.reuse === 'full-description') {
    job.description_or_summary = description; job.description_kind='authorized_description'; job.description_reuse_allowed=true;
  }
  if (raw.closed || (job.valid_through && job.valid_through < now)) job.status='closed';
  if (!germanyEligible(job)) job.classification = {...classification,decision:'reject',reasons:[...classification.reasons,'Beschäftigung in Deutschland nicht belegt']};
  if(source.withheld_job_ids?.includes(String(raw.id)))job.classification={...job.classification,decision:'review',reasons:[...job.classification.reasons,source.withheld_job_reasons?.[String(raw.id)]||'Widersprüchliche Statusangabe auf offizieller Karriereseite; manuelle Prüfung erforderlich']};
  if(raw.needs_detail_review===true)job.classification={...job.classification,decision:'review',
    reasons:['Stellenkarte mit möglichem Marketingbezug. Aufgaben, Arbeitsort und Bewerbungsstatus vor Veröffentlichung prüfen.']};
  if(source.focus_fulltime&&!matchesFullTimeScope(job))job.classification={...job.classification,
    decision:'reject',reasons:[...job.classification.reasons,'Außerhalb des Vollzeit-Schwerpunkts für Performance, Growth und CRM']};
  job.content_hash = hash(publicContent(job));
  return job;
}
function detectLanguage(text) {
  if (/\b(?:deine|dein|du|dich|aufgaben|anforderungen|bewerbung|wir suchen)\b/i.test(text)) return 'de';
  if (/\b(?:your|you|responsibilities|requirements|we are|apply)\b/i.test(text)) return 'en';
  return null;
}
export function publicContent(job) {
  const {first_seen,last_seen,missing_count,content_hash,...content}=job;
  return content;
}
// Germany-wide remote roles can arrive with an empty location list in one
// feed and just a country in another. Never discard an actual city or region.
function remoteGermany(job) {
  return job.remote_type==='Remote'&&job.eligible_countries?.length===1&&job.eligible_countries[0]==='DE'&&
    job.locations.every(l=>l.country==='DE'&&!l.city&&!l.region);
}
function sourceOrder(job) {
  if(job.source_type!=='partner-feed')return 0;
  return remoteGermany(job)&&!job.locations.length?2:1;
}
export function dedupeJobs(jobs) {
  const accepted=[], ids=new Map(), urls=new Map(), signatures=new Map(),positions=new Map(),directByTitle=new Map();
  for (const job of [...jobs].sort((a,b)=>sourceOrder(a)-sourceOrder(b)||a.id.localeCompare(b.id))) {
    const url = canonicalJobUrl(job.source_url)+(job.source_section?'#'+job.source_section:'')+(job.source_inline_id?'|inline:'+job.source_inline_id:'');
    const title=keyText(job.title).replace(/\((?:[mfwadx]\s*[/|]\s*){1,2}[mfwadx]\)|\(all genders\)/g,'')
      .replace(/\bmanager[:*]in\b/g,'manager');
    const role=[job.company_id,title.replace(/[^a-z0-9]/g,'')].join('|');
    const signature = remoteGermany(job)?role+'|remote-DE':
      [role,JSON.stringify(job.locations),job.locations.length?'':JSON.stringify(job.eligible_countries)].join('|');
    // Partner feeds may list just the first city of a multi-site opening.
    // Keep distinct direct postings, and never merge on country or region alone.
    if(job.source_type==='partner-feed'&&job.locations.length&&directByTitle.get(role)?.some(direct=>
      job.locations.every(l=>l.city&&direct.locations.some(d=>d.city===l.city&&d.country===l.country&&d.region===l.region))
    ))continue;
    const position=job.source_position_id?`${job.source_id}:${job.source_position_id}`:null;
    const samePosition=position&&positions.get(position);
    if(samePosition){
      // An ATS job can have several current location/language postings. Count
      // the verified underlying opening once and preserve its listed locations.
      samePosition.locations=[...new Map([...samePosition.locations,...job.locations].map(l=>[`${l.country}|${l.city}|${l.region}`,l])).values()].sort((a,b)=>(a.city||a.region||'').localeCompare(b.city||b.region||''));
      samePosition.alternate_titles=[...new Set([...(samePosition.alternate_titles||[]),job.title])].filter(t=>t!==samePosition.title);
      if(samePosition.remote_type!==job.remote_type)samePosition.remote_type=null;
      urls.set(url,samePosition);signatures.set(signature,samePosition);
      continue;
    }
    const existing = ids.get(job.id)||urls.get(url)||signatures.get(signature);
    if (existing) {if(position)positions.set(position,existing);continue;}
    const copy={...job,locations:[...job.locations]};
    if(job.source_type!=='partner-feed'){
      if(!directByTitle.has(role))directByTitle.set(role,[]);
      directByTitle.get(role).push(copy);
    }
    accepted.push(copy); ids.set(job.id,copy); urls.set(url,copy); signatures.set(signature,copy);if(position)positions.set(position,copy);
  }
  return accepted;
}
export function effectiveStatus(job, now = new Date().toISOString()) {
  if (job.status === 'closed' || (job.valid_through && job.valid_through < now)) return 'closed';
  return Date.parse(now)-Date.parse(job.last_seen) > 10*86400000 ? 'stale' : job.status;
}
export const activeJobs = (jobs,now) => dedupeJobs(jobs.filter(j=>effectiveStatus(j,now)==='active' && j.classification.decision==='publish'));
