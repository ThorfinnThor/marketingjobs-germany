import { hash, plain, canonicalJobUrl, httpUrl, slugify, isoDate, keyText } from './safe.js';
import { classify, extractSkills, seniority } from './taxonomy.js';
import { locations, germanyEligible, explicitGermanRemote } from './geo.js';

export function normalizeJob(raw, source, now = new Date().toISOString()) {
  if (!raw.id || !plain(raw.title) || !httpUrl(raw.url) || !httpUrl(raw.apply_url || raw.url)) throw new Error('Job-Pflichtfelder/URL ungültig');
  const title = plain(raw.title), description = plain(raw.description), classification = classify(title, description);
  const located=(raw.locations||[]).map(value=>{
    const row=typeof value==='string'?{label:value}:value;
    const evidence=source.location_evidence?.find(e=>keyText(e.label)===keyText(row.label||'')&&e.country==='DE'&&e.verified_at&&httpUrl(e.evidence_url));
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
  const job = {
    id, source_job_id:String(raw.id), company_id:source.company_id, source_id:source.id,
    title, slug:`${slugify(title)}-${hash(id).slice(0,10)}`, category:classification.category,
    tags:skillEvidence.map(s=>s.tag).sort(), skill_evidence:skillEvidence,
    seniority:seniority(title), employment_type:raw.employment_type || null,
    experience:raw.experience || null, salary:raw.salary || null,
    locations:locationRows, remote_type:remote, eligible_countries:eligible,geography_evidence:remoteEvidence,
    language:['de','en'].includes(raw.language) ? raw.language : detectLanguage(description),
    description_or_summary:null, description_kind:'own_summary', description_reuse_allowed:false,
    source_url:canonicalJobUrl(raw.url), apply_url:httpUrl(raw.apply_url || raw.url),
    date_posted:isoDate(raw.date_posted), valid_through:isoDate(raw.valid_through),
    first_seen:now, last_seen:now, status:'active', missing_count:0,
    classification, content_hash:null
  };
  const label = locationRows.map(l=>l.city||l.region||'Deutschland').join(', ');
  // Original, factual summary; source descriptions are processed transiently, never republished by default.
  job.description_or_summary = `${title}. ${label ? `Angegebener Standort: ${label}. ` : ''}${remote ? `Arbeitsmodell laut Quelle: ${remote}. ` : ''}Aufgaben, Anforderungen und Bewerbungsbedingungen stehen in der Originalanzeige des Arbeitgebers.`;
  if (raw.description_reuse_allowed === true && source.reuse === 'full-description') {
    job.description_or_summary = description; job.description_kind='authorized_description'; job.description_reuse_allowed=true;
  }
  if (raw.closed || (job.valid_through && job.valid_through < now)) job.status='closed';
  if (!germanyEligible(job)) job.classification = {...classification,decision:'reject',reasons:[...classification.reasons,'Beschäftigung in Deutschland nicht belegt']};
  if(source.withheld_job_ids?.includes(String(raw.id)))job.classification={...job.classification,decision:'review',reasons:[...job.classification.reasons,'Widersprüchliche Statusangabe auf offizieller Karriereseite; manuelle Prüfung erforderlich']};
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
export function dedupeJobs(jobs) {
  const accepted=[], ids=new Map(), urls=new Map(), signatures=new Map();
  for (const job of [...jobs].sort((a,b)=>a.id.localeCompare(b.id))) {
    const url = canonicalJobUrl(job.source_url);
    const title=keyText(job.title).replace(/\((?:[mfwad]\s*[/|]\s*){1,2}[mfwad]\)|\(all genders\)/g,'');
    const signature = [job.company_id,title.replace(/[^a-z0-9]/g,''),JSON.stringify(job.locations),job.remote_type,JSON.stringify(job.eligible_countries)].join('|');
    const existing = ids.get(job.id)||urls.get(url)||signatures.get(signature);
    if (existing) continue;
    accepted.push(job); ids.set(job.id,job); urls.set(url,job); signatures.set(signature,job);
  }
  return accepted;
}
export function effectiveStatus(job, now = new Date().toISOString()) {
  if (job.status === 'closed' || (job.valid_through && job.valid_through < now)) return 'closed';
  return Date.parse(now)-Date.parse(job.last_seen) > 10*86400000 ? 'stale' : job.status;
}
export const activeJobs = (jobs,now) => dedupeJobs(jobs).filter(j=>effectiveStatus(j,now)==='active' && j.classification.decision==='publish');
