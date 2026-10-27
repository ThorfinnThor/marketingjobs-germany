import {plain,canonicalJobUrl} from '../../lib/safe.js';

// Only the verified Smarketer Group board: its server-rendered complete array
// and independently visible vacancy count. Never execute embedded page scripts.
export function parseSmarketerBoard(html,source) {
  const match=html.match(/this\.jobs\s*=\s*(\[[\s\S]*?\]);/);
  const counts=[...html.matchAll(/(\d+)\s+offene Jobs/gi)].map(m=>Number(m[1]));
  if(!match||!counts.length)throw new Error('Smarketer-Board: unbekanntes Template');
  const rows=JSON.parse(match[1]);
  if(!Array.isArray(rows)||counts.some(n=>n!==rows.length))throw new Error('Smarketer-Board unvollständig');
  const jobs=rows.map(row=>{
    const url=new URL(row.link),base=new URL(source.board_url);
    if(url.origin!==base.origin||!url.pathname.startsWith('/de/karriere/jobs/')||url.pathname===base.pathname||!plain(row.title))throw new Error('Ungültige Smarketer-Stellenreferenz');
    return {id:url.pathname.split('/').filter(Boolean).at(-1),title:plain(row.title),url:url.href,description:'',locations:[{label:row.location}],remote_type:/remote/i.test(row.location)?'Remote':null,employment_type:null};
  });
  if(new Set(jobs.map(j=>j.id)).size!==jobs.length)throw new Error('Doppelte Smarketer-Stellenreferenz');
  return jobs;
}

export function parseSmarketerDetail(html,raw) {
  const records=[...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].flatMap(([,body])=>{const v=JSON.parse(body);return Array.isArray(v)?v:v['@graph']||[v];});
  const job=records.find(j=>j['@type']==='JobPosting');
  if(!job?.description||plain(job.title).replace(/\s*\| Smarketer Group$/,'')!==raw.title)throw new Error('Smarketer-Detail: fehlender Inhalt/Titelkonflikt');
  const page=job.mainEntityOfPage?.['@id'];
  if(!page||canonicalJobUrl(page.split('#')[0])!==canonicalJobUrl(raw.url))throw new Error('Smarketer-Detail: URL-Konflikt');
  // Board location remains authoritative; do not move remote roles to the
  // organization address in the JSON-LD (some entries use a company as city).
  return {...raw,description:job.description,date_posted:job.datePosted||null,valid_through:job.validThrough||null,
    employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit',INTERN:'Praktikum',CONTRACTOR:'Freelance'})[job.employmentType]||null,
    eligible_countries:[],remote_type:raw.remote_type||null};
}
