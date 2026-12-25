import {plain,decode} from '../../lib/safe.js';
import {PartialError} from '../http.js';

const base='https://karriere-innovationsregion.de/';
const jobRoot=base+'job-postings';
const bite={name:'Innovationsregion Ulm',url:base};
const profiles={
 'voelk-ulm':{slug:'volk-firmengruppe',name:'VÖLK Firmengruppe',uuid:'dc4cabab-46c6-4d32-a3a1-10ac6d18a043',postal:'89077'},
 'hirn-immobilien':{slug:'hirn-immobilien-gmbh',name:'Hirn Immobilien GmbH',uuid:'4e0e3462-3519-4646-8b22-6ab060ec612a',postal:'89073'},
 'stadt-ulm':{slug:'stadt-ulm',name:'Stadt Ulm',uuid:'c8ca764c-9025-444c-88cb-df6c93aff206',postal:'89073'}
};
const text=v=>plain(v||'').replace(/\s+/g,' ').trim();
const fail=m=>{throw new PartialError('Innovationsregion Ulm: '+m);};
function profile(s){
 const p=Object.hasOwn(profiles,s.company_id)&&profiles[s.company_id];
 if(!p||s.board_identifier!==p.slug||s.endpoint!==jobRoot+'?filter-employer='+p.slug||
   s.board_url!==base+'employers/'+p.slug||s.partner_label!==bite.name||s.partner_home!==bite.url)fail('unbekanntes Arbeitgeberprofil');
 return p;
}
// Each company profile links to a filtered board. Larger employers only show
// the first 20 items on their profile, so reconcile the paginated list instead.
export function innovationPage(html,s,seen=0){
 const p=profile(s),h=html.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
 const total=Number(h.match(/class="result-count bpi-result-list__count [^"]+">\s*(\d+) Stellenangebote?\b/)?.[1]);
 if(!total||total>180||!h.includes('</html>'))fail('Stellenzahl fehlt oder außerhalb des geprüften Umfangs');
 const rows=[...h.matchAll(/bpi-job-posting-list-item__link" href="([^"]+)">([\s\S]*?)<\/a>/g)];
 const end=seen+rows.length;
 const next=decode(h.match(/bpi-pagination-controls__buttons__next-page" href="([^"]+)"/)?.[1]);
 if(!rows.length||rows.length!==(h.match(/bpi-job-posting-list-item__link"/g)||[]).length||rows.length!==Math.min(total-seen,20)||
    next!==(end<total?s.endpoint+'&from='+(end+1):''))fail('unvollständige Seite');
 const cards=rows.map(([,link,body])=>{
   const title=text(body.match(/<h2 class="bpi-job-posting-list-item__title [^"]+">([\s\S]*?)<\/h2>/)?.[1]);
   const employer=text(body.match(/<span id="jobposting-employer-name"[^>]+>([^<]+)<\/span>/)?.[1]);
   const href=decode(link),u=new URL(href);
   if(!title||employer!==p.name||!href.startsWith(jobRoot+'/'+p.slug+'-')||!/^\/job-postings\/[a-z0-9-]+$/.test(u.pathname)||
     u.hash||u.search!=='?filter-employer='+p.slug+(seen?'&from='+(seen+1):''))fail('Stellenkarte oder Filter verändert');
   return {title,href,url:u.origin+u.pathname};
 });
 return {cards,total,next};
}
export function innovationJob(html,card,s){
 const p=profile(s);
 const items=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
   .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const j=items[0],org=j?.hiringOrganization,a=j?.jobLocation?.address,id=j?.identifier?.value;
 if(items.length!==1||!html.includes('</html>')||!html.includes('rel="canonical" href="'+card.url+'"')||
    !html.includes('href="'+s.board_url+'"')||org?.name!==p.name||org.identifier?.value!==p.uuid||
    j.identifier?.name!=='Bite JobPosting'||!/^[a-f0-9]{40}$/.test(id)||j.title!==card.title||
    text(html.match(/<h1>([\s\S]*?)<\/h1>/)?.[1])!==card.title||a?.addressLocality!=='Ulm'||a.postalCode!==p.postal||
    !Number.isFinite(Date.parse(j.datePosted))||!Number.isFinite(Date.parse(j.validThrough))||
    Date.parse(j.datePosted)>Date.parse(j.validThrough))fail('Abweichung bei Arbeitgeber, Stelle, Frist oder Arbeitsort');
 const application=html.match(/href="([^"]+)">\s*Jetzt bewerben\s*<\/a>/)?.[1];
 const t=text(j.description),city=s.company_id==='stadt-ulm';
 const sections=t.match(city?/Ihre Aufgaben (.+?) Das bringen Sie mit (.+?) Das erwartet Sie bei uns/:
    /Ihr Aufgabengebiet: (.+?) Ihr Profil: (.+?) Wir bieten:/);
 if(!sections||sections[1].length<40||sections[2].length<40||!application||
    !application.endsWith('?ref=innovationsregion-ulm-karriereportal')||
    (city?!/^https:\/\/bewerbung\.ulm\.de\/jobs\/\d+-[a-z0-9-]+\/job_application\/new\?ref=/.test(application):
     !application.startsWith('https://jobs.b-ite.com/de/jobposting/'+id+'0/apply?ref=')))fail('Aufgaben oder Bewerbung prüfen');
 const types=Array.isArray(j.employmentType)?j.employmentType:[];
 const employment=types.includes('INTERN')?'Praktikum':types.includes('PART_TIME')?(types.includes('FULL_TIME')?'Voll- oder Teilzeit':'Teilzeit'):
   types.includes('FULL_TIME')?'Vollzeit':t.includes('Minijob-Basis')?'Minijob':null;
 return {id,title:j.title,url:card.url,language:'de',locations:[{city:'Ulm',country:'DE'}],employment_type:employment,
   date_posted:j.datePosted,valid_through:j.validThrough,description:'Deine Aufgaben:\n'+sections[1]+'\nDein Profil:\n'+sections[2]};
}
export async function fetchInnovationsregion(s,client,response,robots){
 const cards=new Map(),jobs=[];
 const load=async u=>{await robots(s,u);return (await client.get(u,{hosts:s.allowed_hosts})).body;};
 let h=response.body,total;
 while(true){
   const page=innovationPage(h,s,cards.size);
   if(total!==undefined&&total!==page.total)fail('Zahl während des Abrufs geändert');
   total=page.total;
   for(const c of page.cards){
     if(cards.has(c.url))fail('Stelle doppelt');
     cards.set(c.url,c);
   }
   if(!page.next)break;
   h=await load(page.next);
 }
 if(cards.size!==total)fail('unvollständige Gesamtliste');
 for(const card of cards.values()){
   if(!/marketing|social.media|\bcrm\b|growth|paid (?:media|social|search)|\b(?:seo|sea)\b|content creator/i.test(card.title))continue;
   jobs.push(innovationJob(await load(card.href),card,s));
 }
 if(new Set(jobs.map(j=>j.id)).size!==jobs.length)fail('doppelte Kennung');
 return {status:'complete',jobs,raw_count:total};
}
