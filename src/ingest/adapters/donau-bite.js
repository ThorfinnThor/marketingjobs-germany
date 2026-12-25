import {plain,hash} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';
import {reusableDetail} from '../detail-cache.js';

// Only previously reviewed employer widgets. The client key is resolved from
// the public widget for this request, never stored in the source or job JSON.
const endpoint='https://jobs.b-ite.com/api/v1/postings/search';
const asc=by=>({by,order:'asc'});
const rule=(widget,host,names,signature,extra={})=>({
  config:'https://cs-assets.b-ite.com/'+widget.replace(':','/jobs-api/')+'.min.js',
  origin:'https://'+host,names,signature,channel:0,sort:asc('title'),filter:{},...extra
});
const rules={
 'werdich':rule('schuhhaus-werdich:zentrale-verwaltung-listing','jobs.werdich.com',
   ['Schuhhaus Werdich GmbH & Co. KG'],'o=0,n="homepage",l="zentrale_und_verwaltung",',
   {filter:{'custom.zuordnung':{in:['zentrale_und_verwaltung']}}}),
 'shopdirect-bohnacker':rule('bohnacker-ladeneinrichtungen:ausbildung-studium-listing','karriere.bohnacker.com',
   ['Bohnacker Ladeneinrichtungen GmbH'],'e=0,i="ausbildung_studium",',
   {sort:asc('custom.prio'),filter:{'custom.zuordnung':{in:['ausbildung_studium']}}}),
 'gustav-gerster':rule('gustav-gerster:gerster-heimtex-listing','karriere.gerster.com',
   ['Gustav Gerster GmbH & Co. KG'],'i=0,o="homepage",r="gerster_heimtex",',
   {filter:{'custom.zuordnung':{in:['gerster_heimtex']}}}),
 'fritz-stiefel':rule('fritz-stiefel:stellen-listing','bewerbermanagement.net',
   ['Fritz Stiefel Industrie-Vertretungen GmbH'],'t=0,o="stellen",',
   {sort:asc('jobSite'),filter:{'custom.zuordnung':{in:['stellen']}}}),
 'gloria-garten':rule('gloria-haus-gartengeraete:stellenangebote','karriere.gloriagarten.de',
   ['GLORIA Haus- und Gartengeräte GmbH'],'e=0,n="stellenangebote",',
   {filter:{'custom.zuordnung':{in:['stellenangebote']}}}),
 'hamburg-media-school':rule('hamburg-media-school:main-listing','jobs.hamburgmediaschool.com',
   ['Hamburg Media School'],'e=0,o="homepage",'),
 'prophete':rule('prophete:main-listing-direkteinstieg-prophete-v5','bewerbung.prophete.de',
   ['Prophete In Moving GmbH'],'i=0,t={titleLabel:"Direkteinstieg",customField1:"Prophete",customField2:"Direkteinstieg"}',
   {filter:{'custom.custom_field1':{in:['Prophete']},'custom.custom_field2':{in:['Direkteinstieg']}}}),
 'autohaus-reisacher':rule('autohaus-reisacher:fach-fuehrugnskraefte-listing','karriere.reisacher.de',
   ['Autohaus Reisacher GmbH'],'o=0,b="homepage",n="fach_fuehrungskraefte",',
   {filter:{'custom.zuordnung_homepage':{in:['fach_fuehrungskraefte']}}}),
 'cortex-biophysik':rule('htp-maximum:main-listing','jobs.htp-maximum.de',
   ['CORTEX Biophysik GmbH','MBRC the ocean GmbH','HTP Maximum GmbH & Co. KG'],
   'i=0,n="homepage",r="htp",',{filter:{'custom.zuordnung':{in:['htp']}}}),
 'wenger-engineering':rule('wenger-engineering:main-listing','karriere.wenger-engineering.com',
   ['Wenger Engineering GmbH'],'i=0,n="homepage",'),
 'systeex':rule('systeex-brandschutzsysteme:main-listing','bewerbung.systeex.de',
   ['Systeex Brandschutzsysteme GmbH','Callies Brandschutzsysteme GmbH','Systeex Elektrotechnik Roegels',
    'GAMA-TRONIK Brandschutzsysteme GmbH','Roediger Vacuum GmbH','Systeex Elektrotechnik Schuster GmbH','HKE Systeex GmbH'],
   'o=0,n="homepage",',{filter:{'custom.standort':{in:[]},'custom.beschaeftigungsart':{in:[]},'custom.firma':{in:[]},'custom.abteilung':{in:[]}}}),
 'harder-logistics':rule('harder-logistics:stellen','bewerbermanagement.net',['HARDER logistics GmbH & Co. KG'],
   'e=5,i="stellen",',{channel:5,filter:{'custom.zuordnung':{in:['stellen']}}}),
 'incatec':rule('incatec-gruppe:main-listing','bewerbermanagement.net',['InCaTec Gruppe GmbH'],'o=0,n="homepage",'),
 'kutzschbach':rule('kutzschbach-innovations:main-listing','karriere.kutzschbach.de',
   ['Kutzschbach INNOVATIONS GmbH','Kutzschbach Electronic GmbH & Co. KG'],'n=0,r="homepage",'),
 'gastromenue':rule('hogaka:gastromenue-stellen-listing','karriere.gastromenue.de',['gastromenü GmbH'],
   'e=0,i="gm1",',{filter:{'custom.zuordnung':{in:['gm1']}}}),
 'hugendubel':rule('hugendubel:main-listing2','karriere.hugendubel.de',
   ['Hugendubel Buchvertrieb GmbH','Hugendubel Digital GmbH & Co. KG','H. Hugendubel GmbH & Co. KG'],
   'var e;e=0,function(',{sort:asc('custom.prio_api')}),
 'munk-ulm':rule('volker-munk-immobilien:main-listing','jobs.munk-ulm.de',
   ['Munk Immobilien GmbH & Co. KG','M [QUADRAT] GmbH Projektmanagement'],'e=0,o="homepage",',{sort:{by:'startsOn',order:'desc'}}),
 'fruchthof':rule('fruchthof-nagel:neu-ulm-listing','karriere.fruchthof.de',['Fruchthof Nagel GmbH (Standort Neu-Ulm)'],
   'e=0,i="homepage",o="neu_ulm",',{sort:asc('custom.prio'),filter:{'custom.standort':{in:['neu_ulm']}}}),
 'robatherm':rule('robatherm:verwaltung-listing','jobs.robatherm.com',['robatherm'],
   'o=0,l=["verwaltung"],n=["berufseinsteige_erfahrene","ausbildung_duales_studium"],s="de"',
   {filter:{'custom.zuordnung':{in:['verwaltung']},'custom.einstiegslevel':{in:['berufseinsteige_erfahrene','ausbildung_duales_studium']}}}),
 'butzbach-gmbh-industrietore':rule('butzbach:karriere-listing','karriere.butzbach.com',['Butzbach GmbH Industrietore'],
   'e=0,i="karriere",o="homepage",',{filter:{'custom.custom_field2':{in:['karriere']}}})
};
const fail=m=>{throw new PartialError('Regionale BITE-Quelle: '+m);};
const text=v=>plain(v).replace(/\s+/g,' ').trim();
function profile(s){
 const p=rules[s.company_id];
 if(!p||p.config!==s.endpoint)fail('nicht bestätigtes Widget');
 return p;
}
export function localBitePage(data,offset,s){
 const p=profile(s),total=data.page?.total;
 if(!Number.isInteger(total)||total<0||total>250||data.page.offset!==offset||!Array.isArray(data.jobPostings)||
    data.jobPostings.length+offset>total||!data.jobPostings.length&&offset<total)fail('unvollständige Suchseite');
 return data.jobPostings.map(j=>{
   const tail=j.id+p.channel;
   if(!/^[a-f0-9]{40}$/.test(j.id)||j.id!==j.rootHash||!text(j.title)||!p.names.includes(j.employer?.name)||
      j.url!==p.origin+'/jobposting/'+tail||j.applyUrl!==p.origin+'/de/jobposting/'+tail+'/apply')
     fail('Stellennummer, Arbeitgeber oder Bewerbungsziel geändert');
   const a=j.address;
   return {id:j.id,title:text(j.title),description:'',url:j.url,apply_url:j.applyUrl,boardEmployer:j.employer.name,
     locations:a?.country==='de'&&a.city?[{city:a.city,country:'DE'}]:[],revision:j.modifiedOn||null,
     valid_through:j.endsOn||null,date_posted:null};
 });
}

export function localBiteDetail(h,row){
 const schemas=[...h.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
   .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const j=schemas[0],a=j?.jobLocation?.address;
 if(!h.includes('</html>')||schemas.length!==1||!h.includes('href="'+row.apply_url+'"')||
    !h.includes('href="'+row.url.slice(0,-1)+'" rel="canonical"')||j.identifier?.value!==row.id||
    j.hiringOrganization?.name!==row.boardEmployer||text(j.title)!==row.title||
    text(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])!==row.title+(row.boardEmployer==='CORTEX Biophysik GmbH'?' '+row.boardEmployer:'')||a?.addressCountry!=='de'||
    !a.addressLocality||a.addressLocality!==row.locations[0]?.city)
   fail('Detail widerspricht der Stellenliste');
 const tasks=text(h.match(/bite-job-posting-identifier="tasks"[^>]*>([\s\S]*?)<\/div>/)?.[1]);
 const profile=text(h.match(/bite-job-posting-identifier="profile"[^>]*>([\s\S]*?)<\/div>/)?.[1]);
 // A distribution channel can close earlier than the canonical posting.
 // Neither date may extend the lifetime supplied by the other.
 const deadlines=[j.validThrough,row.valid_through].filter(Boolean).map(d=>Date.parse(d));
 if(deadlines.some(d=>!Number.isFinite(d)))fail('ungültige Frist');
 // Wenger uses a technical end-of-2100 marker for evergreen positions.
 const end=deadlines.length?new Date(Math.min(...deadlines)).toISOString():null;
 const dates={date_posted:j.datePosted||null,valid_through:row.boardEmployer==='Wenger Engineering GmbH'&&end?.startsWith('2100-12-30')?null:end};
 // Some employers use free-form sections or omit the profile. Never use
 // benefits or the company presentation to qualify such a vacancy.
 if(tasks.length<35)return {...row,...dates,needs_detail_review:true};
 return {...row,...dates,description:'Deine Aufgaben:\n'+tasks+(profile?'\nDein Profil:\n'+profile:'')};
}

export async function fetchLocalBite(s,client,first,robots,previous={},now){
 const p=profile(s),key=first.body.match(/createClient\(\{key:"([^"\s]+)"/)?.[1];
 if(!key||!first.body.includes(p.signature)||!first.body.includes('createSearchConfig({channel:')||
    Object.keys(p.filter).some(f=>!first.body.includes('"'+f+'":{in:')))fail('Widget-Konfiguration geändert');
 await robots(s,endpoint);
 const rows=[];
 let total;
 do{
   const payload={key,channel:p.channel,locale:'de',sort:p.sort,filter:p.filter,page:{offset:rows.length},origin:s.board_url};
   const result=await client.post(endpoint,payload,{hosts:s.allowed_hosts,headers:{'Bite-JobsApi-Client':'v5-20230925-9df79de'}});
   const data=JSON.parse(result.body),page=localBitePage(data,rows.length,s);
   if(total!==undefined&&total!==data.page.total)fail('Anzahl geändert');
   total=data.page.total;
   rows.push(...page);
 }while(rows.length<total);
 const observed_ids=rows.map(j=>j.id);
 if(new Set(observed_ids).size!==total)fail('doppelte Einträge');
 const detail_cache={},reused_ids=[],jobs=[];
 for(const r of rows){
   const study=s.company_id==='shopdirect-bohnacker'&&/^Praxissemester im Bereich E-Commerce$/.test(r.title);
   if((!study&&!shouldFetchMarketingDetail(r.title))||/ausbildung|duales studium/i.test(r.title))continue;
   if(s.discovery_only||s.company_id==='butzbach-gmbh-industrietore'||!r.locations.length||
      s.company_id==='systeex'&&r.boardEmployer!=='Systeex Brandschutzsysteme GmbH'||
      s.company_id==='cortex-biophysik'&&r.boardEmployer!=='CORTEX Biophysik GmbH'){
     jobs.push({...r,needs_detail_review:true});continue;
   }
   if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
   await robots(s,r.url);
   const detail=await client.get(r.url,{hosts:s.allowed_hosts});
   const job=localBiteDetail(detail.body,r);
   if(study)job.employment_type='Praktikum';
   jobs.push(job);
   if(!job.needs_detail_review)detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return {status:'complete',jobs,observed_ids,reused_ids,detail_cache,raw_count:total,etag:null,last_modified:null};
}
