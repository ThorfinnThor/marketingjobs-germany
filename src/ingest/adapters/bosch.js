import {requireData,text,expiry} from './corporate.js';

// Individual public vacancy links on the employer's actual application host.
// No credentials, protected search API, inferred tenant or candidate pages.
// A reviewed set is not a full list of current openings at Bosch.
const entities={
  'bosch-native':'Robert Bosch GmbH',
  'bosch-rexroth':'Bosch Rexroth AG',
  'bosch-thermotechnik':'Bosch Thermotechnik GmbH'
};
function field(title,tasks) {
  if(!/praktikum/i.test(title)||!/marketing/i.test(title))return null;
  if(/performance marketing/i.test(title)&&/Google Ads/i.test(tasks)&&/Meta Ads/i.test(tasks)&&/kampagn/i.test(tasks))
    return 'Performance Marketing mit Google Ads und Meta Ads';
  if(/Trainings/i.test(title)&&/Bewerbung von Trainings/i.test(tasks)&&/Newsletter/i.test(tasks)&&/Social Media/i.test(tasks))
    return 'Marketing für Kundenschulungen und Trainingsorganisation';
  if(/Car Service/i.test(title)&&/Marketingkampagnen/i.test(tasks)&&/digitalmarketing/i.test(tasks))
    return 'Digital Marketing für das Werkstattnetz';
  if(/Werkstattkonzepte/i.test(title)&&/eigene Marketingkampagnen/i.test(tasks))
    return 'Marketing für Werkstätten und Markenauftritt';
  return null;
}

export function boschDetail(row,job,entity) {
  requireData(job.uuid===row.uuid&&job.applyUrl===row.url&&job.company?.name==='Bosch Group'&&
    typeof job.isApplyAvailable==='boolean','Bosch Stellenidentität oder Status');
  if(!job.isApplyAvailable)return {closed:true};
  const tasks=text(job.content?.sections?.jobDescription?.text);
  const city=job.jobAdLocation?.match(/(?:^|, )\d{5} ([^,]+)(?:, BW)?, Deutschland$/)?.[1];
  requireData(entity&&job.jobFields?.some(f=>f.label==='Legal Entity'&&f.value===entity)&&city&&
    city===row.locality&&job.jobAdLanguageCode==='de'&&job.jobTitle&&job.postedDate&&tasks,'Bosch Gesellschaft, Ort oder Aufgaben');
  const label=field(job.jobTitle,tasks);
  return {id:row.id,url:row.url,title:label?'Praktikum – '+label:'Marketing – Stellenprofil prüfen',
    needs_detail_review:!label,description:'Aufgaben: '+tasks,language:'de',
    locations:[{city:city==='Wernau (Neckar)'?'Wernau':city,country:'DE',...(city==='Wernau (Neckar)'?{region:'Baden-Württemberg'}:{})}],
    employment_type:['Vollzeit','Teilzeit'].includes(job.employmentType)?job.employmentType:null,
    date_posted:job.postedDate,valid_through:expiry(job.validThrough)};
}

export async function fetchBosch(s,client,robots) {
  const links=s.reviewed_postings,entity=entities[s.company_id];
  requireData(entity&&links?.length&&links.length<=30&&links[0].url===s.endpoint&&
    new Set(links.map(l=>l.id)).size===links.length,'Bosch Quellenkonfiguration');
  const jobs=[],closed_ids=[],observed_ids=[];
  for(const row of links){
    requireData(/^https:\/\/jobs\.smartrecruiters\.com\/BoschGroup\/(\d+)-[a-z0-9-]+$/.exec(row.url)?.[1]===row.id&&
      /^https:\/\/jobs\.bosch\.com\/de\/job\/REF\d+[A-Z]-[a-z0-9-]+$/.test(row.evidence)&&row.uuid&&row.id&&row.locality,'Bosch Direkteinstieg');
    await robots(s,row.url);
    let response;
    try{response=await client.get(row.url,{hosts:s.allowed_hosts});}
    catch(e){
      if(e.message==='HTTP 410'){closed_ids.push(row.id);continue;}
      if(e.message==='HTTP 404')continue; // standard two-successful-snapshots rule
      throw e;
    }
    const job=boschDetail(row,JSON.parse(response.body),entity);
    if(job.closed)closed_ids.push(row.id);
    else {jobs.push(job);observed_ids.push(row.id);}
  }
  return {status:'complete',jobs,observed_ids,closed_ids,raw_count:observed_ids.length+closed_ids.length};
}
