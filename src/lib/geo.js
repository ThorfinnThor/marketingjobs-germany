import { keyText } from './safe.js';
import municipalData from './municipalities.json' with {type:'json'};

const municipalities=new Map();
for(const [officialName,region] of municipalData.municipalities){
  // Administrative suffixes are not part of the workplace's city name.
  const name=officialName.replace(/, (?:GKSt|St|Kreisstadt)$/,'');
  const key=keyText(name),previous=municipalities.get(key);
  municipalities.set(key,{name,region:previous&&previous.region!==region?null:region});
}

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
  ['Chemnitz','Sachsen',12.922,50.827,['chemnitz']], ['Kassel','Hessen',9.479,51.313,['kassel']],
  ['Flensburg','Schleswig-Holstein',9.437,54.793,['flensburg']], ['Oldenburg','Niedersachsen',8.214,53.143,['oldenburg']],
  ['Göttingen','Niedersachsen',9.935,51.534,['gottingen','goettingen']], ['Würzburg','Bayern',9.953,49.792,['wurzburg','wuerzburg']],
  ['Ansbach','Bayern',10.572,49.3,['ansbach']], ['Herrenberg','Baden-Württemberg',8.869,48.596,['herrenberg']],
  ['Jena','Thüringen',11.589,50.928,['jena']], ['Koblenz','Rheinland-Pfalz',7.588,50.357,['koblenz']],
  ['Kempten','Bayern',10.313,47.727,['kempten']], ['Wuppertal','Nordrhein-Westfalen',7.15,51.256,['wuppertal']],
  ['Braunschweig','Niedersachsen',10.527,52.269,['braunschweig','brunswick']], ['Duisburg','Nordrhein-Westfalen',6.763,51.434,['duisburg']],
  ['Dreieich','Hessen',8.697,50.018,['dreieich']], ['Offenbach','Hessen',8.766,50.096,['offenbach']],
  ['Erlangen','Bayern',11.005,49.589,['erlangen']], ['Fürth','Bayern',10.988,49.477,['furth','fuerth']],
  ['Bergisch Gladbach','Nordrhein-Westfalen',7.133,50.993,['bergisch gladbach']], ['Krefeld','Nordrhein-Westfalen',6.565,51.331,['krefeld']],
  ['Ulm','Baden-Württemberg',9.988,48.401,['ulm']], ['Heilbronn','Baden-Württemberg',9.218,49.142,['heilbronn']],
  ['Bayreuth','Bayern',11.578,49.948,['bayreuth']], ['Wunstorf','Niedersachsen',9.427,52.428,['wunstorf']],
  ['Vellmar','Hessen',9.464,51.359,['vellmar']], ['Uslar','Niedersachsen',9.635,51.658,['uslar']],
  ['Achim','Niedersachsen',null,null,['achim']]
].map(([name,region,lon,lat,aliases])=>({name,region,lon,lat,aliases}));

const regions = [...new Set(cities.map(c=>c.region))];
export const project = (lon,lat) => ({x:+((lon-5.5)*38).toFixed(1),y:+((55.1-lat)*65).toFixed(1)});
export function explicitGermanRemote(title,description) {
  const text=String(title||'')+'\n'+String(description||'');
  const pattern=/(?:remote|remotely|home.office)[^\n.;]{0,45}(?:innerhalb (?:von )?deutschlands|within germany|from germany|in germany|in deutschland|in DE\b)|(?:100\s*%|vollständig|fully)\s*remote[^\n.;]{0,60}\b(?:deutschland|germany)\b/ig;
  let hit;while((hit=pattern.exec(text))){const context=text.slice(Math.max(0,hit.index-60),hit.index+hit[0].length+60).split(/[\n.;]/).filter(part=>part.includes(hit[0])).join(' ');if(!/not available|not eligible|not allowed|cannot|can't|can’t|not be|excluding|nicht möglich|nicht erlaubt|nicht remote|kein remote/i.test(context))return hit[0];}
  return null;
}
export function locations(raw) {
  const values = (raw || []).map(v => typeof v === 'string' ? {label:v} : v).filter(Boolean);
  const found = [];
  for (const rawValue of values) {
    // International ATS feeds can send English state names with German cities.
    const value=/^Bavaria$/i.test(rawValue.region)?{...rawValue,region:'Bayern'}:rawValue;
    const text = keyText([value.label,value.city].filter(Boolean).join(' ')).replace(/\(bei [^)]*\)/g,'');
    const country = value.country ? (/^(de|deu|germany|deutschland)$/i.test(value.country) ? 'DE' : value.country) : null;
    if(!country && /\b(?:united states|usa|new hampshire|united kingdom|australia|canada|switzerland|schweiz|france|frankreich|netherlands|nederland|niederlande|austria|osterreich)\b/.test(text) && !/\b(?:germany|deutschland)\b/.test(text))continue;
    const exact=keyText(value.city||value.label||'').trim(),municipality=municipalities.get(exact);
    // An exact municipality wins over a substring: Neu-Ulm is not Ulm,
    // Frankfurt (Oder) is not Frankfurt am Main. Preserve unknown coordinates.
    if(municipality&&!cities.some(c=>c.aliases.includes(exact))&&(!country||country==='DE')){
      found.push({city:municipality.name,region:value.region||municipality.region,country:'DE',lon:null,lat:null});continue;
    }
    const hits = cities.filter(c => c.aliases.some(a => new RegExp(`(?:^|[^a-z])${a}(?:$|[^a-z])`).test(text)));
    for (const c of hits) if (!country || country === 'DE') found.push({city:c.name,region:c.region,country:'DE',lon:c.lon,lat:c.lat});
    if(!hits.length&&municipality&&(!country||country==='DE')){found.push({city:municipality.name,region:municipality.region,country:'DE',lon:null,lat:null});continue;}
    if (!hits.length && (country === 'DE' || /\b(germany|deutschland)\b/.test(text))) found.push({city:value.city || null,region:value.region || null,country:'DE',lon:null,lat:null});
    if (!hits.length && !country) for (const region of regions) if (text === keyText(region)) found.push({city:null,region,country:'DE',lon:null,lat:null});
  }
  return [...new Map(found.map(l=>[`${l.city}|${l.region}|${l.country}`,l])).values()].sort((a,b)=>(a.city||a.region||'').localeCompare(b.city||b.region||''));
}
export function germanyEligible(job) {
  if (job.remote_type === 'Remote') return job.eligible_countries?.includes('DE') === true;
  return job.locations.some(l=>l.country === 'DE') || job.eligible_countries?.includes('DE') === true;
}
