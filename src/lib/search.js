// Shared by build-time tests and the browser. No Node dependencies.
import { fold,queryUnits } from './skills.js';
export function matches(job,params) {
  const fields={focus:[job.focus||'specialist'],role:[job.category],city:job.locations.map(l=>l.city),region:job.locations.map(l=>l.region),remote:[job.remote_type],seniority:[job.seniority],employment:[job.employment_type],language:[job.language],employer:[job.employer_type],skill:job.tags};
  if(job.locations.some(l=>l.country==='DE'&&['Baden-Württemberg','Bayern'].includes(l.region)))fields.region.push('Süddeutschland');
  for(const [key,values] of Object.entries(fields)) {
    const selected=params.getAll(key).filter(Boolean);
    if(selected.length && !(key==='skill'?selected.every(v=>values.includes(v)):selected.some(v=>values.includes(v)))) return false;
  }
  const {skills,terms}=queryUnits(params.get('q'));
  const haystack=fold([job.title,...(job.alternate_titles||[]),job.company,...job.tags,...job.locations.map(l=>[l.city,l.region].filter(Boolean).join(' '))].join(' '));
  return skills.every(skill=>job.tags.includes(skill))&&terms.every(t=>haystack.includes(t));
}
