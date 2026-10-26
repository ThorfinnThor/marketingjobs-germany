// Shared by build-time tests and the browser. No Node dependencies.
export function matches(job,params) {
  const fold=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const fields={role:[job.category],city:job.locations.map(l=>l.city),region:job.locations.map(l=>l.region),remote:[job.remote_type],seniority:[job.seniority],employment:[job.employment_type],language:[job.language],employer:[job.employer_type],skill:job.tags};
  for(const [key,values] of Object.entries(fields)) {
    const selected=params.getAll(key).filter(Boolean);
    if(selected.length && !selected.some(v=>values.includes(v))) return false;
  }
  const terms=fold(params.get('q')).trim().split(/\s+/).filter(Boolean);
  const haystack=fold([job.title,job.company,...job.tags,...job.locations.map(l=>[l.city,l.region].filter(Boolean).join(' '))].join(' '));
  return terms.every(t=>haystack.includes(t));
}
