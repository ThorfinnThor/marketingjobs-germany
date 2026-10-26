import { keyText } from './safe.js';

// Small local gazetteer; canonical aliases follow the reference atlas.
export const cities = [
  ['Berlin','Berlin',13.405,52.52,['berlin']], ['Hamburg','Hamburg',9.994,53.551,['hamburg']],
  ['München','Bayern',11.582,48.135,['munich','muenchen','munchen']], ['Köln','Nordrhein-Westfalen',6.96,50.938,['cologne','koeln','koln']],
  ['Düsseldorf','Nordrhein-Westfalen',6.774,51.227,['dusseldorf','duesseldorf']], ['Frankfurt am Main','Hessen',8.682,50.11,['frankfurt am main','frankfurt']],
  ['Stuttgart','Baden-Württemberg',9.183,48.776,['stuttgart']], ['Leipzig','Sachsen',12.374,51.34,['leipzig']],
  ['Dresden','Sachsen',13.737,51.05,['dresden']], ['Hannover','Niedersachsen',9.732,52.375,['hannover','hanover']],
  ['Bremen','Bremen',8.802,53.079,['bremen']], ['Nürnberg','Bayern',11.077,49.452,['nuremberg','nuernberg','nurnberg']],
  ['Bonn','Nordrhein-Westfalen',7.098,50.737,['bonn']], ['Essen','Nordrhein-Westfalen',7.012,51.456,['essen']],
  ['Dortmund','Nordrhein-Westfalen',7.465,51.514,['dortmund']], ['Münster','Nordrhein-Westfalen',7.626,51.96,['muenster','munster']],
  ['Karlsruhe','Baden-Württemberg',8.404,49.007,['karlsruhe']], ['Freiburg','Baden-Württemberg',7.842,47.999,['freiburg']],
  ['Heidelberg','Baden-Württemberg',8.692,49.399,['heidelberg']], ['Mannheim','Baden-Württemberg',8.467,49.488,['mannheim']],
  ['Mainz','Rheinland-Pfalz',8.247,49.992,['mainz']], ['Wiesbaden','Hessen',8.24,50.079,['wiesbaden']],
  ['Augsburg','Bayern',10.899,48.37,['augsburg']], ['Potsdam','Brandenburg',13.064,52.391,['potsdam']],
  ['Bielefeld','Nordrhein-Westfalen',8.532,52.03,['bielefeld']], ['Aachen','Nordrhein-Westfalen',6.084,50.776,['aachen']],
  ['Osnabrück','Niedersachsen',8.047,52.28,['osnabruck','osnabrueck']], ['Kiel','Schleswig-Holstein',10.122,54.323,['kiel']],
  ['Lübeck','Schleswig-Holstein',10.687,53.866,['lubeck','luebeck']], ['Rostock','Mecklenburg-Vorpommern',12.099,54.092,['rostock']],
  ['Saarbrücken','Saarland',6.997,49.24,['saarbrucken','saarbruecken']], ['Erfurt','Thüringen',11.029,50.978,['erfurt']],
  ['Magdeburg','Sachsen-Anhalt',11.628,52.12,['magdeburg']], ['Darmstadt','Hessen',8.652,49.872,['darmstadt']],
  ['Regensburg','Bayern',12.102,49.014,['regensburg']], ['Bochum','Nordrhein-Westfalen',7.216,51.481,['bochum']],
  ['Chemnitz','Sachsen',12.922,50.827,['chemnitz']], ['Kassel','Hessen',9.479,51.313,['kassel']]
].map(([name,region,lon,lat,aliases])=>({name,region,lon,lat,aliases}));

const regions = [...new Set(cities.map(c=>c.region))];
export const project = (lon,lat) => ({x:+((lon-5.5)*38).toFixed(1),y:+((55.1-lat)*65).toFixed(1)});
export function locations(raw) {
  const values = (raw || []).map(v => typeof v === 'string' ? {label:v} : v).filter(Boolean);
  const found = [];
  for (const value of values) {
    const text = keyText(value.label || value.city || '');
    const country = value.country ? (/^(de|deu|germany|deutschland)$/i.test(value.country) ? 'DE' : value.country) : null;
    const hits = cities.filter(c => c.aliases.some(a => new RegExp(`(?:^|[^a-z])${a}(?:$|[^a-z])`).test(text)));
    for (const c of hits) if (!country || country === 'DE') found.push({city:c.name,region:c.region,country:'DE',lon:c.lon,lat:c.lat});
    if (!hits.length && (country === 'DE' || /\b(germany|deutschland)\b/.test(text))) found.push({city:value.city || null,region:value.region || null,country:'DE',lon:null,lat:null});
    if (!hits.length && !country) for (const region of regions) if (text === keyText(region)) found.push({city:null,region,country:'DE',lon:null,lat:null});
  }
  return [...new Map(found.map(l=>[`${l.city}|${l.region}|${l.country}`,l])).values()].sort((a,b)=>(a.city||a.region||'').localeCompare(b.city||b.region||''));
}
export function germanyEligible(job) {
  if (job.remote_type === 'Remote') return job.eligible_countries?.includes('DE') === true;
  return job.locations.some(l=>l.country === 'DE') || job.eligible_countries?.includes('DE') === true;
}
