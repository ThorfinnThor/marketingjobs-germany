import {collect,expiry,factualRole,labelFor,marketing,posting,requireData,sitemap,text,unrelated} from './corporate.js';
import {decode} from '../../lib/safe.js';

const bmwRoot='https://jobs.bmwgroup.com/job/';
const dmRoot='https://www.dm-jobs.de/job/';
const pumaRoot='https://about.puma.com/';

function bmwField(title,tasks) {
  if(/Vertrieb an|einkauf|veranstalt|eventmanagement|recruiting/i.test(title))return null;
  if(/digitales marketing/i.test(title)&&/E-Mail-Marketing/i.test(tasks)&&/Marketing Automation/i.test(tasks))return 'E-Mail-Marketing und Marketing Automation';
  if(/Customer Support/i.test(title)&&/Conversion-Optimierung/i.test(tasks)&&/Leadgenerierung/i.test(tasks))return 'Marketing für Leadgenerierung und Conversion-Optimierung';
  if(/\bCRM\b/i.test(title)&&/CRM-Maßnahmen/i.test(tasks)&&/Customer Journey/i.test(tasks))return 'CRM und Analyse der Customer Journey';
  if(/content marketing/i.test(title)&&/kampagnen/i.test(tasks))return 'Content Marketing für Social Media';
  if(/marketingkommunikation/i.test(title)&&/My BMW App/i.test(tasks))return 'Marketing für App und Kundenportal';
  if(/digitale marketingkommunikation/i.test(title)&&/digitaler Kampagnen/i.test(tasks))return 'Digital Marketing für Website und Social Media';
  if(/AREA M/i.test(title)&&/Marketingprojekte/i.test(tasks))return 'Marketing für die Marke BMW M';
  if(/marketing.*mini/i.test(title)&&/Marketingpläne/i.test(tasks))return 'Marketingplanung für MINI in Europa';
  if(/brand marketing/i.test(title)&&/campaign concepts/i.test(tasks))return 'Brand Marketing für internationale MINI-Märkte';
  if(/regional marketing/i.test(title)&&/marketing strategies/i.test(tasks))return 'Strategisches Marketing und digitale Transformation';
  if(/kampagnensteuerung/i.test(title)&&/absatzkampagnen/i.test(tasks))return 'Marketing und Kampagnensteuerung';
  if(/social media/i.test(title)&&/Performance-Reports/i.test(tasks))return 'Social Media Marketing und Performance-Reporting';
  if(/marketing, kunde/i.test(title)&&/Marketingmaßnahmen/i.test(tasks)&&/Briefings/i.test(tasks))return 'Marketing und Agenturkoordination';
  return factualRole(title,tasks);
}

// The sitemap path encodes a work city, Land and postcode. The detail uses a
// second, locale-independent requisition number in both canonical and CTA.
function bmwList(xml){
  const links=sitemap(xml,bmwRoot),items=[];
  for(const url of links){
    const path=decodeURIComponent(url.slice(bmwRoot.length));
    const m=/^(München|Munich|Stuttgart|Regensburg|Dingolfing|Landshut|Ulm|Frankfurt|Leipzig|Berlin|Hamburg|Frankfurt-am-Main)-(.+)-(BY|BW|HE|SN|BE|HH)-(\d{5})\/(\d+)\/$/.exec(path);
    if(!m||!marketing.test(m[2])||unrelated.test(m[2])||/Azubi|Ausbildung|Einkauf-für|Eventmanagement|Vertrieb-an-/i.test(m[2]))continue;
    const city=({'Munich':'München','Frankfurt-am-Main':'Frankfurt am Main','Frankfurt':'Frankfurt am Main'})[m[1]]||m[1];
    const state={München:'BY',Stuttgart:'BW',Regensburg:'BY',Dingolfing:'BY',Landshut:'BY',Ulm:'BW','Frankfurt am Main':'HE',Leipzig:'SN',Berlin:'BE',Hamburg:'HH'};
    requireData(state[city]===m[3],'BMW Ortsangabe widersprüchlich');
    items.push({url,id:m[5],city,slug:m[2]});
  }
  return {count:links.length,items};
}
function bmw(row,html){
  const canonical=html.match(/<link rel="canonical" href="(https:\/\/jobs\.bmwgroup\.com\/job\/[^"]+)"/)?.[1];
  const m=canonical&&decodeURIComponent(decode(canonical)).match(/\/job\/([^/]+)\/(\d+)-(de_DE|en_US)\/$/);
  requireData(m&&m[1]===row.slug&&html.includes('href="/talentcommunity/apply/'+m[2]+'/?locale='+m[3]+'"')&&
    html.match(/jobID\s*:\s*(\d+),/)?.[1]===m[2],'BMW Detailadresse oder Bewerbungsnummer');
  const body=text(html),de=m[3]==='de_DE';
  const info=body.match(de?/Stellenbezeichnung: (.+?) Startdatum der Ausschreibung: (\d\d)\.(\d\d)\.(\d\d)\b/:
    /Job Title: (.+?) Posting Start Date: (\d\d)\/(\d\d)\/(\d\d)\b/);
  requireData(info,'BMW Titel oder Datum');
  const [,title,a,b,year]=info;
  const posted='20'+year+'-'+(de?b:a)+'-'+(de?a:b);
  const tasks=body.match(/(?:Was erwartet (?:dich|Sie)|What awaits you)\?\s*(.+?)(?:Was bringst du mit|Was bringen Sie mit|What should you bring along)\?/i)?.[1]||'';
  const field=bmwField(title,tasks);
  const entity=body.includes('Alphabet Fuhrparkmanagement GmbH')?' bei Alphabet':body.includes('BMW Bank GmbH')?' bei BMW Bank':'';
  const own=labelFor(title,field&&field+entity);
  return {id:m[2],url:row.url,title:own||'Marketing – Aufgaben prüfen',needs_detail_review:!own,description:'Aufgaben: '+tasks,
    locations:[{city:row.city,country:'DE'}],language:de?'de':'en',date_posted:posted};
}

function pumaList(xml){
  const links=sitemap(xml,pumaRoot).filter(l=>l.startsWith(pumaRoot+'en/jobs/'));
  const items=[];
  for(const url of links){
    const slug=url.split('/').pop();
    if(!marketing.test(slug)&&!/\bbrand\b|sportsmarketing|influencer/i.test(slug)||unrelated.test(slug)||/procurement|product-owner|marketing-event/i.test(slug))continue;
    const id=slug.match(/-(r\d+)$/i)?.[1];
    requireData(id,'PUMA ID');
    items.push({id:id.toUpperCase(),url});
  }
  requireData(links.length,'PUMA Stellen fehlen');
  return {count:links.length,items};
}

function puma(row,html) {
  // The graph and legacy block can disagree on publication date. Only
  // consume the canonical graph; never execute or repair legacy markup.
  const blocks=[...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .filter(m=>m[1].includes('"@graph"')&&m[1].includes('"JobPosting"'));
  requireData(blocks.length===1,'PUMA Stellenstruktur');
  const j=posting(blocks[0][0]),a=j.jobLocation?.address;
  requireData(j['@id']===row.url&&j.hiringOrganization?.name==='PUMA'&&a?.addressCountry&&j.title,'PUMA Stellenidentität');
  if(a.addressCountry!=='Germany'&&a.addressCountry!=='DE')return null;
  const apply=[...html.matchAll(/href="(https:\/\/puma\.wd\d+\.myworkdayjobs\.com\/Jobs_at_Puma\/job\/[^"]+)"/g)].map(m=>m[1]);
  requireData(a.addressLocality&&apply.some(l=>l.endsWith('_'+row.id+'/apply')),'PUMA Bewerbung');
  const tasks=text(html.match(/<h2[^>]*>Your mission<\/h2>([\s\S]*?)<h2[^>]*>Your talent<\/h2>/i)?.[1]);
  requireData(tasks,'PUMA Aufgaben');
  const label=pumaRole(j.title,tasks);
  const deadlines=[...html.matchAll(/"validThrough"\s*:\s*"([^"]+)"/g)].map(m=>expiry(m[1]));
  const status=html.match(/"employmentType"\s*:\s*"?(FULL_TIME|PART_TIME)"?\s*[,}]/)?.[1];
  const dates=[...new Set([...html.matchAll(/"datePosted"\s*:\s*"([^"]+)"/g)].map(m=>m[1]))];
  return {id:row.id,url:row.url,title:label||'Marketing – Aufgaben prüfen',description:'Aufgaben: '+tasks,language:'en',
    needs_detail_review:!label,date_posted:dates.length===1?dates[0]:null,
    employment_type:status==='FULL_TIME'?'Vollzeit':status==='PART_TIME'?'Teilzeit':null,
    valid_through:deadlines.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]||null,
    locations:[{city:a.addressLocality,country:'DE'}]};
}

function pumaRole(title,tasks){
  if(/procurement|event &|product owner/i.test(title))return null;
  if(/Lead Global E-Commerce Paid Media/i.test(title)&&/paid media/i.test(tasks))return 'Global Paid Media Lead – E-Commerce';
  if(/Senior Manager CRM Europe/i.test(title)&&/\bCRM\b/.test(tasks))return 'Senior CRM Manager – Europa';
  if(/Senior Manager Global Social Media/i.test(title)&&/social media strategy/i.test(tasks))return 'Senior Social Media Manager – globale Kanäle';
  if(!/marketing|campaign|activation|partnershi|sponsor|go-to-market|budget/i.test(tasks))return null;
  if(/senior manager marketing strategic key accounts/i.test(title))return 'Senior Marketing Manager – strategische Handelspartner';
  if(/senior manager marketing running/i.test(title))return 'Senior Marketing Manager – europäischer Laufsporthandel';
  if(/lead marketing manager training/i.test(title))return 'Lead Marketing Manager – Trainingskollektion';
  if(/director marketing training/i.test(title))return 'Marketing Director – Trainingskollektion';
  if(/senior marketing manager teams/i.test(title))return 'Senior Marketing Manager – Teams und Verbände';
  if(/manager marketing teamsport/i.test(title))return 'Marketing Manager – Teamsport';
  if(/manager sportsmarketing teamsport/i.test(title))return 'Marketing Manager – Sportpartnerschaften im Teamsport';
  if(/director marketing cluster central/i.test(title))return 'Marketing Director – Region Central';
  return labelFor(title,factualRole(title,tasks));
}

function dmList(xml){
  const links=sitemap(xml,dmRoot);
  const items=links.filter(l=>marketing.test(l)&&!unrelated.test(l)).map(url=>{
    const id=url.match(/\/(\d+)\/$/)?.[1];requireData(id,'dm Stellen-ID');return {id,url};
  });
  return {items,count:links.length};
}
function dm(row,html) {
  const j=posting(html);
  requireData(j.hiringOrganization?.name==='dm Deutschland'&&j.identifier?.value===row.id&&
    html.includes('href="'+new URL(row.url).pathname+'apply/"')&&j.datePosted,'dm Stellenzuordnung');
  const city=text(html.match(/<span>Adresse<\/span><\/dt><dd>[^<]*\d{5} ([^<]+)<\/dd>/)?.[1]);
  const mode=html.match(/<span>Geschäftsbereich, Einsatzort<\/span><\/dt><dd>[^<]*, (hybrid|vor Ort)<\/dd>/)?.[1];
  const tasks=text(html.match(/<h2>Deine Aufgaben<\/h2>([\s\S]*?)<h2>Deine Qualifikationen/i)?.[1]);
  const a=j.jobLocation?.address;
  requireData(tasks&&city&&(a?a.addressLocality===city&&a.addressCountry==='DE':j.applicantLocationRequirements?.name==='DE'),'dm Aufgaben oder Arbeitsort');
  let field=null;
  if(/\bSEO\b/i.test(j.title)&&/SEO-Content/i.test(tasks))field='SEO und Content Marketing für Familien';
  else if(/social.media marketing/i.test(j.title)&&/Kampagnen/i.test(tasks))
    field=/glückskind/i.test(j.title)?'Social Media Marketing für das Familienprogramm':'Social Media Marketing mit Videoproduktion';
  const title=labelFor(j.title,field);
  return {id:row.id,url:row.url,title:title||'Marketing – Aufgaben prüfen',needs_detail_review:!title,description:'Aufgaben: '+tasks,
    locations:[{city,country:'DE'}],remote_type:mode==='hybrid'?'Hybrid':mode==='vor Ort'?'Vor Ort':null,
    employment_type:({'PART_TIME':'Teilzeit','FULL_TIME':'Vollzeit'})[j.employmentType?.[0]]||null,
    language:'de',date_posted:j.datePosted,valid_through:expiry(j.validThrough)};
}

function schwarzList(xml) {
  const links=sitemap(xml,'https://jobs.schwarz/jobsearch/hr/');
  const items=links.filter(url=>marketing.test(url)&&!unrelated.test(url)).map(url=>{
    const id=url.match(/-(GT\d+)$/)?.[1];
    requireData(id,'Schwarz Stellen-ID');
    return {url,id};
  });
  return {count:links.length,items};
}

function schwarz(row,html) {
  const j=posting(html),a=j.jobLocation?.address;
  const body=text(html);
  const facts=body.match(/Jetzt bewerben .{0,120}?Standort [^<>]{1,100}?(\d{5}) (.{1,55}?) Abteilung .{1,165}? Arbeitsmodell (.{1,45}?) Stellen-ID (\d+)\b/);
  requireData(html.includes('<link rel="canonical" href="'+row.url+'"')&&j.hiringOrganization?.name==='SchwarzCorporateSolutions'&&
    j.identifier?.value===row.id&&j.datePosted&&facts&&'GT'+facts[4]===row.id,'Schwarz Identität oder Bewerbung');
  requireData(a?.addressCountry==='DE'&&a.postalCode===facts[1]&&(!a.addressLocality||a.addressLocality===facts[2]),'Schwarz Arbeitsort');
  const tasks=text(j.description).match(/Deine Aufgaben (.+?) Dein Profil\b/)?.[1];
  requireData(tasks,'Schwarz Aufgaben');
  let title=null;
  if(/product marketing manager/i.test(j.title)&&/lead.nurturing/i.test(tasks)&&/marketing.?(maßnahmen|kampagnen)/i.test(tasks))
    title=(/\(senior\)/i.test(j.title)?'(Senior) ':'')+'Product Marketing Manager – B2B und Lead Nurturing';
  else if(/digital marketing/i.test(j.title)&&/web.analytics/i.test(tasks)&&/suchmaschinen/i.test(tasks))
    title=labelFor(j.title,'Digital Marketing mit Webanalyse und Suchoptimierung');
  else if(/social media/i.test(j.title)&&/social listening/i.test(tasks)&&/performance report/i.test(tasks))
    title=labelFor(j.title,'Social Media Marketing mit Monitoring und Performance-Analyse');
  else title=labelFor(j.title,factualRole(j.title,tasks));
  return {id:row.id,url:row.url,title:title||'Marketing – Aufgaben prüfen',needs_detail_review:!title,description:'Aufgaben: '+tasks,
    locations:[{city:facts[2],country:'DE'}],employment_type:['Vollzeit','Teilzeit'].includes(facts[3])?facts[3]:null,
    language:'de',date_posted:j.datePosted,valid_through:expiry(j.validThrough)};
}

const profiles={
 'schwarz-corporate-solutions':['https://jobs.schwarz/sitemap/jobs.xml',schwarzList,schwarz],
 'bmw-group':['https://jobs.bmwgroup.com/sitemap.xml',bmwList,bmw],
 'puma-se':['https://about.puma.com/sitemap.xml',pumaList,puma],
 'dm-drogerie-markt':['https://www.dm-jobs.de/sitemap/jobs.xml',dmList,dm]
};
export async function fetchSouthernGroup(s,client,first,robots){
  const [url,list,parse]=profiles[s.company_id]||[];
  requireData(url===s.endpoint&&list,'Konzern oder Endpoint unbekannt');
  const {count,items}=list(first.body);
  const out=await collect(s,client,robots,items,parse,count);
  // BMW publishes a sitemap token and a separate application ID (also
  // shared by language versions). Only the latter identifies a vacancy.
  if(s.company_id==='bmw-group'){
    const unique=new Map();
    for(const job of out.jobs){
      const current=unique.get(job.id);
      if(!current||current.language!=='de'&&job.language==='de')unique.set(job.id,job);
    }
    out.jobs=[...unique.values()];
    out.observed_ids=[...unique.keys()];
  }
  return out;
}
