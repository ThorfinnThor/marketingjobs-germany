// Adapted from the reference adapter without description-based country inference
// or the incorrect updated_at -> date_posted fallback.
export function parseGreenhouse(payload) {
  if(!Array.isArray(payload.jobs)||!Number.isInteger(payload.meta?.total)||payload.meta.total!==payload.jobs.length)throw new Error('Unvollständiges Greenhouse-Board');
  return payload.jobs.map(job=>{
    if(!job.id||!job.title||!job.absolute_url)throw new Error('Greenhouse-Position ohne Pflichtangaben');
    return {id:String(job.id),position_id:job.internal_job_id==null?null:String(job.internal_job_id),title:job.title,description:job.content||'',locations:[{label:job.location?.name||''}],
      date_posted:job.first_published||null,valid_through:job.application_deadline||null,url:job.absolute_url,apply_url:job.absolute_url,
      ...(/werkstudent|working[ -]?student/i.test(job.title)&&!/praktikum|internship|\bintern\b/i.test(job.title)?{employment_type:'Werkstudent'}:{}),
      remote_type:/^remote\b|\bremote$/i.test(job.location?.name||'')?'Remote':/\bhybrid\b/i.test(job.location?.name||'')?'Hybrid':null,eligible_countries:[]};
  });
}
