import {collect,expiry,factualRole,labelFor,marketing,posting,requireData,text,unrelated} from './corporate.js';
import {decode} from '../../lib/safe.js';

const boards={
  'porsche-de':{api:'porsche-beesite-production-gjb.app.beesite.de',prefix:'https://jobs.porsche.com/index.php?ac=jobad&id=',
    parent:'porsche-ag',employers:{'Dr. Ing. h.c. F. Porsche AG':'porsche-ag','Porsche Leipzig GmbH':'porsche-leipzig'}},
  'daimler-truck-de':{api:'global-jobboard-api-jobsearch.daimlertruck.com',prefix:'https://jobsearch.daimlertruck.com//index.php?ac=jobad&id=',
    parent:'daimler-truck',employers:{'Daimler Truck AG':'daimler-truck','Daimler Buses GmbH':'daimler-buses'}}
};

// Same public employer search widget, distinct tenants. The channel is set
// by the public form. Only the German country facet (46) is requested.
export function automotiveEndpoint(template) {
  const {api}=boards[template];
  const query={LanguageCode:'DE',SearchParameters:{FirstItem:1,CountItem:1000,
    Sort:[{Criterion:'PublicationStartDate',Direction:'DESC'}],
    MatchedObjectDescriptor:['ID','PositionTitle','PositionURI','PositionLocation.CityName','ParentOrganizationName','PositionLocation.Country']},
    SearchCriteria:[{CriterionName:'PublicationChannel.Code',CriterionValue:['12']},{CriterionName:'PositionLocation.Country',CriterionValue:['46']}]};
  return 'https://'+api+'/search/?data='+encodeURIComponent(JSON.stringify(query));
}

export function automotiveList(payload,template) {
  const {prefix,employers}=boards[template];
  const data=payload.SearchResult,rows=data?.SearchResultItems;
  requireData(Array.isArray(rows)&&rows.length===data.SearchResultCount&&rows.length===data.SearchResultCountAll&&
    payload.LanguageCode==='DE'&&rows.length<=1000,'GJB Trefferzahl stimmt nicht');
  const seen=new Set(),items=[];
  for(const entry of rows){
    const row=entry.MatchedObjectDescriptor;
    const {ID:id,PositionTitle:title,PositionURI:url,PositionLocation:locations,ParentOrganizationName:company,PublicationStartDate:posted}=row||{};
    requireData(/^\d+$/.test(id)&&id===entry.MatchedObjectId&&!seen.has(id)&&url===prefix+id&&title&&company&&
      Array.isArray(locations)&&locations.some(p=>p.Country==='46')&&/^\d{4}-\d\d-\d\d$/.test(posted),'GJB Stellenidentität oder Land');
    seen.add(id);
    if(!Object.hasOwn(employers,company)||!marketing.test(title)||unrelated.test(title))continue;
    items.push({id,title,url,posted,company,entity:employers[company],cities:locations.filter(p=>p.Country==='46').map(p=>p.CityName)});
  }
  return {count:rows.length,items};
}

function porsche(row,html) {
  const {id,url,company,cities,posted,entity}=row;
  const title=text(html.match(/<h1[^>]*id="skip-to-main-heading"[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
  const city=text(html.match(/<b>Einsatzort:\s*<\/b>([^<]*)/i)?.[1]);
  const organization=text(html.match(/<b>Gesellschaft:\s*<\/b>([^<]*)/i)?.[1]);
  requireData(title===text(row.title)&&organization===company&&cities.length===1&&city&&
    (city===cities[0]||city==='Stuttgart-Zuffenhausen'&&cities[0]==='Zuffenhausen')&&
    html.includes('Job-Code: J'+id.padStart(9,'0')+'</div>')&&
    decode(html).includes('href="/index.php?ac=application&jobad_id='+id+'"'),'Porsche Detail oder Bewerbung');
  const tasks=text(html.match(/<h2[^>]*>Was erwartet (?:dich|Sie)\?<\/h2>([\s\S]*?)<h2\b/i)?.[1]);
  const field=/Sonderwunsch.*Marketing/i.test(title)&&/markenadäquater Kommunikationsstrategien/i.test(tasks)&&/Markteinführungen/i.test(tasks)
    ?'Markenmarketing für Sondermodelle und Klassiker':factualRole(title,tasks);
  const own=labelFor(title,field);
  return {id,url,corporate_entity:entity,title:own||'Marketing – Aufgaben prüfen',needs_detail_review:!own,
    locations:[{city:city==='Zuffenhausen'||city==='Stuttgart-Zuffenhausen'?'Stuttgart':city,country:'DE'}],
    date_posted:posted,description:'Aufgaben: '+tasks,
    employment_type:html.includes('<b>Arbeitszeit: </b>Vollzeit</p>')?'Vollzeit':null};
}

function truck(row,html) {
  const job=posting(html);
  const addresses=[].concat(job.jobLocation||[]).map(l=>l.address).filter(a=>a?.addressCountry==='DE');
  requireData(html.includes('name="jobad_id" value="'+row.id+'"')&&job.hiringOrganization?.name===row.company&&
    text(job.title)===text(row.title)&&job.datePosted===row.posted&&job.validThrough&&job.directApply===true&&
    addresses.length&&addresses.every(a=>a.addressLocality&&row.cities.includes(a.addressLocality))&&
    /^\d+$/.test(job.identifier?.value)&&html.includes('/job/'+job.identifier.value+'/apply/'),'Daimler Truck Detail oder Bewerbung');
  const description=text(decode(job.description));
  const tasks=description.match(/DAS ERWARTET DICH\s+(.+?)DAS BRINGST DU MIT/i)?.[1]||'';
  const own=labelFor(job.title,factualRole(job.title,tasks));
  return {id:row.id,url:row.url,title:own||'Marketing – Aufgaben prüfen',corporate_entity:row.entity,
    date_posted:job.datePosted,valid_through:expiry(job.validThrough),description:'Aufgaben: '+tasks,
    needs_detail_review:!own,employment_type:job.employmentType==='FULL_TIME'?'Vollzeit':null,
    locations:addresses.map(a=>({city:a.addressLocality,country:'DE'}))};
}

export async function fetchAutomotive(s,client,first,robots) {
  const key=s.detail_template,config=boards[key];
  requireData(s.endpoint===automotiveEndpoint(key)&&s.company_id===config.parent,'GJB Quelle');
  const {count,items}=automotiveList(JSON.parse(first.body),key);
  return collect(s,client,robots,items,key==='porsche-de'?porsche:truck,count);
}
