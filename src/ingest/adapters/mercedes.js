import {collect,expiry,factualRole,labelFor,marketing,posting,requireData,sitemap,text,unrelated} from './corporate.js';
import {decode} from '../../lib/safe.js';

const root='https://jobs.mercedes-benz.com/de';
export function mercedesList(xml) {
  const links=sitemap(xml,root).filter(url=>url!==root);
  const items=links.map(url=>{
    const id=url.match(/-\d+-([a-z0-9]{10})$/)?.[1];
    requireData(url.startsWith(root+'/')&&id,'Mercedes-Benz Stellenkennung');
    return {id,url};
  });
  requireData(new Set(items.map(j=>j.id)).size===items.length,'Mercedes-Benz mehrfache Kennung');
  return {count:items.length,items:items.filter(({url})=>{
    const slug=decodeURIComponent(url.slice(root.length+1)).replace(/-/g,' ');
    return marketing.test(slug)&&!unrelated.test(slug);
  })};
}

function subject(title,tasks) {
  if(/martech content creation/i.test(title)&&/content-pipeline/i.test(tasks)&&/marketingtechnologien/i.test(tasks))
    return 'MarTech und Content Management für digitale Marketingprozesse';
  if(/digital marketing.*performance management/i.test(title)&&/website-analysen/i.test(tasks)&&/paid.kampagnen/i.test(tasks))
    return 'Digital Marketing mit Webanalyse und Paid-Kampagnen';
  if(/kampagnenentwicklung/i.test(title)&&/entwicklung von kampagnen/i.test(tasks))return 'Marketing für Fahrzeugkampagnen';
  if(/brand strategy/i.test(title)&&/markenstrategie/i.test(tasks))return 'Markenmarketing und Corporate Design';
  if(/content production/i.test(title)&&/youtube/i.test(tasks)&&/social media.kampagnen/i.test(tasks))return 'Content Marketing für YouTube und Social Media';
  if(/global social media/i.test(title)&&/tracking/i.test(tasks)&&/kpis/i.test(tasks))return 'Social Media Marketing und KPI-Reporting';
  if(/social media activation/i.test(title)&&/aktivierung/i.test(tasks)&&/social.media/i.test(tasks))return 'Social Media Marketing und Kanalsteuerung';
  if(/marketing.activation/i.test(title)&&/marketingkampagnen/i.test(tasks))return 'Marketing mit Kampagnen- und Zielgruppenanalyse';
  if(/marketing.launch/i.test(title)&&/zielgruppenanalysen/i.test(tasks))return 'Marketing für Produktstarts und Marktanalyse';
  if(/marketing und markteinführungen/i.test(title)&&/launch-szenarien/i.test(tasks))return 'Marketing für internationale Markteinführungen';
  return factualRole(title,tasks);
}

export function mercedesDetail({url,id},html) {
  const job=posting(html),a=job.jobLocation?.address;
  requireData(job.identifier?.value===id&&job['@id']===url+'#job-posting'&&job.title&&a?.addressCountry,'Mercedes-Benz Detailzuordnung');
  if(a.addressCountry!=='DE'||job.hiringOrganization?.name!=='Mercedes-Benz AG')return null;
  const apply='https://tas-daimler.taleo.net/careersection/ex/jobapply.ftl?job='+id.toUpperCase()+'&lang=de';
  requireData(a.addressLocality&&job.datePosted&&job.directApply===true&&[...html.matchAll(/\bhref="(https:\/\/tas-daimler\.taleo\.net\/[^"]*)"/gi)].some(m=>new URL(decode(m[1])).href===apply),'Mercedes-Benz Bewerbung nicht belegt');
  const tasks=text(job.description?.split(/<h2>Qualifikationen/i)[0]);
  requireData(/^Aufgaben\b/i.test(tasks),'Mercedes-Benz Aufgaben fehlen');
  if(unrelated.test(job.title)||/\bsales\b|doktorand|projektmanagement/i.test(job.title))return null;
  const title=labelFor(job.title,subject(text(job.title),tasks));
  return {id,url,title:title||'Marketing – Tätigkeitsfeld prüfen',description:tasks.replace(/^Aufgaben\b/,'Aufgaben:'),needs_detail_review:!title,
    locations:[{city:a.addressLocality,country:'DE'}],date_posted:job.datePosted,valid_through:expiry(job.validThrough)};
}

export async function fetchMercedes(s,client,first,robots) {
  requireData(s.company_id==='mercedes-benz'&&s.endpoint===root+'-sitemap.xml','Mercedes-Benz Quelle');
  const {count,items}=mercedesList(first.body);
  return collect(s,client,robots,items,mercedesDetail,count);
}
