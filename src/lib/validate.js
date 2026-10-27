import { httpUrl } from './safe.js';
import { germanyEligible } from './geo.js';
import { categories } from './taxonomy.js';

export function validateData({jobs,sources,companies,state={},review=[]}) {
  const assert=(value,message)=>{if(!value)throw new Error(message);};
  for(const [label,rows] of Object.entries({jobs,sources,companies,review})) {
    assert(Array.isArray(rows),`${label}: Array erwartet`);
    assert(new Set(rows.map(j=>j.id)).size===rows.length,`${label}: doppelte IDs`);
  }
  const sourceIds=new Set(sources.map(s=>s.id)),companyIds=new Set(companies.map(s=>s.id));
  const cats=new Set(categories.map(c=>c.id));
  for(const s of sources) {
    assert(companyIds.has(s.company_id),'Quelle ohne Firma');
    assert(['personio','personio-html','ashby','greenhouse','smarketer-html','recruitee','softgarden','havas-html','arbeitnow-api','vodafone-public','united-internet-html','hirschen-public','native-approved','jobicy-api'].includes(s.ats),'Nicht unterstützter aktiver Adapter');
    if(s.multi_employer)assert(s.partner_label&&httpUrl(s.partner_home),'Partnerquelle ohne Quellenangabe');
    assert(httpUrl(s.endpoint)&&s.allowed_hosts?.includes(new URL(s.endpoint).hostname),'Endpoint nicht freigegeben');
    if(s.enabled)assert(s.approval==='metadata-only-approved'&&s.official_link_verified&&s.endpoint_verified_at&&s.terms_reviewed_at,'Freigabe fehlt');
    if(s.location_evidence)assert(Array.isArray(s.location_evidence)&&s.location_evidence.every(e=>e.label&&e.country==='DE'&&e.verified_at&&httpUrl(e.evidence_url)&&s.allowed_hosts.includes(new URL(e.evidence_url).hostname)),'Standortkorrektur ohne konkreten offiziellen Quellenbeleg');
  }
  for(const j of [...jobs,...review]) {
    assert(sourceIds.has(j.source_id)&&companyIds.has(j.company_id),'Job ohne Registry-Bezug');
    assert(j.id&&j.title&&j.source_job_id&&/^[a-z0-9-]+-[a-f0-9]{10}$/.test(j.slug),'Job-Identität ungültig');
    assert(httpUrl(j.source_url)&&httpUrl(j.apply_url),'Bewerbungs-URL ungültig');
    assert(Array.isArray(j.locations)&&Array.isArray(j.tags),'Job-Arrays fehlen');
    assert(j.first_seen&&j.last_seen&&Number.isFinite(Date.parse(j.last_seen)),'Frische fehlt');
    assert(['active','closed','stale','review'].includes(j.status),'Jobstatus ungültig');
    assert(j.date_posted===null||Number.isFinite(Date.parse(j.date_posted)),'date_posted ungültig');
    assert(j.content_hash?.length===64&&Array.isArray(j.classification?.reasons),'Klassifikationsbeleg fehlt');
    if(j.classification.decision==='publish')assert(cats.has(j.category)&&germanyEligible(j),'Ungeeigneter veröffentlichter Job');
    assert(!j.tags.some(t=>!j.skill_evidence?.some(e=>e.tag===t&&e.evidence)),'Skill ohne Beleg');
    assert(!/Personio Demo-Daten|Fictional company/i.test(j.title+' '+j.description_or_summary),'Demo-Inhalt');
  }
  assert(state&&typeof state==='object','source-state ungültig');
  return {jobs:jobs.length,sources:sources.length,enabled:sources.filter(s=>s.enabled).length,review:review.length};
}
