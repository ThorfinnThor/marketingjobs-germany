import {plain,decode} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

const label=x=>plain(x||'').replace(/[\u200b\u00ad]/g,'').replace(/\s+/g,' ').trim();
const visible=h=>h.replace(/<(script|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
const fail=m=>{throw new PartialError('Agenturportal: '+m);};
export function langenauJobs(html,s){
 const root='https://lea-napierala.de/jobs',h=visible(html);
 if(s.company_id!=='lea-napierala'||s.board_url!==root||s.endpoint!==root||!s.allow_source_sections||
    !h.includes('rel="canonical" href="'+root+'"')||!h.includes('</html>'))fail('Langenau: Jobseite verändert');
 // The next list advertises filled roles for future expressions of interest.
 const section=h.match(/<h2[^>]*>offene stellen<\/h2>\s*<ul class="numbered-list"[^>]*>([\s\S]*?)<\/ul>\s*<h2[^>]*>gerade besetzt/);
 const choices=h.match(/<form method="post" action="\/jobs"[^>]*>[\s\S]*?<select id="blitzbewerbung-stelle" name="stelle">([\s\S]*?)<\/select>/);
 if(!section||!choices||!h.includes('id="blitz"'))fail('Langenau: offene Stellen und Bewerbung nicht bestätigt');
 const cards=[...section[1].matchAll(/<li id="(job-[a-z-]+)" class="numbered-row"[^>]*>([\s\S]*?)<\/li>/g)];
 if(!cards.length||new Set(cards.map(m=>m[1])).size!==cards.length||
   (section[1].match(/<li\b/g)||[]).length!==cards.length)fail('Langenau: unvollständige Übersicht');
 return cards.map(([,id,body])=>{
   const title=label(body.match(/<h3>([^<]+)<\/h3>/)?.[1]);
   if(!title||!body.includes('href="#blitz"')||!choices[1].includes('value="'+title+'"'))fail('Langenau: Bewerbungsoption fehlt');
   const card={id,title,url:root+'#'+id,section_id:id,locations:[],description:''};
   if(!shouldFetchMarketingDetail(title))return card;
   const role=body.match(/<p class="kicker">wmd \/\/ vollzeit oder teilzeit \/\/ langenau \+ remote-anteil<\/p>\s*<p>([^<]{40,})<\/p>/);
   if(!role||id!=='job-content'||title!=='content creator:in social media')fail('Langenau: Stellenprofil prüfen');
   return {...card,title:'Content Creator:in Social Media (w/m/d)',locations:[{city:'Langenau',country:'DE'}],
     language:'de',remote_type:'Hybrid',employment_type:'Voll- oder Teilzeit',description:'Deine Aufgaben:\n'+label(role[1])};
 });
}
export function alpJobs(html,s){
 const root='https://alpstuermer.de/jobs/',h=visible(html);
 if(s.company_id!=='alpstuermer'||s.board_url!==root||s.endpoint!==root||!s.allow_source_sections||
    !h.includes('rel="canonical" href="'+root+'"')||!h.includes('</html>'))fail('ALPSTÜRMER: Jobseite verändert');
 const entries=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
   .flatMap(m=>JSON.parse(m[1])['@graph']||[]).filter(j=>j['@type']==='JobPosting');
 const cards=[...h.matchAll(/<details class="stelle" id="([a-z-]+)">([\s\S]*?)<\/details>/g)];
 const form=h.match(/<form [^>]+action="\/formular\.php"[^>]*>([\s\S]*?)<\/form>/)?.[1];
 if(!form||!cards.length||cards.length!==entries.length||new Set(cards.map(m=>m[1])).size!==cards.length||
    cards.length!==(h.match(/<details class="stelle"/g)||[]).length)fail('ALPSTÜRMER: unvollständige Übersicht');
 return cards.map(([,id,body])=>{
   const url=root+'#'+id,j=entries.find(x=>x['@id']===url);
   const title=label(body.match(/<span class="stelle__name">([^<]+)<\/span>/)?.[1]);
   if(!title||j?.title!==title||j.hiringOrganization?.name!=='ALPSTÜRMER'||j.hiringOrganization.sameAs!=='https://alpstuermer.de/'||
      !form.includes('value="'+title+'"')||!/href="mailto:[^"]+">\s*Auf diese Stelle bewerben/.test(body))fail('ALPSTÜRMER: Bewerbung prüfen');
   const card={id,title,url,section_id:id,locations:[],description:''};
   if(!shouldFetchMarketingDetail(title))return card;
   const duties=label(j.description).match(/Deine Aufgaben\s+(.+?)\s+Das solltest du mitbringen\s+(.+?)\s+Was wir bieten/);
   if(!duties||!j.validThrough||!j.datePosted||j.jobLocationType!=='TELECOMMUTE'||j.applicantLocationRequirements?.name!=='DE'||
     j.applicantLocationRequirements['@type']!=='Country'||!body.includes('class="stelle__ort">Remote</span>'))fail('ALPSTÜRMER: Profil oder Land prüfen');
   return {...card,locations:[{country:'DE'}],eligible_countries:['DE'],language:'de',remote_type:'Remote',
     date_posted:j.datePosted,valid_through:j.validThrough,employment_type:j.employmentType==='FULL_TIME'?'Vollzeit':null,
     description:'Deine Aufgaben:\n'+duties[1]+'\nDein Profil:\n'+duties[2]};
 });
}
export function karlsruheJobs(html,s){
 const root='https://we-make-marketing.com/karriere',h=visible(html);
 if(s.company_id!=='we-make-marketing'||s.board_url!==root||s.endpoint!==root||!s.allow_source_sections||
    !h.includes('rel="canonical" href="'+root+'"')||!h.includes('id="bewerbung"')||
    !h.includes('Offene Stellen')||!h.includes('</html>')||h.includes('rel="next"'))fail('Karlsruhe: Jobseite verändert');
 const cards=[...h.matchAll(/<details class="wk-job" id="([a-z0-9-]+)">([\s\S]*?)<\/details>/g)];
 if(!cards.length||new Set(cards.map(m=>m[1])).size!==cards.length||
    cards.length!==(h.match(/class="wk-job-title /g)||[]).length)fail('Karlsruhe: unvollständige Stellenliste');
 return cards.map(([,id,body])=>{
   const title=label(body.match(/class="wk-job-title [^"]+">([^<]+)<\/span>/)?.[1]);
   const choice=label(body.match(/href="#bewerbung" data-wk-job="([^"]+)"/)?.[1]);
   if(!title||!choice||!h.includes('data-input="Stelle" data-value="'+choice+'"'))fail('Karlsruhe: Bewerbungsoption fehlt');
   const card={id,title,url:root+'#'+id,section_id:id,locations:[],description:''};
   if(!shouldFetchMarketingDetail(title))return card;
   const t=label(body),parts=t.match(/Was Du bei uns machst (.+?) Was Du mitbringst (.+?) Gehalt /);
   if(title!==choice+' (m/w/d)'||!parts||parts[1].length<40||parts[2].length<20||
      !t.includes('Vollzeit oder Teilzeit · Remote möglich')||
      !t.includes('Arbeitsort Remote oder im Büro in Karlsruhe Start Ab sofort'))fail('Karlsruhe: neues Stellenprofil prüfen');
   return {...card,locations:[{city:'Karlsruhe',country:'DE'}],language:'de',
     employment_type:'Voll- oder Teilzeit',remote_type:'Remote',
     description:'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2]};
 });
}
const profiles={
 bayerwaldzahn:{maxCards:40,url:'https://bayerwaldzahn-mvz.de/karriere/stellenangebote/',city:'Tittling',name:/Jobs bei Bayerwaldzahn/,employer:/^Bayerwaldzahn MVZ GmbH$/,apply:/Jetzt bewerben/,
   marker:/id="job-title-\d+"/g,link:/<h5><a href="([^"]+)" id="job-title-\d+" target="_self"><span>([^<]+)<\/span><\/a><\/h5>/g},
 'boutique-agency':{url:'https://www.the-boutique-agency.de/de/karriere',city:'München',name:/The Boutique Agency/,apply:/Jetzt bewerben!/,
   marker:/<a href="\/de\/karriere\/stellenangebote\//g,
   link:/<a href="(\/de\/karriere\/stellenangebote\/[a-z-]+)"\s+class="level-3\s*"\s*>\s*· ([^<]+)<\/a>/g},
 ironshark:{url:'https://www.ironshark.de/karriere/',city:'Jena',name:/IronShark/,employer:/^IronShark GmbH$/,apply:/So sieht der Bewerbungsprozess aus/,
   marker:/<a class="ubtn-link /g,
   link:/<h2 style="font-size: (?:18|20)px;text-align: center" class="vc_custom_heading[^"]*"[^>]*>([^<]+)<\/h2>(?:(?!<h2|<a class="ubtn-link )[\s\S]){1,1100}<a class="ubtn-link [^"]+" href="([^"]+)"/g},
 onetwosocial:{url:'https://www.1-2-social.de/karriere/',city:'München',name:/OneTwoSocial/,apply:/Wir freuen uns auf deine Bewerbung!/,
   marker:/job type-job status-publish/g,link:/<a class="darken embed-responsive-item" href="(https:\/\/www\.1-2-social\.de\/jobs\/[^"]+)"[^>]*>\s*<div class="entry-summary">\s*<h3 class="entry-title">([^<]+)<span class="gender">/g},
 yaez:{url:'https://yaez.com/jobs',city:'Stuttgart',name:/Agentur YAEZ/,employer:/^YAEZ GmbH$/,apply:/Jetzt bewerben/,
   marker:/<a href="https:\/\/yaez\.com\/jobs\//g,link:/<a href="(https:\/\/yaez\.com\/jobs\/[^"]+)"><span class="p-t-p1">([^<]+)<\/span>/g},
 ajaska:{url:'https://ajaska.de/karriere/',city:'München',name:/Ajaska/,apply:/Jetzt bewerben/,
   marker:/class="jobcard__title"/g,link:/class="jobcard__title">([^<]+)<\/div><div class="jobcard__meta"><span class="jobcard__chip is-live">Live<\/span><span class="jobcard__chip">München<\/span><span class="jobcard__chip">[^<]+<\/span><\/div><\/div><div class="jobcard__cta"><a href="([^"]+)"/g},
 trustfactory:{url:'https://trustfactory.de/karriere/',city:'Mannheim',name:/Trustfactory/,employer:/^Trustfactory$/,apply:/Jetzt bewerben/,
   marker:/class="kr-job"/g,link:/<a class="kr-job" href="([^"]+)"><span class="kr-job-dept">[^<]+<\/span><span class="kr-job-title">([^<]+)<\/span>/g},
 tprime:{url:'https://www.tprime.de/karriere/',city:'Augsburg',name:/tprime/,employer:/^tprime IT GmbH$/,apply:/Jetzt bewerben, dein Lebenslauf reicht/,
   marker:/<a href="\/karriere\/[^"]+" class="group flex flex-col gap-2/g,link:/<a href="(\/karriere\/[^"]+)" class="group flex flex-col gap-2[^"]+">\s*<span class="min-w-0">\s*<span class="block font-aeonik[^"]+">([^<]+)<\/span>/g},
 dreikon:{url:'https://www.dreikon.de/agentur/karriere/',city:'Münster',name:/Werbeagentur Münster/,employer:/^DREIKON GmbH & Co\. KG$/,apply:/So sieht der Bewerbungsprozess/,
   marker:/class="teaser--image-link"/g,link:/<a href="(https:\/\/www\.dreikon\.de\/agentur\/karriere\/[^"]+)" title="([^"]+)" class="teaser--image-link">/g},
 proficio:{url:'https://proficio.de/karriere/',city:'München',name:/Proficio/,apply:/Jetzt bewerben als/i,
   marker:/class="stretched-link inline focus-visible:outline-none"/g,link:/<a href="([^"]+)" class="stretched-link inline focus-visible:outline-none">([\s\S]*?)<\/a>/g},
 analyticaa:{url:'https://www.analyticaa.com/online-marketing-karriere/',city:'München',name:/AnalyticaA/i,employer:/^AnalyticaA( GmbH)?$/,apply:/jetzt bewerben/i,
   marker:/<a class="job"/g,link:/<a class="job" href="([^"]+)">\s*<span[^>]*>([^<]+)<\/span>/g},
 echomotion:{url:'https://echomotion.ai/karriere/',city:'München',name:/Echomotion/,employer:/^Echomotion GmbH$/,apply:/Bewirb dich in einer Minute/i,
   marker:/class="ed-card kr-job"/g,link:/<a href="([^"]+)" class="ed-card kr-job"[^>]*>[\s\S]*?<h2 class="kr-job__title"[^>]*>([\s\S]*?)<\/h2>/g},
 nakaryu:{url:'https://nakaryu.de/jobs/',city:'Schwaig',name:/Nakaryu/,employer:/^Nakaryu GmbH$/,apply:/Bewirb dich jetzt/i,
   marker:/<a href="https:\/\/nakaryu\.de\/jobs\/[^"]+" target="_self" data-lb-index="\d+"/g,link:/<a href="(https:\/\/nakaryu\.de\/jobs\/([a-z0-9-]+)\/)" target="_self" data-lb-index="\d+">/g},
 properform:{url:'https://www.properform.de/karriere/',city:'Wiesbaden',name:/ProPerform/,employer:/^ProPerform Online-Marketing GmbH$/,apply:/Jetzt bewerben/i,
   marker:/id="job-title-\d+"/g,link:/<h5><a href="([^"]+)" id="job-title-\d+"[^>]*><span>([^<]+)<\/span><\/a>/g},
 'purple-people':{url:'https://www.purple-people.de/karriere',city:'Augsburg',name:/Purple People in Augsburg/,employer:/^Purple People$/,apply:/Direkt bewerben/i,
   marker:/class="karriere_item w-inline-block"/g,link:/<a [^>]+href="([^"]+)" class="karriere_item w-inline-block">[\s\S]*?<div class="heading-style-h3">([\s\S]*?)<\/div>/g}
};
function profile(s){
 const p=Object.hasOwn(profiles,s.company_id)&&profiles[s.company_id];
 if(!p||s.endpoint!==p.url||s.board_url!==p.url)fail('unbekanntes Portal');
 return p;
}
export function southAgencyCards(html,s){
 const p=profile(s),h=visible(html),ids=new Set();
 if(!p.name.test(label(h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]))||
    !h.includes('</html>')||/rel="next"|weitere Stellen laden|mehr Stellen anzeigen/i.test(h))fail('Liste nicht bestätigt');
 const cards=[...h.matchAll(p.link)].map(([,href,text])=>{
   if(['ajaska','ironshark'].includes(s.company_id))[text,href]=[href,text];
   const url=new URL(decode(href),p.url),id=url.pathname.split('/').filter(Boolean).at(-1);
   const title=label(text);
   if(s.company_id==='boutique-agency'){
     if(!title||!id||ids.has(id))fail('München: Jobnavigation verändert');
     ids.add(id);
     return {id,title,url:url.href};
   }
   if(s.company_id==='ironshark'&&url.href==='https://www.ironshark.de/wp-content/uploads/2018/08/softwaretester-qa-2018-8-17.pdf'&&title==='Software-Tester QA'){
     if(ids.has(id))fail('IronShark: doppelter PDF-Verweis');
     ids.add(id);
     return {id,title,url:url.href};
   }
   if(!title||!id||ids.has(id)||url.origin!==new URL(p.url).origin||url.search||url.hash||url.username||url.password||
      !/^\/(?:(?:agentur\/)?karriere\/|jobs?\/)?[a-z0-9-]+\/?$/.test(url.pathname))fail('Stellenkarte geändert');
   ids.add(id);
   // Nakaryu's image grid has slugs only. Use these for selection, never as job titles.
   return {id,title:s.company_id==='nakaryu'?title.replaceAll('-',' '):title,url:url.href};
 });
 if(!cards.length||cards.length!==(h.match(p.marker)||[]).length||cards.length>(p.maxCards??25))fail('Anzahl ungeprüft');
 return cards;
}

function sections(company,id,t){
 if(company==='bayerwaldzahn'){
   const m=t.match(/Dein Profil: (.+?) Deine Aufgaben: (.+?) Gute Gründe, warum Du bei Bayerwaldzahn arbeiten solltest!/);
   if(!m||m[1].length<40||m[2].length<40)fail('Bayerwaldzahn: Aufgaben oder Profil fehlen');
   return 'Deine Aufgaben:\n'+m[2]+'\nDein Profil:\n'+m[1];
 }
 if(company==='boutique-agency'){
   const trainee=id==='seo-geo-trainee';
   const m=trainee?t.match(/Das erwartet dich in der Rolle: (.+?) was wir suchen Das bringst du mit: (.+?) WARUM ZU THE BOUTIQUE AGENCY\?/):
     t.match(/Das bringst du mit (.+?) Bewirb dich jetzt! Das erwartet dich in der Rolle (.+?) WARUM ZU THE BOUTIQUE AGENCY\?/);
   if(!m||m[1].length<60||m[2].length<60)fail('München: Aufgaben und Profil prüfen');
   return 'Deine Aufgaben:\n'+m[trainee?1:2]+'\nDein Profil:\n'+m[trainee?2:1];
 }
 const formats={
   ironshark:/Dein Aufgabenbereich bei uns (.+?) Das solltest du mitbringen (.+?) Weiterbildungsbudget/,
   onetwosocial:/WAS DU BEI UNS MACHST (.+?) WAS DU MITBRINGST (.+?) WAS DICH BEI UNS ERWARTET/,
   yaez:/Das sind deine Aufgaben: (.+?) Das bringst du mit: (.+?) Das bieten wir dir:/,
   ajaska:/Das sind deine Aufgaben (.+?) Das erwarten wir von dir (.+?) (?:Nice to have|Deine Bewerbung|Tech-Stack)/,
   tprime:/Was sind deine Aufgaben\? (.+?) Was bringst du mit\? (.+?) Was bieten wir dir\?/,
   trustfactory:/Deine Aufgaben (.+?) Dein Profil Passt du zu uns\? Das bringst du mit (.+?) Warum Trustfactory/,
   dreikon:/(?:Deine Aufgaben als|So läuft deine 12-monatige Ausbildung als) (.+?) (?:Dir fehlt es noch an Erfahrung.+? )?Das bringst du mit (.+?) So sieht der Bewerbungsprozess/,
   proficio:/Deine Aufgaben (.+?) Deine Qualifikationen (.+?) Was wir bieten/,
   echomotion:/Deine Aufgaben (.+?) Dein Profil (.+?) Was wir bieten/,
   nakaryu:/Deine Aufgaben im Praktikum (.+?) Was du mitbringst (.+?) Was dich erwartet/,
   properform:/Zuständigkeiten \/ Hauptaufgaben (.+?) Qualifikationen \/ Anforderungen (.+?) Arbeitgeber Arbeitspensum/,
   'purple-people':/Deine Rolle bei uns: (.+?) Was du mitbringst: (.+?) Wie wir zusammenarbeiten:/,
   analyticaa:id.startsWith('ai-sea-')?/So arbeiten wir 2027\. (.+?) Das bringst du mit (.+?) Das bieten wir/:
     id.startsWith('sea-consultant-')?/Die Aufgaben (.+?) Was die Arbeit bei uns ausmacht .+? Ideale Voraussetzungen (.+?) Was für die Arbeit bei uns spricht/:
     /Die Aufgaben (.+?) Das Profil (.+?) Unser Angebot/
 };
 const m=t.match(formats[company]);
 if(!m||m[1].length<40||m[2].length<20)fail('Abschnittswechsel '+company);
 return 'Deine Aufgaben:\n'+m[1]+'\nDein Profil:\n'+m[2];
}

export function southAgencyJob(html,card,s){
 const p=profile(s),company=s.company_id,h=visible(html),t=label(h);
 const canonical=decode(h.match(/<link rel="canonical" href="([^"]+)"/i)?.[1]||'');
 const heading=label(h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
 if(!h.includes('</html>')||!p.apply.test(t)||/Stelle (?:ist )?(?:bereits besetzt|nicht mehr verfügbar)/i.test(t))fail('Bewerbungsweg oder Status prüfen');
 const records=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .flatMap(m=>{const x=JSON.parse(m[1]);return x['@graph']||x;}).filter(j=>j['@type']==='JobPosting');
 const j=records[0],address=j?.jobLocation?.address;
 if((canonical||j?.url)!==card.url||j?.url&&j.url!==card.url)fail('Detailziel unbestätigt');
 let title=card.title,verified_agency,employment;
 if(company==='boutique-agency'){
   // Use the listing and the visible H1. The SEO trainee page still has an older HTML title.
   const trainee=card.id==='seo-geo-trainee';
   const expected=trainee?'Trainee SEO & GEO':'(Senior) SEA Consultant Data & Tracking';
   const line=trainee?'in München | Vollzeit':'in München/hybrid möglich | Vollzeit oder Teilzeit';
   if(records.length||(!trainee&&card.id!=='sea-consultant-data-tracking')||expected!==title||
      heading!==title+' (m/w/d)'||!t.includes(heading+' '+line)||
      !h.includes('job-apply__button"><a href="mailto:jobs@the-boutique-agency.de?subject='))fail('München: Titel, Bewerbung oder Arbeitsort');
   return {id:card.id,title:heading,url:card.url,locations:[{city:p.city,country:'DE'}],language:'de',
     employment_type:trainee?'Vollzeit':'Voll- oder Teilzeit',remote_type:!trainee||t.includes('Homeoffice-Option')?'Hybrid':null,
     description:sections(company,card.id,t)};
 }else if(company==='onetwosocial'){
   if(records.length||heading!=='Job im Social Media '+title||!t.includes('Standort: München')||
      !h.includes('href="mailto:working@1-2-social.de"'))fail('OneTwoSocial: Titel, Bewerbung oder Ort');
 }else if(company==='ajaska'){
   const work=t.match(/Aktiv · live 📍 München (Vollzeit|Werkstudent|Praktikum)(?: · vor Ort)? (Ajaska GmbH|Einfach zum Angebot GmbH) /);
   if(records.length||heading!==title||!work||!h.includes('mailto:jobs@ajaska.de')||!s.agency_companies?.[work[2]])fail('Ajaska: Status oder Gesellschaft');
   [,employment,verified_agency]=work;
 }else if(company==='proficio'){
   if(records.length||heading!==title||!t.includes('Ort: München')||!h.includes('mailto:'))fail('Proficio: Titel oder Ort');
 }else{
   if(records.length!==1||!p.employer.test(j.hiringOrganization?.name)||!j.title||address?.addressLocality!==p.city||
      !['DE','Deutschland'].includes(address.addressCountry)||!Number.isFinite(Date.parse(j.datePosted))||
      (j.validThrough&&!Number.isFinite(Date.parse(j.validThrough))))fail('Stellen-Metadaten prüfen');
   const schema=label(j.title);
   if(company==='bayerwaldzahn'){
     if(schema!==title||address.addressRegion!=='Bayern'||address.postalCode!=='94104'||!t.includes('Stellenbezeichnung '+title+' Beschreibung')||
        !t.includes('Tittling, Bayern, 94104, Deutschland Arbeitspensum Vollzeit')||
        !h.includes('<form id="jobs-modal-form" method="post"')||
        !Array.isArray(j.employmentType)||j.employmentType.length!==1||j.employmentType[0]!=='FULL_TIME')
       fail('Bayerwaldzahn: Stellenbezeichnung, Ort oder Bewerbung prüfen');
     employment='Vollzeit';
   }else if(company==='ironshark'){
     if(schema!==title||heading!==title||!j.validThrough||!t.includes('Büro in Jena oder Homeoffice')||
        !h.includes('<form action="'+new URL(card.url).pathname+'#wpcf7-')||!h.includes('type="file"')||
        !t.includes('Voll- oder Teilzeit')||j.employmentType!=='FULL_TIME, PART_TIME')fail('IronShark: Titel, Ort oder Bewerbung');
     employment='Voll- oder Teilzeit';
   }else if(company==='yaez'){
     if(heading!==title||schema!==title||!t.includes('· Stuttgart')||!decode(h).includes('href="mailto:jobs@yaez.com"'))fail('YAEZ: Bewerbung oder Ort');
     if(t.includes('Pflichtpraktikum'))employment='Praktikum';
   }else if(company==='trustfactory'){
     if(!heading.endsWith(title)||schema!==title||!j.validThrough||!h.includes('<form')||!t.match(/Standort (?:Raum )?Mannheim/))fail('Trustfactory: Bewerbung');
   }else if(company==='tprime'){
     if(heading!==title||schema!==title||!t.includes('Standort Augsburg')||!h.includes('mailto:'))fail('tprime: Standort');
   }else if(company==='dreikon'){
     if(schema!==title||!(heading===title||title==='SEO / GEO Manager (m/w/d)'&&heading==='Senior SEO /GEO Manager (m/w/d)')||
        !t.includes('in Münster')||!h.includes('<form'))fail('DREIKON: Titel');
     title=heading;
     if(Array.isArray(j.employmentType))employment=j.employmentType.includes('PART_TIME')?'Voll- oder Teilzeit':'Vollzeit';
   }else if(company==='analyticaa'){
     // The employer uses SEA Manager in schema, SEA Consultant in the list and H1.
     if(!heading.startsWith(title)||schema!==title&&!(title==='SEA Consultant (m/w/d)'&&schema==='SEA Manager (m/w/d)'))fail('AnalyticaA: Titel');
   }else if(company==='purple-people'){
     if(title!=='SEO & Performance Marketing Manager:in (m/w/d)'||schema!==heading||
        !heading.includes('SEA & SEO')||!t.includes('Standort: Augsburg')||!html.includes('https://tally.so/embed/'))fail('Purple People: Standort oder Titel');
     title=heading;
   }else if(company==='nakaryu'){
     title=heading.split(' – ')[0];
     if(!/^Praktikum (?:Marketing|Social Media Management \/ Content Creator) \(m\/w\/d\)$/.test(title)||
        !schema.startsWith(title+' – ')||!t.includes('Schwaig bei Nürnberg'))fail('Nakaryu: Praktikumsbezug');
   }else if(company==='properform'){
     if(schema!==title||!t.includes('Stellenbezeichnung '+title))fail('ProPerform: Stellenbezeichnung');
   }else if(schema!==title||heading!==schema+' (m/w/d)')fail('Echomotion: Titel');
 }
 const location={city:p.city,country:'DE'};
 if(company==='bayerwaldzahn')location.region=address.addressRegion;
 return {id:card.id,title,url:card.url,locations:[location],language:'de',
   date_posted:j?.datePosted||null,valid_through:j?.validThrough||null,
   ...(verified_agency?{verified_agency}:{}),
   employment_type:employment||(company==='nakaryu'?'Praktikum':j?.employmentType==='FULL_TIME'||company==='properform'?'Vollzeit':null),
   remote_type:j?.jobLocationType==='TELECOMMUTE'?'Remote':/Arbeitsmodell: hybrid|hybrides Arbeiten möglich/i.test(t)?'Hybrid':null,
   description:sections(company,card.id,t)};
}
export async function fetchSouthAgency(s,client,response,robots){
 const cards=southAgencyCards(response.body,s),jobs=[];
 for(const card of cards.filter(c=>shouldFetchMarketingDetail(c.title))){
   // This apprenticeship is for phone sales, as stated on tprime's card.
   if(s.company_id==='tprime'&&card.id==='ausbildung-kaufmann-dialogmarketing')continue;
   if(s.company_id==='boutique-agency'&&card.id==='initiativbewerbung-online-marketing')continue;
   await robots(s,card.url);
   jobs.push(southAgencyJob((await client.get(card.url,{hosts:s.allowed_hosts})).body,card,s));
 }
 return {status:'complete',jobs,raw_count:cards.length};
}
