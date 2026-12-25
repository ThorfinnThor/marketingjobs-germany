import {plain} from '../../lib/safe.js';
import {PartialError} from '../http.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';

const board='https://career.eyesandmore.de/jobs/';
const employer='eyes and more GmbH';
const fail=message=>{throw new PartialError('eyes + more: '+message);};
const label=h=>plain(h||'').replace(/\s+/g,' ').trim();
export function eyesCards(html,s){
 const total=Number(html.match(/<span id="count-jobs">\s*(\d+)\s*<\/span>/)?.[1]);
 if(!total||s.company_id!=='eyes-and-more'||s.board_url!==board||s.endpoint!==board||
    !html.includes('rel="canonical" href="'+board+'"')||!html.includes('</html>')||html.includes('rel="next"'))fail('Übersicht nicht verifiziert');
 const links=[...html.matchAll(/<div class="single-job [^"]+" id="pid-\d+">\s*<a href="(https:\/\/career\.eyesandmore\.de\/jobs\/(\d+)-[^"]+\/)"\s+title="([^"]+) &#8211; ID: (\d+) &#8211;">/g)];
 if(total!==links.length||total!==(html.match(/class="single-job /g)||[]).length||new Set(links.map(m=>m[2])).size!==total)fail('Anzahl oder Kennung abweichend');
 return links.map(([,url,id,caption,reference])=>{
   const title=label(caption.split(' &#8211; ')[0]);
   if(id!==reference||!title||new URL(url).href!==url||!new URL(url).pathname.startsWith('/jobs/'+id+'-')||/[?#]/.test(url))fail('Stellenlink prüfen');
   return {id,title,url};
 });
}
export function eyesDetail(html,card){
 const items=[...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m=>JSON.parse(m[1])).filter(j=>j['@type']==='JobPosting');
 const j=items[0],address=j?.jobLocation?.address;
 if(items.length!==1||!html.includes('</html>')||!html.includes('rel="canonical" href="'+card.url+'"')||
    j.url!==card.url||j.identifier?.value!==card.id||j.hiringOrganization?.name!==employer||
    j.title!==card.title||label(html.match(/<h1>([\s\S]+?)<\/h1>/)?.[1])!==j.title||!j.datePosted||
    !html.includes('<iframe src="https://eyesandmoregmbh-1681220218.teamtailor.com/jobs/'+card.url.slice(board.length)+'applications/new?iframe=true"'))fail('Bewerbung oder Identität prüfen');
 const t=label(html.replace(/<(script|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi,''));
 const body=t.match(/Deine Aufgaben: (.+?) Dein Profil: (.+?) Wir freuen uns über deine Online-Bewerbung/);
 if(!body||address?.addressLocality!=='Hamburg'||address.addressCountry!=='DE'||
    !t.includes('Auf einen Blick Hamburg Marketing')||/Stelle (?:bereits )?besetzt|nicht mehr verfügbar/i.test(t))fail('Tätigkeit oder Ort prüfen');
 const both=Array.isArray(j.employmentType)&&j.employmentType.includes('FULL_TIME')&&j.employmentType.includes('PART_TIME');
 // The portal generates a sliding schema date 360 days from the response,
 // not an application deadline. Preserve other, job-specific deadlines.
 const expiry=Date.parse(j.validThrough),placeholder=Math.abs(expiry-Date.now()-360*86400000)<86400000;
 return {...card,locations:[{city:'Hamburg',country:'DE'}],language:'de',date_posted:j.datePosted,
   valid_through:placeholder?null:j.validThrough||null,
   employment_type:both&&t.includes('Vollzeit + Teilzeit möglich')?'Voll- oder Teilzeit':null,
   description:'Deine Aufgaben:\n'+body[1]+'\nDein Profil:\n'+body[2]};
}
export async function fetchEyes(s,client,response,robots){
 const cards=eyesCards(response.body,s),jobs=[];
 for(const card of cards.filter(c=>shouldFetchMarketingDetail(c.title))){
   await robots(s,card.url);
   jobs.push(eyesDetail((await client.get(card.url,{hosts:s.allowed_hosts})).body,card));
 }
 return {status:'complete',jobs,raw_count:cards.length};
}
