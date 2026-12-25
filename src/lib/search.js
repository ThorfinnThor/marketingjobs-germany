// Shared by build-time tests and the browser. No Node dependencies.
import { fold,queryUnits } from './skills.js';
export const localRegion='Ulm, Stuttgart & Umgebung';
export const munichRegion='München & Umgebung';
export const munichCities=['München','Otterfing','Gräfelfing','Grünwald','Gilching','Sauerlach'];
export const inMunichRegion=job=>job.locations.some(l=>l.country==='DE'&&l.region==='Bayern'&&munichCities.includes(l.city));
// Explicit municipalities rather than an invented radius or employer HQ.
export const localCities=['Ulm','Neu-Ulm','Nersingen','Leipheim','Langenau','Günzburg','Ziemetshausen','Holzgünz','Burgau','Merklingen','Blaustein','Blaubeuren','Erbach','Vöhringen','Weißenhorn','Stuttgart','Esslingen am Neckar','Plochingen','Wernau','Ludwigsburg','Böblingen','Sindelfingen','Waiblingen','Schorndorf','Fellbach','Reutlingen','Tübingen','Kirchentellinsfurt','Weinstadt','Backnang','Leonberg','Filderstadt','Leinfelden-Echterdingen','Kornwestheim','Göppingen','Geislingen an der Steige','Winnenden','Ostfildern','Metzingen','Ehningen','Biberach an der Riß','Laupheim','Ochsenhausen','Warthausen','Schemmerhofen','Ummendorf','Ehingen (Donau)','Riedlingen','Bad Schussenried','Bad Waldsee','Bad Saulgau','Ertingen','Munderkingen'];
export const inLocalRegion=job=>job.locations.some(l=>l.country==='DE'&&localCities.includes(l.city)&&(!['Erbach','Ummendorf','Wernau'].includes(l.city)||l.region==='Baden-Württemberg')&&(l.city!=='Schorndorf'||l.region==='Baden-Württemberg')&&(!['Vöhringen','Ziemetshausen','Holzgünz'].includes(l.city)||l.region==='Bayern'));
export const regionalOrder=job=>(inLocalRegion(job)?0:2)+(job.focus==='broader'?1:0);
export function matches(job,params) {
  const fields={focus:[job.focus||'specialist'],role:[job.category],city:job.locations.map(l=>l.city),region:job.locations.map(l=>l.region),remote:[job.remote_type],seniority:[job.seniority],employment:[job.employment_type],language:[job.language],employer:[job.employer_type],skill:job.tags};
  if(job.locations.some(l=>l.country==='DE'&&['Baden-Württemberg','Bayern'].includes(l.region)))fields.region.push('Süddeutschland');
  if(inLocalRegion(job))fields.region.push(localRegion);
  if(inMunichRegion(job))fields.region.push(munichRegion);
  for(const [key,values] of Object.entries(fields)) {
    const selected=params.getAll(key).filter(Boolean);
    if(selected.length && !(key==='skill'?selected.every(v=>values.includes(v)):selected.some(v=>values.includes(v)))) return false;
  }
  const {skills,terms}=queryUnits(params.get('q'));
  const haystack=fold([job.title,...(job.alternate_titles||[]),job.company,...job.tags,...job.locations.map(l=>[l.city,l.region].filter(Boolean).join(' '))].join(' '));
  return skills.every(skill=>job.tags.includes(skill))&&terms.every(t=>haystack.includes(t));
}
