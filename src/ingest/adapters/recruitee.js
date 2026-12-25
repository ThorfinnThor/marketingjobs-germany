import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {plain,decode} from '../../lib/safe.js';
import {PartialError} from '../http.js';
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

// Some XML feeds advertise different domains. Resolve a
// public job link only when the tenant itself lists the same ID and slug.
const customDomains={
 wellsterhealthtechgroup:['feed-3d65f60c7cbc14bc','wellsterhealth.recruitee.com',127880],
 karriereteachingsocials:['teaching-socials','karriere.teachingsocials.de',127445],
 itnunweiler:['it-nunweiler','karriere.it-nunweiler.de',54505]
};
export function publicRecruiteeLinks(xml,html,s){
 const tenant=s.board_identifier,origin='https://'+tenant+'.recruitee.com';
 const conf=Object.hasOwn(customDomains,tenant)&&customDomains[tenant];
 if(!conf||conf[0]!==s.company_id||s.board_url!==origin+'/'||s.endpoint!==origin+'/api/offers.xml'||
   !html.includes('</html>')||!html.includes('"companyId":'+conf[2]+','))throw new PartialError('Recruitee: Jobportal prüfen');
 const props=html.match(/data-component="PublicApp" data-props="([^"]+)"/);
 const offers=props&&JSON.parse(decode(props[1])).appConfig?.offers;
 const jobs=parseRecruitee(xml);
 if(!Array.isArray(offers)||offers.length!==jobs.length||new Set(offers.map(o=>o.externalId)).size!==jobs.length)
   throw new PartialError('Recruitee: Portal und XML weichen ab');
 return jobs.map(job=>{
   const offer=offers.find(o=>String(o.externalId)===job.id);
   const path='/o/'+offer?.slug;
   if(!offer||!/^[a-z0-9-]+$/.test(offer.slug)||job.url!=='https://'+conf[1]+path||
      !html.includes('href="'+path+'"'))throw new PartialError('Recruitee: Stelle nicht bestätigt');
   const row={...job,url:origin+path,apply_url:origin+path};
   const t=plain(job.description).replace(/\s+/g,' ');
   if(tenant==='karriereteachingsocials'){
     if(job.title==='Senior Online Marketing Manager'){
       const role=t.match(/(übernimmst du die Verantwortung für unsere Performance-Marketing.+?Deine täglichen To-Dos.+?) Warum Teaching Socials\?/i);
       if(!role||job.remote_type!=='Remote'||!job.locations.length||!job.locations.every(l=>l.country?.toUpperCase()==='DE'))
         throw new PartialError('Teaching Socials: Remote-Profil prüfen');
       // The board names many possible German cities, not office locations.
       row.locations=[{country:'DE'}];row.eligible_countries=['DE'];
       row.description='Deine Aufgaben: '+role[1];
     }else if(job.title==='Head of Content (m/w/d)'){
       const role=t.match(/So sieht dein Job bei uns aus (.+?) Was für dich drin ist/);
       if(!role)throw new PartialError('Teaching Socials: Content-Profil prüfen');
       row.description='Deine Aufgaben: '+role[1];
     }
   }else if(tenant==='itnunweiler'&&/^(?:Agentic )?(?:Online|Performance) Marketing Manager\b/.test(job.title)){
     const role=t.match(/Was du machst (.+?) So arbeiten wir mit KI/);
     if(!role)throw new PartialError('IT-Nunweiler: Tätigkeiten prüfen');
     row.description='Deine Aufgaben: '+role[1];
   }
   return row;
 });
}
