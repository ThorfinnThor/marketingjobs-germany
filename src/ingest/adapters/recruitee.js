import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {plain} from '../../lib/safe.js';
const array=value=>value==null||value===''?[]:Array.isArray(value)?value:[value];
function xmlOffers(xml){
  if(/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true||!/<\/hash>\s*$/.test(xml))throw new Error('Ungültiger/unvollständiger Recruitee-XML-Feed');
  const root=new XMLParser({ignoreAttributes:true,parseTagValue:false}).parse(xml).hash;
  if(!root||!Object.hasOwn(root,'offers'))throw new Error('Recruitee-XML ohne Offers');
  if(root.offers&&typeof root.offers==='object'&&!Object.hasOwn(root.offers,'offer'))throw new Error('Unbekanntes Recruitee-XML-Listentemplate');
  const normalize=value=>Array.isArray(value)?value.map(normalize):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k.replaceAll('-','_'),normalize(v)])):value;
  const offers=array(root.offers?.offer).map(normalize);
  if((xml.match(/<offer(?:\s[^>]*)?>/g)||[]).length!==offers.length)throw new Error('Recruitee-XML unvollständig');
  return {offers:offers.map(j=>({...j,locations:array(j.locations?.location),remote:j.remote==='true',hybrid:j.hybrid==='true',on_site:j.on_site==='true'}))};
}
export function parseRecruitee(payload) {
  if(typeof payload==='string')payload=payload.trimStart().startsWith('<')?xmlOffers(payload):JSON.parse(payload);
  if(!Array.isArray(payload.offers)||payload.has_more===true||payload.next||payload.total!=null&&payload.total!==payload.offers.length)throw new Error('Unvollständiges Recruitee-Board');
  const ids=new Set();
  return payload.offers.filter(j=>j.kind!=='talent_pool').map(j=>{
    if(!j.id||!j.title||!j.careers_url||ids.has(String(j.id)))throw new Error('Recruitee-Position ohne eindeutige Pflichtangaben');ids.add(String(j.id));
    const places=j.locations?.length?j.locations:[{name:j.location,city:j.city,country_code:j.country_code,state:j.state_name}];
    let description=[j.description,j.requirements?'Your qualifications: '+j.requirements:''].filter(Boolean).join('\n');
    // Keep agency introductions and office benefits out of role and skill matching.
    if(j.careers_url.startsWith('https://onlinedialog.recruitee.com/o/')){
      const body=plain(j.description);
      const start=body.search(/(?:^|\n)\s*Als (?:Teamhead|(?:\(Junior\) |Senior )?Social Media|Projektmanager:in Digitalmarketing|Trainee Paid Social)/);
      description=start<0?'':'Deine Aufgaben:\n'+body.slice(start).split(/Was du mitbringst|Was springt für dich dabei raus/)[0].trim();
    }
    return {id:String(j.id),title:j.title,description,
      locations:places.map(l=>({label:l.name||l.location||l.city,city:l.city,region:l.state||l.state_name,country:l.country_code||l.country})),
      remote_type:j.hybrid===true?'Hybrid':j.remote===true?'Remote':j.on_site===true?'Vor Ort':null,eligible_countries:[],
      date_posted:j.published_at?j.published_at.replace(' ','T').replace(' UTC','Z'):null,valid_through:j.close_at?j.close_at.replace(' ','T').replace(' UTC','Z'):null,language:j.lang_code,closed:j.status!=null&&j.status!=='published',
      employment_type:({fulltime_permanent:'Vollzeit',fulltime_fixed_term:'Vollzeit · Befristet',parttime_permanent:'Teilzeit',internship:'Praktikum'})[j.employment_type_code]||null,
      url:j.careers_url,apply_url:j.careers_apply_url||j.careers_url};
  });
}
