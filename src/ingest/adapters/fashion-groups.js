import {collect,expiry,factualRole,labelFor,marketing,posting,requireData,sitemap,text,unrelated} from './corporate.js';

const bre='https://www.e-breuninger.de/de/';
const best='https://careersportal.bestsecret.com/';
function breList(body){
  const {filter,results}=JSON.parse(body);
  requireData(Array.isArray(results)&&results.length&&filter?.fieldofwork?.some(f=>f.label==='Marketing / Kommunikation'),'Breuninger Suchfilter');
  const list=results.map(r=>{
    const url=r.detaillink;
    const id=url?.match(/^https:\/\/www\.e-breuninger\.de\/de\/stellenangebot\/(\d+)\/$/)?.[1];
    requireData(id&&r.title&&r.city&&r.fieldofwork,'Breuninger Listenkarte');
    return {id,url,title:text(r.title),city:text(r.city),department:r.fieldofwork};
  });
  requireData(new Set(list.map(j=>j.id)).size===list.length,'Breuninger doppelte Nummer');
  const items=list.filter(r=>['Marketing / Kommunikation','E-Commerce'].includes(r.department)&&
    (marketing.test(r.title)||/brand relations|digital activation/i.test(r.title))&&!unrelated.test(r.title)&&
    !/\bengineer\b|entwickler/i.test(r.title));
  return {count:list.length,items};
}
function breLabel(title,tasks) {
  if(/CRM Market Activation/i.test(title)&&/newsletter/i.test(tasks)&&/lifecycle/i.test(tasks))return 'CRM Manager – internationale Kundenansprache und Lifecycle';
  if(/Digital Activation Manager/i.test(title)&&/retail.media.kampagnen/i.test(tasks)&&/reporting/i.test(tasks))return 'Retail Media Manager – Kampagnen und Erfolgsmessung';
  if(/SEO Content Manager/i.test(title)&&/interner Verlinkung/i.test(tasks)&&/CMS/.test(tasks))return 'SEO Content Manager – Redaktion und interne Verlinkung';
  if(/Text Lead/i.test(title)&&/Brand Marketing/i.test(title)&&/Kampagnen/i.test(tasks))return 'Brand Marketing Lead – Text und Markenstimme';
  if(/Manager.*Influencer Marketing/i.test(title)&&/Influencer-Kooperationen/i.test(tasks))return 'Influencer Marketing Manager – Kooperationen und Markenaktivierung';
  if(/international brand relations manager/i.test(title)&&/influencer marketing/i.test(tasks)&&/KPI reporting/i.test(tasks))return 'Manager für internationale Markenpartnerschaften und Influencer Marketing';
  if(/international brand marketing manager/i.test(title)&&/localized campaigns/i.test(tasks))return 'Brand Marketing Manager – Kampagnen für neue Märkte';
  return labelFor(title,factualRole(title,tasks));
}
// No offset given by the German portal. Interpret its wall time in Berlin
// instead of depending on the local timezone of the build machine.
function deadline(value) {
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))return expiry(value);
  const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  for(const offset of ['+02:00','+01:00']){
    const d=new Date(value+offset);
    if(local.format(d).replace(' ','T')===value)return d.toISOString();
  }
  requireData(false,'Breuninger Ablaufzeit');
}
function breDetail(row,html) {
  const j=posting(html),a=j.jobLocation?.address;
  requireData(j.hiringOrganization?.name==='Breuninger'&&j.identifier?.name==='Breuninger'&&/^REF\d+[A-Z]$/.test(j.identifier.value)&&
    text(j.title)===row.title&&a?.addressLocality===row.city&&a.addressCountry&&j.datePosted&&j.validThrough&&
    html.includes('href="https://jobs.smartrecruiters.com/EBreuningerGmbHCo/'+row.id+'-'),'Breuninger Anzeige oder Bewerbungsnummer');
  if(a.addressCountry!=='DE')return null;
  const tasks=text(j.description),title=breLabel(row.title,tasks);
  // Only process factual signals from JobPosting. No original headlines,
  // descriptions, images or other excerpts survive in the public index.
  return {id:row.id,url:row.url,title:title||'Marketing – Aufgaben prüfen',needs_detail_review:!title,
    description:'Aufgaben: '+tasks,locations:[{city:row.city,country:'DE'}],
    date_posted:j.datePosted,valid_through:deadline(j.validThrough),
    language:/\(m\/f\/d\)/i.test(row.title)?'en':null,
    employment_type:({'FULL-TIME':'Vollzeit','PART-TIME':'Teilzeit'})[j.employmentType]||null,
    remote_type:/full.remote möglich/i.test(tasks)?'Remote':/\bhybrid\b/i.test(row.title)?'Hybrid':null};
}
function bestList(body){
  const links=sitemap(body,best);
  const items=links.filter(url=>url.startsWith(best+'job/')&&marketing.test(url)&&!unrelated.test(url)&&
    /\/job\/(?:Aschheim|Munich|München|Berlin|Hamburg|Poing)-/.test(decodeURIComponent(url))).map(url=>{
      const m=url.match(/\/job\/[^/-]+-([^/]+)\/(\d+)\/$/);
      requireData(m,'BESTSECRET Link');
      return {id:m[2],url,slug:m[1]};
    });
  requireData(links.some(l=>l.startsWith(best+'job/')),'BESTSECRET Stellenindex');
  return {count:links.length,items};
}
function bestDetail(row,html) {
  const body=text(html);
  const id=html.match(/\bjobID\s*:\s*(\d+),/)?.[1];
  requireData(id&&html.includes('rel="canonical" href="'+best+'job/'+row.slug+'/'+id+'-en_US/"')&&
    html.includes('href="/talentcommunity/apply/'+id+'/?locale=en_US"'),'BESTSECRET Bewerbung');
  const info=body.match(/Job Description Team: Marketing Job Location: (Munich|Berlin|Hamburg|Aschheim|Poing), Germany Position Type: (.{1,55}?) Work Flexibility: (Hybrid, Onsite|Onsite|Hybrid)\b/);
  const tasks=body.match(/Your Responsibilities: (.+?) Your Qualifications:/)?.[1];
  requireData(info&&tasks,'BESTSECRET Tätigkeiten oder Arbeitsort');
  const title=/Working Student Online Marketing/i.test(body)&&/performance marketing campaigns/i.test(tasks)&&
    /Meta/.test(tasks)&&/TikTok/.test(tasks)&&/A\/B tests/i.test(tasks)?'Werkstudententätigkeit – Performance Marketing für Meta und TikTok mit A/B-Tests':null;
  return {id,url:row.url,title:title||'Marketing – Aufgaben prüfen',needs_detail_review:!title,description:'Aufgaben: '+tasks,language:'en',
    locations:[{city:info[1]==='Munich'?'München':info[1],country:'DE'}],employment_type:/Part-time/i.test(info[2])?'Teilzeit':null,
    remote_type:info[3].startsWith('Hybrid')?'Hybrid':'Vor Ort'};
}
const profiles={
 'breuninger':[bre+'joboffers.json',breList,breDetail],
 'bestsecret':[best+'sitemap.xml',bestList,bestDetail]
};
export async function fetchFashion(s,client,first,robots){
  const [url,list,detail]=profiles[s.company_id]||[];
  requireData(list&&s.endpoint===url,'Modehandel Adresse');
  const {count,items}=list(first.body);
  const out=await collect(s,client,robots,items,detail,count);
  if(s.company_id==='bestsecret'){
    const unique=new Map(out.jobs.map(j=>[j.id,j]));
    out.jobs=[...unique.values()];
    out.observed_ids=[...unique.keys()];
  }
  return out;
}
