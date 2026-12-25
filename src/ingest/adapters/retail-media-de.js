import {plain,decode} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

export const marketingSearch={
 kaufland:'https://jobs.kaufland.com/Deutschland/search/?q=Marketing',
 prosiebensat1:'https://jobs.prosiebensat1.com/search/?q=Marketing'
};
const label=s=>plain(s||'').replace(/\s+/g,' ').trim();
const fail=s=>{throw new PartialError('Marketingsuche: '+s);};
export function marketingPage(html,s,page){
 const retail=s.company_id==='kaufland';
 if(!Object.hasOwn(marketingSearch,s.company_id)||s.endpoint!==marketingSearch[s.company_id])fail('unbekanntes Portal');
 const origin=new URL(s.endpoint).origin;
 const m=html.match(/aria-label="Suchergebnisse für Marketing\. Seite (\d+) von (\d+), Ergebnisse (\d+) bis (\d+) von (\d+)"/);
 const parts=html.split('<tr class="data-row">').slice(1);
 const total=Number(m?.[5]),start=Number(m?.[3]),end=Number(m?.[4]);
 if(!m||!html.includes('</html>')||page!==Number(m[1])||!start||!parts.length||total>90||
    end>total||Number(m[2])<page||(page===Number(m[2]))!==(end===total)||parts.length!==end-start+1)
   fail('Treffermenge oder Seitenfolge abweichend');
 let next=null;
 if(end<total){
   const links=[...html.matchAll(/<a href="([^"]+)" rel="nofollow" title="Seite (\d+)"/g)];
   const href=decode(links.find(l=>Number(l[2])===page+1)?.[1]||'');
   if(!/^\?q=Marketing&searchby=(location|distance)&d=15&startrow=\d+$/.test(href)||!href.endsWith('='+end))fail('Folgelink fehlt');
   next=new URL(href,s.endpoint).href;
 }
 const cards=parts.map(part=>{
   const row=part.split('</tr>')[0];
   const desktop=row.match(/<a href="([^"]+)" class="jobTitle-link">([^<]+)<\/a>/);
   const mobile=row.match(/<a class="jobTitle-link" href="([^"]+)">([^<]+)<\/a>/);
   const path=decode(desktop?.[1]||''),title=label(desktop?.[2]),loc=label(row.match(/<span class="jobLocation">([^<]+)(?:<\/span>|<small class="nobr">)/)?.[1]);
   const id=path.match(/^\/(?:Deutschland\/)?job\/[^/?#]+\/(\d+)\/$/)?.[1];
   if(!title||!loc||!id||path.startsWith('/Deutschland/')!==retail||new URL(path,origin).pathname!==path||
      !mobile||decode(mobile[1])!==path||label(mobile[2])!==title)fail('Karte nicht konsistent');
   return {id,title,loc,url:origin+path,multiple:row.includes('<small class="nobr">')};
 });
 return {cards,total,start,next};
}

export function marketingDetail(html,s,card){
 const retail=s.company_id==='kaufland';
 const prop=k=>decode(html.match(new RegExp('<meta itemprop="'+k+'" content="([^"]+)"'))?.[1]||'');
 const canonical=decode(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]||'');
 const title=label(html.match(/<span [^>]+itemprop="title"[^>]*>([^<]+)<\/span>/)?.[1]);
 const location=prop('streetAddress'),city=location.match(/^([^,]+), DE, \d{5}$/)?.[1];
 const posted=prop('datePosted');
 if(canonical!==card.url||!canonical.endsWith('/'+card.id+'/')||title!==card.title||!city||location!==card.loc||
   prop('hiringOrganization')!==(retail?'Kaufland':'prosiebens')||!html.includes('href="/talentcommunity/apply/'+card.id+'/?locale=de_DE"')||
   !html.includes('</html>')||!html.includes('name="robots" content="index"')||
   !/ UTC \d{4}$/.test(posted)||!Number.isFinite(Date.parse(posted))||prop('validThrough')&&!Number.isFinite(Date.parse(prop('validThrough'))))
   fail('Bewerbungsziel, Datum oder Arbeitgeber geändert');
 const text=label(html.split('itemprop="description"')[1]?.replace(/^[^>]+>/,''));
 const sections=retail?text.match(/(?:Deine Aufgaben|Das erwartet dich bei uns) (.+?) (?:Deine Vorteile|Das bieten wir) .+? (?:Dein Profil|Was dich ausmacht) (.+?) Ein Anschreiben\?/):
   text.match(/Das erwartet dich bei uns (.+?) Das bringst du mit (.+?) Das bieten wir dir/);
 if(!sections||sections[1].length<40||sections[2].length<30||!text.includes('Jetzt bewerben')||
    !(retail?/#teamkaufland/i:/ProSiebenSat\.1 ist|Die MMP Event GmbH/).test(text))fail('Rolle unbestätigt');
 return {id:card.id,url:canonical,title,locations:[{city,country:'DE'}],language:'de',
   date_posted:new Date(posted).toISOString().slice(0,10),valid_through:prop('validThrough')||null,
   employment_type:/Praktikum|Praktikant/.test(title)?'Praktikum':/Werkstudent/.test(title)?'Werkstudent':null,
   description:'Deine Aufgaben:\n'+sections[1]+'\nDein Profil:\n'+sections[2]};
}
export async function fetchMarketingSearch(s,client,response,robots){
 const get=async u=>{await robots(s,u);return client.get(u,{hosts:s.allowed_hosts});};
 const cards=new Map(),jobs=[];
 let count;
 for(let page=1;;page++){
   const p=marketingPage(response.body,s,page);
   if(page===1)count=p.total;
   if(p.start!==cards.size+1||p.total!==count)fail('Lücke in Liste');
   for(const c of p.cards){
     if(cards.has(c.id))fail('Doppelte ID');
     cards.set(c.id,c);
   }
   if(!p.next)break;
   response=await get(p.next);
 }
 for(const c of cards.values()){
   if(!shouldFetchMarketingDetail(c.title)||!c.loc.includes(', DE,'))continue;
   if(c.multiple)fail('Mehrere Arbeitsorte prüfen');
   jobs.push(marketingDetail((await get(c.url)).body,s,c));
 }
 return {status:'complete',jobs,raw_count:count};
}
