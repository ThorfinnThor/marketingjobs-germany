import { plain } from '../../lib/safe.js';
// Only the observed Personio career-page template. Never follow arbitrary links.
export function parsePersonioBoard(html,source) {
  const counts=[...html.matchAll(/<span\b[^>]*class="[^"]*jobsGroupCount[^"]*"[^>]*>(\d+)<\/span>/gi)].map(m=>+m[1]);
  const jobs=[...html.matchAll(/<a\b[^>]*class="[^"]*job-box[^"]*"[^>]*href="(\/job\/[\w-]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(([,path,block])=>{
    const title=plain(block.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]);
    if(!title)throw new Error('Personio-HTML ohne Jobtitel');
    return {id:path.split('/').at(-1),title,url:new URL(path,source.board_url).href,description:'',locations:[]};
  });
  if(!counts.length||counts.reduce((a,b)=>a+b,0)!==jobs.length||new Set(jobs.map(j=>j.id)).size!==jobs.length)throw new Error('Personio-HTML unvollständig/Template oder Pagination geändert');
  return jobs;
}
export function parsePersonioDetail(html,raw) {
  const blocks=[...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const records=blocks.flatMap(([,text])=>{const v=JSON.parse(text);return Array.isArray(v)?v:v['@graph']||[v];});
  const job=records.find(j=>j['@type']==='JobPosting');
  if(!job?.title||!job.description)throw new Error('Personio-Detail ohne JobPosting-Inhalt');
  if(plain(job.title)!==raw.title)throw new Error('Titelkonflikt Personio-Board/Detail');
  const locations=(Array.isArray(job.jobLocation)?job.jobLocation:[job.jobLocation]).filter(Boolean).map(l=>({label:l.address?.addressLocality,city:l.address?.addressLocality,region:l.address?.addressRegion,country:typeof l.address?.addressCountry==='string'?l.address.addressCountry:l.address?.addressCountry?.name}));
  const eligible=(Array.isArray(job.applicantLocationRequirements)?job.applicantLocationRequirements:[job.applicantLocationRequirements]).filter(Boolean).some(l=>/^(de|deu|germany|deutschland)$/i.test(l.name||''));
  return {...raw,title:plain(job.title),description:job.description,locations,remote_type:job.jobLocationType==='TELECOMMUTE'?'Remote':null,eligible_countries:eligible?['DE']:[],
    date_posted:job.datePosted||null,valid_through:job.validThrough||null,employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit',INTERN:'Praktikum',CONTRACTOR:'Freelance'})[job.employmentType]||null};
}
