import {plain,decode} from '../../lib/safe.js';
import {PartialError} from '../http.js';

export function requireData(ok,reason) {
  if(!ok)throw new PartialError('Karriereportal: '+reason);
}
export const text=value=>plain(value).replace(/\s+/g,' ').trim();
export const marketing=/marketing|martech|\bcrm\b|loyalty|markenstrateg|brand[ -](?:strategy|manage)|social[ -]media|paid[ -](?:social|media|search)|kampagnen|growth[ -]manager|performance[ -]manager|user[ -]acquisition|\bseo\b|content[ -](?:marketing|production)|demand[ -]gen/i;
export const unrelated=/employer[ -]brand|personalmarketing|recruit|ausbildung zum|talent pool|initiativbewerbung|hr[ -]marketing|salesforce developer|crm[ -](?:entwickler|developer|administrator|architect)|eventmarketing/i;

export function postings(html) {
  const values=[];
  for(const [,body] of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    const obj=JSON.parse(body);
    for(const entry of [].concat(obj?.['@graph']??obj))if(entry?.['@type']==='JobPosting')values.push(entry);
  }
  return values;
}

export function posting(html) {
  const values=postings(html);
  requireData(values.length===1,'keine eindeutigen Stellendaten');
  return values[0];
}

// Date-only German closing dates include the final local day, also across DST.
export function expiry(stamp) {
  if(!stamp)return null;
  requireData(Number.isFinite(Date.parse(stamp)),'ungültiges Ablaufdatum');
  if(!/^\d{4}-\d\d-\d\d$/.test(stamp))return stamp;
  const end=Date.parse(stamp+'T23:59:59.999Z');
  requireData(new Date(end).toISOString().startsWith(stamp),'ungültiger Kalendertag');
  const hour=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',hourCycle:'h23'}).formatToParts(end).find(part=>part.type==='hour').value;
  return new Date(end-(Number(hour)+1)*3600000).toISOString();
}

export function sitemap(body,prefix) {
  const xml=body.replace(/<!--[\s\S]*?-->/g,'').trim();
  const links=[...xml.matchAll(/<url(?:\s[^>]*)?>([\s\S]*?)<\/url>/g)].map(([,row])=>{
    const loc=[...row.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)];
    requireData(loc.length===1,'Sitemap ohne eindeutiges Ziel');
    const url=decode(loc[0][1]);
    requireData(url.startsWith(prefix)&&new URL(url).href.startsWith(prefix),'fremdes Sitemap-Ziel');
    return url;
  });
  requireData(/<urlset\b/.test(xml)&&xml.endsWith('</urlset>')&&links.length&&
    links.length===(xml.match(/<url[\s>]/g)||[]).length&&new Set(links).size===links.length,'unvollständige Sitemap');
  return links;
}

export async function collect(s,client,robots,list,parse,raw_count,limit=60) {
  requireData(list.length<=limit&&new Set(list.map(j=>j.id)).size===list.length,'Detailbudget oder doppelte Kennung');
  const jobs=[],closed_ids=[];
  for(const row of list){
    await robots(s,row.url);
    let response;
    try{response=await client.get(row.url,{hosts:s.allowed_hosts});}
    catch(e){
      if(e.message!=='HTTP 410')throw e;
      closed_ids.push(row.id);continue;
    }
    const job=parse(row,response.body);
    if(job?.closed)closed_ids.push(row.id);
    else if(job)jobs.push(job);
  }
  return {jobs,closed_ids,observed_ids:list.map(r=>r.id),raw_count,status:'complete'};
}

// Public titles are independent job labels. Do not copy listings, employer
// descriptions, slogans or contact information into the search index.
export function labelFor(title,field) {
  const level=/pflicht[ -]?praktik/i.test(title)?'Pflichtpraktikum':
    /praktik|internship|\bintern\b/i.test(title)?'Praktikum':
    /werkstudent|working student/i.test(title)?'Werkstudententätigkeit':
    /trainee/i.test(title)?'Trainee':null;
  return level&&field?level+' – '+field:null;
}
export function factualRole(title,tasks) {
  if(unrelated.test(title)||/vertrieb|\bsales\b|interne kommunikation|public relations|messemanager/i.test(title))return null;
  const ads=/kampagn|campaign|budgets?|tracking|conversion|zielgruppen|targeting|optimier/i.test(tasks);
  if(ads&&/performance[ -]marketing/i.test(title))return 'Performance Marketing';
  if(ads&&/growth[ -]marketing/i.test(title))return 'Growth Marketing';
  if(ads&&/paid social/i.test(title))return 'Paid Social';
  if(ads&&/paid (?:search|media)|\bSEA\b/i.test(title))return /media/i.test(title)?'Paid Media':'Paid Search';
  if(/CRM|Loyalty Marketing/i.test(title)&&/dialogmarketing|kundenbind|lifecycle|newsletter|segmentation|retention/i.test(tasks))return 'CRM und Kundenbindung';
  if(/e[- ]commerce marketing/i.test(title)&&/kampagn/i.test(tasks))return 'E-Commerce Marketing und Kampagnen';
  if(/digital(es)? marketing|online[ -]?marketing/i.test(title)&&ads)return 'Digital Marketing und Kampagnen';
  if(/social[ -]media/i.test(title)&&/community|kennzahlen|kampagn|kpi|reporting|campaign/i.test(tasks))return 'Social Media Marketing';
  if(/marketing strateg/i.test(title)&&/zielgruppen|markenführung|marketingstrategie/i.test(tasks))return 'Strategisches Marketing und Markenführung';
  if(/marketing/i.test(title)&&/marketingmaßnahmen|marketingkampagnen|kampagnenplanung|marketingkanäle/i.test(tasks))return 'Marketing über mehrere Kanäle';
  return null;
}
