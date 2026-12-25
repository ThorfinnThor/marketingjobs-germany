import {collect,expiry,factualRole,labelFor,marketing,posting,requireData,text,unrelated} from './corporate.js';

const liebherr='https://www.liebherr.com';
const bsh='https://jobs.bsh-group.de';
const companies=new Map([
  ['Liebherr-Werk Ehingen GmbH','liebherr-ehingen'],
  ['Liebherr-Electronics and Drives GmbH','liebherr-electronics'],
  ['Liebherr-Hausgeräte Ochsenhausen GmbH','liebherr-ochsenhausen'],
  ['Liebherr-Rostock GmbH','liebherr-rostock']
]);

function pageData(html) {
  const block=html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  requireData(block,'Liebherr Seitenzustand fehlt');
  return JSON.parse(block[1]).props.pageProps;
}

function liebherrList(body){
  const list=pageData(body).hydrationData?.jlpData;
  const facets=list?.facetGroups?.flatMap(g=>g.facets).flatMap(f=>f.values.filter(v=>v.selected).map(v=>f.facetId+'='+v.id));
  requireData(list?.pageIndex===1&&list.locale==='de-int'&&list.detailPageId===5370610&&list.term===''&&
    facets?.length===2&&facets.includes('workArea=1013841648')&&facets.includes('country=2344617153')&&
    Array.isArray(list.jobs)&&list.total===list.totalJobs&&list.total===list.jobs.length,'Liebherr Filter oder Trefferzahl unvollständig');
  return list.jobs.map(job=>{
    const {jobId:id,jobDetailPageUrl:path,city,company,title,workArea}=job;
    requireData(/^\d+$/.test(id)&&path==='/de-int/j/karriere/offene-stellen/'+id+'-de-5370610'&&city?.label&&company?.name&&
      workArea?.label==='Marketing / PR / Kommunikation'&&title&&body.includes('href="'+path+'"'),'Liebherr Stellenkarte');
    return {id,url:liebherr+path,title,city:city.label,company:company.name,entity:companies.get(company.name)};
  });
}
function liebherrRole(title,tasks) {
  if(/AB-Tests/i.test(title)&&/E-Commerce/i.test(tasks)&&/A\/B Testing/i.test(tasks)&&/Auswertung/i.test(tasks)&&/Landingpages/i.test(tasks))
    return labelFor(title,'UX und A/B-Tests im Webshop');
  if(/Marketing.*Energy Storage/i.test(title)&&/Praktikum\/Werkstudent/i.test(title)&&/Social Media/i.test(tasks)&&/Marketing- und Vertriebsunterlagen/i.test(tasks))
    return 'Praktikum oder Werkstudium – Marketing für Energiespeicher und Social Media';
  if(/Marketing and Communication/i.test(title)&&/Veröffentlichung von Social-Media-Beiträgen/i.test(tasks))
    return labelFor(title,'Social Media Marketing und Videokoordination');
  if(/Marketing.*Printmedien/i.test(title)&&/weltweiten Budgets für Printmedien/i.test(tasks))
    return labelFor(title,'Marketing für Printmedien und internationale Kataloge');
  if(/Marketing/i.test(title)&&/Newslettern/i.test(tasks)&&/Marketingdaten/i.test(tasks))
    return labelFor(title,'Marketing mit Newslettern und Datenanalyse');
  return labelFor(title,factualRole(title,tasks));
}
function liebherrDetail(row,html) {
  const p=pageData(html),j=posting(html),a=j.jobLocation?.address;
  const jobs=p.pageModel?.components?.additionalContent?.filter(c=>c.job);
  const d=jobs?.[0]?.job;
  // The SEO identifier is not the requisition ID. Check the latter against
  // both the result list and employer application URL.
  requireData(jobs?.length===1&&d.jobId===row.id&&d.url==='https://career5.successfactors.eu/career?company=LiMySLive&career_job_req_id='+row.id+'&career_ns=job_application&lang=de_DE'&&
    d.country?.value==='DE'&&a?.addressCountry==='DE'&&a.addressLocality===row.city&&d.site?.label===row.city&&
    j.hiringOrganization?.name===row.company&&d.company?.name===row.company&&d.title===row.title&&j.title===row.title&&
    j.datePosted&&d.createdDateTime?.startsWith(j.datePosted+'T'),'Liebherr Detailzuordnung');
  const tasks=text(j.description).match(/Aufgaben\s+(.+?)\s+(?:Das bring(?:st|en)|Stärken einbringen)/i)?.[1]||'';
  const label=liebherrRole(j.title,tasks);
  const city=row.city==='Ehingen/Donau'?'Ehingen (Donau)':
    row.city==='Biberach'&&a.postalCode==='88400'?'Biberach an der Riß':row.city;
  return {id:row.id,url:row.url,title:label||'Marketing – Aufgaben prüfen',corporate_entity:row.entity,
    needs_detail_review:!label,description:'Aufgaben: '+tasks,language:'de',date_posted:j.datePosted,valid_through:expiry(j.validThrough),
    locations:[{city,country:'DE'}]};
}

function bshList(body) {
  const html=body.match(/<tbody data-turbo="false">([\s\S]*?)<\/tbody>/)?.[1];
  const count=text(body).match(/Es werden (\d+) Stellen angezeigt\./);
  requireData(html&&count&&body.includes('<option selected="selected" value="marketing">Marketing</option>'),'BSH Marketingfilter');
  const items=[...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([,row])=>{
    const m=row.match(/href="\/((\d+)-[a-z0-9-]+)\/de\/job\.html">([^<]+)<\/a>/);
    const city=text(row.match(/<span title="Deutschland: ([^"]+)"/)?.[1]);
    const date=row.match(/class="index-job-portal-valid-from">(\d\d)\.(\d\d)\.(\d{4})</);
    requireData(m&&city&&date,'BSH Stellenkarte');
    return {url:bsh+'/'+m[1]+'/de/job.html',slug:m[1],id:m[2],title:text(m[3]),city,date:date[3]+'-'+date[2]+'-'+date[1]};
  });
  requireData(items.length===+count[1],'BSH Ergebnisse unvollständig');
  return items;
}
function bshDetail(row,html) {
  const j=posting(html),a=j.jobLocation?.[0]?.address;
  requireData(a?.addressLocality===row.city&&a.addressCountry==='DE'&&j.jobLocation.length===1&&
    text(j.title)===row.title&&j.datePosted?.startsWith(row.date+' ')&&j.validThrough&&j.hiringOrganization?.name==='BSH Hausgeräte GmbH'&&
    html.includes('href="'+bsh+'/jobs/'+row.slug+'/job_application/new"'),'BSH Stellenzuordnung');
  const description=text(j.description);
  const tasks=description.match(/folgenden Aufgaben:?\s+(.+?)\s+Dein Profil/i)?.[1]||'';
  const field=/Website-Management/i.test(j.title)&&/\bSEO\b/.test(tasks)&&/\bGEO\b/.test(tasks)&&/Markenwebsites/i.test(tasks)
    ?'SEO und Optimierung von Markenwebsites für KI-Suche':factualRole(j.title,tasks);
  const title=labelFor(j.title,field);
  const hours=description.match(/\| (Teilzeit|Vollzeit) \|/)?.[1];
  return {id:row.id,url:row.url,title:title||'Marketing – Aufgaben prüfen',needs_detail_review:!title,description:'Aufgaben: '+tasks,
    locations:[{city:row.city,country:'DE'}],employment_type:hours||null,language:'de',date_posted:row.date,valid_through:expiry(j.validThrough)};
}
const boards={
  'liebherr-native':[liebherr+'/de-int/karriere/offene-stellen-5370609?filter=2344617153%3B1013841648',liebherrList,liebherrDetail],
  'bsh-hausgeraete':[bsh+'/index?scopes%5Bvacancy.task_area%5D%5B%5D=marketing',bshList,bshDetail]
};
export async function fetchIndustrial(s,client,first,robots){
  const [endpoint,parse,detail]=boards[s.company_id]||[];
  requireData(parse&&endpoint===s.endpoint,'Industrieportal');
  const list=parse(first.body);
  requireData(new Set(list.map(j=>j.id)).size===list.length,'doppelte Industrie-Stellenkennung');
  const items=list.filter(r=>(marketing.test(r.title)||/AB-Tests|Website-Management/i.test(r.title))&&!unrelated.test(r.title));
  const pending=items.filter(r=>parse===liebherrList&&!r.entity);
  const out=await collect(s,client,robots,items.filter(r=>!pending.includes(r)),detail,list.length);
  for(const {id,url} of pending){
    out.jobs.push({id,url,title:'Marketing – Arbeitgeber prüfen',needs_detail_review:true,locations:[]});
    out.observed_ids.push(id);
  }
  return out;
}
