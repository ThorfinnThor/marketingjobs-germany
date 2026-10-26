export function stats(jobs) {
  const count=fn=>Object.entries(jobs.reduce((out,j)=>{for(const k of new Set(fn(j).filter(Boolean))) out[k]=(out[k]||0)+1;return out;},{})).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  return {total:jobs.length,companies:new Set(jobs.map(j=>j.company_id)).size,cities:count(j=>j.remote_type==='Remote'?[]:j.locations.map(l=>l.city)),roles:count(j=>[j.category]),remote:jobs.filter(j=>j.remote_type==='Remote').length};
}
