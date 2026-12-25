import {plain,decode} from '../../lib/safe.js';
import {PartialError} from '../http.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';

// Only job links on the current vacancies page qualify. Navigation menus and
// "other jobs" sidebars on individual ads can still point to closed positions.
const boards={
 'deep-media':{url:'https://www.deepmedia.de/karriere/',name:/Offene Stellen \| Karriere bei Deep Media/,path:'/jobs/',
   link:/<a class="title" href="([^"]+)">([^<]+)<\/a>\s*<div class="post-footer">\s*<div class="cats">[^<]*<\/div>\s*<div class="tags">([^<]+)<\/div>/g,
   roles:/^(?:junior-seo-managerin|senior-seo-managerin|junior-online-marketing-managerin)$/,
   sections:/Was sind deine Aufgaben\? (.+?) Was sind deine Benefits\? .+? Was bringst du idealerweise mit\? (.+?) Wie arbeiten wir\?/},
 'mso-digital':{url:'https://www.mso-digital.de/karriere/jobs/',name:/Online Marketing Jobs .+ mso digital/i,path:'/jobs/',
   link:/<a href="(https:\/\/www\.mso-digital\.de\/jobs\/[^"]+\/)">([^<]+)<\/a>/g,
   roles:/^(?:(?:senior-)?paid-social|(?:junior-)?paid-advertising)-manager-m-w-d(?:-\d+)?$/,
   sections:/So bringst Du Dich ein: (.+?) Das bringst Du mit: (.+?) Das bieten wir Dir:/i},
 letsads:{url:'https://www.letsads.de/jobs/',name:/Jobs bei einer Performance Marketing Agentur \| Let's Ads/,
   path:'/jobs/',link:/<a href="([^"]+)">Zum Job gehts hier entlang/g,
   roles:/^(?:performance-marketing-manager-s[em]a|web-analytics-manager)$/,
   sections:/Deine Aufgaben bei uns (.+?) Dein Profil (.+?) UNSER ANGEBOT an dich/},
 innoit:{url:'https://www.weareinnoit.com/jobs',name:/INNOIT Jobs/,path:'/stellenausschreibung-',
   roles:/^(?:online-performance-marketer|social-media-manager)$/,
   sections:/Deine Aufgaben bei INNOIT: (.+?) Dein Profil: (.+?) Was wir dir bei INNOIT bieten:/},
 'second-elements':{url:'https://www.second-elements.de/jobs',name:/Arbeiten bei Second Elements/,path:'/seo-und-sea-jobs/',
   roles:/^digital-consultant-se[ao]$/,
   sections:/Deine Aufgaben als Digital Marketing Consultant SE[AO]: (.+?) Dein Profil: (.+?) \S+ \S+ Wenn du Interesse an dieser spannenden Herausforderung hast/},
 adslab:{url:'https://www.adslab.de/karriere',name:/Jobs bei adslab, Berlin/,path:'/karriere/',
   roles:/^performance-marketing-manager$/,sections:/Deine Aufgaben (.+?) Was du mitbringst (.+?) Was wir dir bieten/},
 spctr:{url:'https://spctr.agency/karriere/',name:/Karriere bei SPCTR\./,path:'/karriere/',employer:'SPCTR. GmbH',city:'Köln',
   roles:/^account-manager-performance-marketing$/,sections:/Deine Aufgaben \. (.+?) Was du mitbringst \. (.+?) Was wir bieten \./},
 'gekko-marketing':{url:'https://gekkomarketing.de/karriere',name:/Karriere bei GEKKO Marketing/,path:'/karriere/stelle/',employer:'GEKKO Marketing GmbH',city:'Düsseldorf',
   roles:/^performance-marketing-manager$/,sections:/So sieht dein Arbeitsalltag bei uns aus (.+?) Dein Profil Das bringst du für die Stelle mit (.+?) Mehr als der obligatorische Obstkorb/},
 'bms-digital':{url:'https://bms-digital.de/karriere',name:/Karriere bei Bayerische Marketing Schmiede/,path:'/stellenangebote/',
   roles:/^(?:social-media|online-marketing|marketing)-manager-m-w-d$/,
   sections:/Aufgabenbereiche: (.+?) Wir bieten: .+? Stellenanforderungen: (.+?) Werde Teil unseres Teams!/}
};
const fail=m=>{throw new PartialError('Stellenportal: '+m);};
const visible=h=>h.replace(/<(script|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<!--[\s\S]*?-->/g,'');
const text=h=>plain(h||'').replace(/&(auml|Auml|ouml|Ouml|uuml|Uuml|szlig);/g,(_,n)=>
  ({auml:'ä',Auml:'Ä',ouml:'ö',Ouml:'Ö',uuml:'ü',Uuml:'Ü',szlig:'ß'}[n])).replace(/[\u200b-\u200d\u00ad]/g,'').replace(/\s+/g,' ').trim();
const titleTag=h=>text(h.match(/<title\b[^>]*>([\s\S]+?)<\/title>/i)?.[1]);
function profile(s){
 // Retain company identities that predate the direct employer connection.
 const existing={adslab:'feed-77d4c6f4d8eb4e34',spctr:'feed-6d31659ae5e7870b','deep-media':'feed-7fe615fb8ba4e1fb'};
 const key=s.board_identifier,p=Object.hasOwn(boards,key)&&boards[key];
 if(!p||s.company_id!==(existing[key]||key)||s.endpoint!==p.url||s.board_url!==p.url)fail('unbekanntes Portal');
 return p;
}
function identity(h,s,url,id){
 if(!h.includes('</html>'))fail('unvollständige Seite');
 if(s.company_id==='bms-digital'){
  if(!h.includes('data-wf-domain="bms-digital.de"')||!h.includes('data-wf-site="69b83d34d394b58f2a722f17"')||
    (id?!h.includes('data-wf-item-slug="'+id+'"'):!h.includes('data-wf-page="69c408c1e329eb6c6595941d"')))fail('BMS: falsche Seite');
 }else if(!h.includes('rel="canonical" href="'+url+'"'))fail('abweichendes Original');
}
export function mediaCards(html,s){
 const p=profile(s),h=visible(html),links=new Map(),base=new URL(p.url);
 identity(h,s,p.url);
 if(!p.name.test(titleTag(h))||/rel=["']next["']|weitere (?:Jobs|Stellen) (?:laden|anzeigen)|load.more.jobs/i.test(h))fail('Übersicht prüfen');
 const matches=[...h.matchAll(p.link||/<a\b[^>]*\shref="([^"]+)"[^>]*>/gi)];
 const deep=s.board_identifier==='deep-media',mso=s.board_identifier==='mso-digital';
 if(deep&&matches.length!==(h.match(/<a class="title" href="/g)||[]).length||
    mso&&matches.length!==(h.match(/<a href="https:\/\/www\.mso-digital\.de\/jobs\//g)||[]).length)fail('abweichende Kartenanzahl');
 for(const [,href,caption,cities] of matches){
   const str=decode(href);
   if(!p.link&&!str.startsWith(p.path)&&!str.startsWith(base.origin+p.path))continue;
   const u=new URL(str,base);
   if(!p.link&&u.pathname===p.path)continue;
   const path=u.pathname.slice(p.path.length).replace(/\/$/,'');
   const id=deep?path.match(/^(?:young-professionals|professionals-jobs|duale-studentinnen)\/([a-z0-9-]+)$/)?.[1]:path;
   if(u.origin!==base.origin||u.username||u.password||u.search||u.hash||!u.pathname.startsWith(p.path)||!id||!/^[-a-z0-9]+$/.test(id))fail('unerwarteter Stellenlink');
   if(links.has(id)&&links.get(id).url!==u.href)fail('abweichende Linkvarianten');
   const card={id,url:u.href};
   if(deep||mso)card.caption=text(caption);
   if(deep)card.cities=text(cities).split(' / ');
   links.set(id,card);
 }
 if(!links.size||links.size>40)fail('keine bestätigte Liste');
 return [...links.values()];
}
function structured(html){
 const items=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>{
   const j=JSON.parse(m[1]);
   return j['@graph']||[j].flat();
 }).filter(j=>j?.['@type']==='JobPosting');
 if(items.length>1)fail('mehrere Stellenprofile');
 return items[0];
}
export function mediaJob(html,card,s){
 const p=profile(s),h=visible(html),t=text(h),id=card.id,key=s.board_identifier;
 identity(h,s,card.url,id);
 if(!p.roles.test(id)||/Stelle (?:ist |wurde )?(?:bereits )?(?:besetzt|vergeben|geschlossen)|Bewerbungsfrist (?:ist )?abgelaufen|keine Bewerbungen mehr|nicht mehr verfügbar/i.test(t))fail('Rolle nicht bestätigt');
 const titles=[...h.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m=>text(m[1]));
 let title=titles[0],places,remote_type=null,employment_type=null;
 const j=structured(html);
 if(!title||Boolean(p.employer)!==Boolean(j)||!j&&/(?:Bewerbungsfrist|Bewerbungsschluss|bewerben bis zum)/i.test(t))fail('Titel oder Frist unklar');
 if(j){
   if(j.hiringOrganization?.name!==p.employer||j.jobLocation?.address?.addressLocality!==p.city||
      !j.datePosted||j.title!==title.replace(/\.$/,'')||j.employmentType!=='FULL_TIME')fail('abweichende Stellendaten');
   title=j.title;places=[p.city];employment_type='Vollzeit';
 }
 if(key==='deep-media'){
   if(title!==card.caption||!/^\((?:Junior|Senior)\) (?:Online Marketing|SEO) Manager:in$/.test(title)||
     !h.includes('mailto:jobs@deepmedia.de')||!t.includes('an unser People & Culture Team')||
     !card.cities.length||!card.cities.every(c=>['Hamburg','Köln','München','Stuttgart'].includes(c)))fail('Deep Media: Stellenprofil prüfen');
   // The employer introduction mentions four offices regardless of the role.
   places=card.cities;
   if(t.includes('Möglichkeit für Homeoffice'))remote_type='Hybrid';
 }else if(key==='mso-digital'){
   const match=t.match(/Wir suchen(?: am Standort Osnabrück oder Hamburg)? in (Voll- oder Teilzeit|Vollzeit) eine:n (.+?) · Hamburg · Osnabrück · Hybrides Arbeiten möglich/);
   if(!match||match[2]!==title||title!==card.caption||!t.includes('Jetzt bewerben')||
      !/href="https:\/\/noz\.onlyfy\.jobs\/application\/apply\/[a-z0-9]+"/.test(h))fail('mso digital: Stellenprofil prüfen');
   places=['Hamburg','Osnabrück'];remote_type='Hybrid';employment_type=match[1];
 }else if(key==='letsads'){
   title=titleTag(h);
   const titlesById={
     'performance-marketing-manager-sea':['Performance Marketing Manager - Fokus Google & Bing Ads (gn)','Performance-Marketing-Manager mit Fokus auf Search Engine Advertising (gn)'],
     'performance-marketing-manager-sma':['Performance Marketing Manager - Fokus Social Media (gn)','Performance Marketing Manager mit Fokus Auf Social Media Advertising (gn)'],
     'web-analytics-manager':['Web Analytics Manager (gn)','Web Analytics Manager (gn)']
   };
   const pair=titlesById[id];
   if(title!==pair[0]||titles[1]!==pair[1]||!t.includes('Mitten in Leipziger Stadtteil Plagwitz')||
      !h.includes('<form action="/jobs/'+id+'/#wpcf7-'))fail('Lets Ads: Position prüfen');
   if(t.includes('Homeoffice')&&t.includes('zwei festen Bürotagen'))remote_type='Hybrid';
   places=['Leipzig'];
 }else if(key==='innoit'){
   const prefix=id==='online-performance-marketer'?'Online Performance Marketer':'Social Media Manager';
   if(title.toLowerCase()!==prefix.toLowerCase()+' (m/w/d)'||!titleTag(h).startsWith(prefix)||!titleTag(h).endsWith(' (m/w/d) | Job Augsburg')||
      !h.includes('mailto:jobs@weareinnoit.com')||!t.includes('im Herzen von Augsburg'))fail('INNOIT: Position prüfen');
   title=titleTag(h).split(' | ')[0];places=['Augsburg'];
 }else if(key==='second-elements'){
   const channel=id.slice(-3).toUpperCase();
   if(title!=='Digital Marketing Consultant '+channel+' (w/m/d)'||!titleTag(h).endsWith('Consultant '+channel+' in Hamburg/Berlin')||
      !/Büros im Herzen von Hamburg (?:und|&) Berlin/.test(t)||!t.includes('Schick deine Unterlagen direkt')||
      !/href="mailto:[^"]+@second-elements.de"/.test(h))fail('Second Elements: Position prüfen');
   places=['Hamburg','Berlin'];if(/Arbeite hybrid|hybrides Arbeitsplatzmodell/.test(t))remote_type='Hybrid';
 }else if(key==='adslab'){
   if(!t.includes(title+' Berlin-Schöneberg · Hybrid Vollzeit ab sofort Jetzt bewerben')||!title.includes('Performance Marketing Manager')||
     !/href="mailto:[^"]+@adslab\.de\?subject=Bewerbung/.test(h))fail('adslab: Position prüfen');
   places=['Berlin'];remote_type='Hybrid';employment_type='Vollzeit';
 }else if(key==='spctr'){
   if(!t.includes('Arbeitsort Köln, hybrid. Remote möglich')||!title.includes('Performance Marketing')||
      !h.includes('mailto:jobs@spctr.agency'))fail('SPCTR: Position prüfen');
   remote_type='Hybrid';
 }else if(key==='gekko-marketing'){
   if(!t.includes('Standort Düsseldorf Umfang Vollzeit')||!title.includes('Performance Marketing')||
      !t.includes('Bewerbung einreichen')||!h.includes('Jetzt bewerben'))fail('GEKKO: Position prüfen');
 }else if(key==='bms-digital'){
   const role=id.replace('-m-w-d','').replaceAll('-',' ');
   if(!title.toLowerCase().startsWith(role+' ')&&!title.toLowerCase().startsWith(role+'/-in '))fail('BMS: abweichender Titel');
   if(!t.includes('München oder Straubing Vollzeit Jetzt bewerben')||!h.includes('@bms-digital.de?subject=Bewerbung"'))fail('BMS: Position prüfen');
   places=['München','Straubing'];employment_type='Vollzeit';
 }else fail('unbekannte Position');
 const sections=t.match(p.sections);
 if(!sections||sections[1].length<40||sections[2].length<40)fail('Abschnitte nicht bestätigt');
 return {id,title,url:card.url,locations:places.map(city=>({city,country:'DE'})),language:'de',remote_type,employment_type,
   date_posted:j?.datePosted||null,valid_through:key==='gekko-marketing'&&j?.validThrough==='2099-12-31'?null:j?.validThrough||null,
   description:'Deine Aufgaben:\n'+sections[1]+'\nDein Profil:\n'+sections[2]};
}
export async function fetchMediaJobs(s,client,response,robots){
 const p=profile(s),cards=mediaCards(response.body,s),jobs=[];
 for(const card of cards){
   if(!p.roles.test(card.id)){
     const title=card.id.replaceAll('-',' ');
     if(shouldFetchMarketingDetail(title))jobs.push({...card,title,locations:[],description:'',needs_detail_review:true});
     continue;
   }
   await robots(s,card.url);
   jobs.push(mediaJob((await client.get(card.url,{hosts:s.allowed_hosts})).body,card,s));
 }
 return {status:'complete',jobs,raw_count:cards.length};
}
