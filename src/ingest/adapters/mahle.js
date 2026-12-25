import {plain,decode} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

export const mahleBoard='https://careers.mahle.com/?optionsFacetsDD_country=DE&locale=de_DE';
export const mahleSearch='https://careers.mahle.com/search/?q=Marketing&optionsFacetsDD_country=DE&locale=de_DE';
const fail=issue=>{throw new PartialError('MAHLE: '+issue);};
const label=h=>plain(h||'').replace(/\s+/g,' ').trim();

export function mahleCards(html){
 const text=label(html);
 const count=Number(text.match(/Ergebnisse 1 [–-] (\d+) von \1\b/)?.[1]);
 if(!count||count>25||!text.includes('Seite 1 von 1')||!text.includes('Marketing UND Deutschland')||
    !html.includes('</html>'))fail('Suchumfang nicht bestätigt');
 const cards=[...html.matchAll(/<tr class="data-row">([\s\S]*?)<\/tr>/g)].map(([,row])=>{
   const a=row.match(/<a href="(\/job\/[^"?#/]+\/(\d+)\/)" class="jobTitle-link">([^<]+)<\/a>/);
   const place=label(row.match(/<td class="colLocation hidden-phone"[^>]*>([\s\S]*?)<\/td>/)?.[1]);
   const city=place.match(/^([^,]+), DE, \d{5}$/)?.[1];
   if(!a||!label(a[3])||!city)fail('Titel oder Ort fehlt');
   const url=new URL(decode(a[1]),mahleBoard);
   if(url.origin!==new URL(mahleBoard).origin||!url.pathname.startsWith('/job/')||url.search||url.hash)fail('fremder Link');
   return {id:a[2],title:label(a[3]),city,place,url:url.href};
 });
 if(count!==cards.length||new Set(cards.map(c=>c.id)).size!==count)fail('Liste unvollständig oder doppelt');
 return cards;
}

export function mahleJob(html,card){
 const title=label(html.match(/<span [^>]*itemprop="title"[^>]*>([^<]+)<\/span>/)?.[1]);
 const canonical=decode(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]||'');
 const posted=html.match(/<meta itemprop="datePosted" content="([^"]+)"/)?.[1];
 const place=label(html.match(/<meta itemprop="streetAddress" content="([^"]+)"/)?.[1]);
 const t=label(html);
 if(title!==card.title||canonical!==card.url||card.place!==place||!html.includes('</html>')||
   !html.includes('itemprop="hiringOrganization" content="MAHLE"')||!Number.isFinite(Date.parse(posted))||
   !html.includes('/talentcommunity/apply/'+card.id+'/')||!t.includes('JETZT BEWERBEN')||
   !/Bewerbungsfrist Verlieren Sie keine Zeit, bewerben Sie sich, so lange die Stellenausschreibung online ist/.test(t)||
   /nicht mehr verfügbar|bereits besetzt|itemprop="validThrough"/i.test(html))fail('Detail, Frist oder Bewerbungsweg prüfen');
 const m=t.match(/Aufgaben und was wir bieten (.{40,}?) Was wir suchen (.{40,}?) Auswahlgespräche:/);
 if(!m)fail('Aufgaben und Profil überprüfen');
 return {id:card.id,url:card.url,title,locations:[{city:card.city,country:'DE'}],language:'de',
   date_posted:new Date(posted).toISOString(),employment_type:/Voll- \/ Teilzeit: Vollzeit /.test(t)?'Vollzeit':null,
   description:'Deine Aufgaben:\n'+m[1]+'\nDein Profil:\n'+m[2]};
}
export async function fetchMahle(s,client,first,robots){
 if(s.company_id!=='mahle'||s.endpoint!==mahleSearch||s.board_url!==mahleBoard)fail('unbekanntes Portal');
 const cards=mahleCards(first.body),jobs=[];
 for(const card of cards.filter(c=>shouldFetchMarketingDetail(c.title))){
   await robots(s,card.url);
   jobs.push(mahleJob((await client.get(card.url,{hosts:s.allowed_hosts})).body,card));
 }
 return {status:'complete',jobs,raw_count:cards.length};
}
