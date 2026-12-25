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
  assert(new Set(sources.filter(s=>s.enabled).map(s=>s.endpoint)).size===sources.filter(s=>s.enabled).length,'Doppelter aktivierter Quellenendpoint');
  for(const s of sources) {
    assert(companyIds.has(s.company_id),'Quelle ohne Firma');
    if(s.reviewed_pdfs)assert(s.ats==='native-approved'&&s.reviewed_pdfs.length&&
      s.reviewed_pdfs.every(p=>(s.detail_template==='vfb-pdf'&&s.company_id==='vfb-stuttgart'&&/^https:\/\/www\.vfb\.de\/\?proxy=redaktion\/downloads\/verein\/jobs\/\d{4}\/[A-Za-z0-9_-]+\.pdf$/.test(p.url)||
      s.detail_template==='solidus-pdf'&&s.company_id==='solidus'&&p.location_evidence_url===p.url&&p.employment_type==='Vollzeit'&&
      /^https:\/\/www\.solidus\.info\/wp-content\/uploads\/\d{4}\/\d\d\/Stellenanzeige[-_][\w-]+\.pdf$/.test(p.url)||
      s.detail_template==='waldsee-pdf'&&s.company_id==='3d-model'&&p.location_evidence_url===p.url&&['Werkstudent','Praktikum'].includes(p.employment_type)&&
      /^https:\/\/www\.3d-model\.com\/wp-content\/uploads\/\d{4}\/\d\d\/Stellenausschreibung_[a-zA-Z0-9_-]+\.pdf$/.test(p.url))&&
      /^[a-f0-9]{64}$/.test(p.sha256)&&p.list_title&&p.title&&p.tasks&&p.reviewed_at&&httpUrl(p.location_evidence_url)),
      'Ungeprüfte PDF-Stellenbeschreibung');
    if(s.agency_companies)assert(s.ats==='native-approved'&&(s.detail_template==='fischerappelt-group'||
      s.detail_template==='agency-south'&&s.company_id==='ajaska')&&
      Object.entries(s.agency_companies).every(([name,id])=>companies.some(c=>c.id===id&&c.name===name)),
      'Ungültige Agenturzuordnung');
    if(s.retail_companies)assert(s.ats==='native-approved'&&s.detail_template==='rewe-marketing'&&s.company_id==='rewe-group'&&
      Object.entries(s.retail_companies).every(([name,id])=>companies.some(c=>c.id===id&&c.name===name)),
      'Ungültige Handelsgesellschaft');
    if(s.publisher_companies)assert(s.ats==='softgarden'&&s.detail_template==='bonnier-publishers'&&
      Object.entries(s.publisher_companies).every(([name,id])=>companies.some(c=>c.id===id&&c.name===name)),
      'Ungültige Verlagszuordnung');
    assert(['personio','personio-html','ashby','greenhouse','smarketer-html','recruitee','softgarden','havas-html','arbeitnow-api','yubhub-api','vodafone-public','united-internet-html','hirschen-public','native-approved','jobicy-api','regional-native','bite-public','employer-native','trade-industry','regional-commerce'].includes(s.ats),'Nicht unterstützter aktiver Adapter');
    if(s.inline_positions)assert(s.ats==='employer-native'&&s.detail_template==='hammer-inline'&&s.inline_position_evidence?.reviewed_at&&httpUrl(s.inline_position_evidence.url)&&Object.entries(s.inline_positions).every(([id,p])=>/^[A-Z0-9]{7}$/.test(id)&&p.title&&Array.isArray(p.cities)), 'Inline-Positionen ohne geprüfte CMS-Identität');
    if(s.allow_source_sections)assert(s.ats==='native-approved'&&(s.detail_template==='ulm-acquisition'&&s.company_id==='rossi-group'||s.detail_template==='karlsruhe-inline'&&s.company_id==='we-make-marketing'||s.detail_template==='langenau-inline'&&s.company_id==='lea-napierala'||s.detail_template==='alp-inline'&&s.company_id==='alpstuermer')||s.ats==='regional-native'&&s.detail_template==='unitex-accordion'||s.ats==='regional-commerce'&&['shopdirect-inline','fahrrad-inline','metzler-inline'].includes(s.detail_template),'Quellabschnitte nur für geprüftes Inline-Template');
    if(s.metadata_conflicts)assert(s.company_id==='unimess'&&s.detail_template==='unimess-native'&&Object.values(s.metadata_conflicts).every(v=>v.reviewed_at&&v.reason&&v.date_posted&&v.valid_through),'Metadatenkonflikt ohne konkrete Quellenprüfung');
    if(s.ats==='personio'&&s.role_sections)assert(s.role_section_evidence?.reviewed_at&&s.role_section_evidence.urls?.length&&s.role_section_evidence.urls.every(httpUrl)&&Object.values(s.role_sections).every(v=>v.tasks&&v.profile&&(!v.remote_type||v.remote_type==='Hybrid'&&v.hybrid_evidence||v.remote_type==='Remote'&&v.remote_evidence?.length>=20)),'Personio-Abschnitte ohne konkrete Prüfung');
    if(s.position_aliases)assert(['personio','ashby'].includes(s.ats)&&s.position_alias_evidence?.reviewed_at&&s.position_alias_evidence?.reason&&s.position_alias_evidence?.urls?.every(httpUrl),'Positionsaliase ohne Prüfbeleg');
    if(s.ats==='yubhub-api')assert(s.multi_employer&&s.partner_label==='Data by YubHub'&&s.partner_home==='https://yubhub.co','YubHub ohne Namensnennung');
    if(s.reviewed_deadlines)assert(s.ats==='yubhub-api'&&Object.entries(s.reviewed_deadlines).every(([id,d])=>
      /^job_[a-f0-9]{8}-[a-f0-9]{3}$/.test(id)&&httpUrl(d.url)&&Number.isFinite(Date.parse(d.reviewed_at))&&
      Number.isFinite(Date.parse(d.valid_through))&&d.reason),'Frist ohne geprüften Arbeitgeberbeleg');
    if(s.multi_employer)assert(s.partner_label&&httpUrl(s.partner_home),'Partnerquelle ohne Quellenangabe');
    assert(httpUrl(s.endpoint)&&s.allowed_hosts?.includes(new URL(s.endpoint).hostname),'Endpoint nicht freigegeben');
    if(s.enabled)assert(s.approval==='metadata-only-approved'&&s.official_link_verified&&s.endpoint_verified_at&&s.terms_reviewed_at,'Freigabe fehlt');
    if(s.location_evidence)assert(Array.isArray(s.location_evidence)&&s.location_evidence.every(e=>e.label&&e.country==='DE'&&e.verified_at&&httpUrl(e.evidence_url)&&s.allowed_hosts.includes(new URL(e.evidence_url).hostname)),'Standortkorrektur ohne konkreten offiziellen Quellenbeleg');
  }
  for(const j of [...jobs,...review]) {
    assert(sourceIds.has(j.source_id)&&companyIds.has(j.company_id),'Job ohne Registry-Bezug');
    assert(j.id&&j.title&&j.source_job_id&&/^[a-z0-9-]+-[a-f0-9]{10}$/.test(j.slug),'Job-Identität ungültig');
    assert(httpUrl(j.source_url)&&httpUrl(j.apply_url),'Bewerbungs-URL ungültig');
    if(j.source_inline_id){const s=sources.find(s=>s.id===j.source_id);assert(s?.inline_positions?.[j.source_inline_id]?.title===j.title&&j.source_url===s.board_url,'Ungeprüfte Inline-Stellenidentität');}
    if(j.source_section)assert(sources.find(s=>s.id===j.source_id)?.allow_source_sections&&/^[a-zA-Z][\w-]{0,100}$/.test(j.source_section)&&new URL(j.source_url).hash==='#'+j.source_section,'Ungeprüfter Quellabschnitt');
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
