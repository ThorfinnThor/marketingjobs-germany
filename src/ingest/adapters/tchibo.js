import {decode,plain} from '../../lib/safe.js';
import {shouldFetchMarketingDetail} from '../../lib/taxonomy.js';
import {PartialError} from '../http.js';

const origin='https://jobs.tchibo.com';
export const tchiboEndpoint=origin+'/search/';
const fail=msg=>{throw new PartialError('Tchibo: '+msg);};
const label=x=>plain(x||'').replace(/\s+/g,' ').trim();

export function tchiboPage(html,page){
  const header=html.match(/aria-label="Suchergebnisse für \. Seite (\d+) von (\d+), Ergebnisse (\d+) bis (\d+) von (\d+)"/);
  const items=html.split('<tr class="data-row">').slice(1);
  const total=Number(header?.[5]),start=(page-1)*50+1,end=Math.min(page*50,total);
  if(!header||Number(header[1])!==page||Number(header[2])!==Math.ceil(total/50)||
      start!==Number(header[3])||end!==Number(header[4])||items.length!==end-start+1||
      items.length===0||total>750||!html.includes('</html>'))fail('Suchumfang oder Seitenfolge abweichend');
  const next='?q=&sortColumn=referencedate&sortDirection=desc&searchby=distance&d=15&startrow='+end;
  if(end<total&&![...html.matchAll(/<a href="([^"]+)" rel="nofollow" title="Seite (\d+)"/g)]
    .some(m=>Number(m[2])===page+1&&decode(m[1])===next))fail('Folgelink fehlt');
  const cards=items.map(part=>{
    const row=part.split('</tr>')[0];
    const desktop=row.match(/<a href="([^"]+)" class="jobTitle-link">([^<]+)<\/a>/);
    const phone=row.match(/<a class="jobTitle-link" href="([^"]+)">([^<]+)<\/a>/);
    const path=decode(desktop?.[1]||''),title=label(desktop?.[2]),id=path.match(/^\/job\/[^/?#]+\/(\d+)\/$/)?.[1];
    const location=label(row.match(/<span class="jobLocation">([^<]+)<\/span>/)?.[1]);
    if(!id||!title||!location||!phone||label(phone[2])!==title||decode(phone[1])!==path||
       new URL(path,origin).pathname!==path)fail('Stellenkarte nicht konsistent');
    return {id,title,location,url:origin+path};
  });
  return {total,cards,next:end<total?tchiboEndpoint+next:null};
}

export function tchiboJob(html,card){
  const canonical=decode(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]||'');
  const title=label(html.match(/<h1 id="job-title" itemprop="title">([^<]+)</)?.[1]);
  const place=label(html.match(/<span class="jobGeoLocation">([^<]+)</)?.[1]);
  const workplace=place.match(/^([^,]+), [^,]+, DE, \d{5}$/);
  if(canonical!==card.url||!canonical.endsWith('/'+card.id+'/')||title!==card.title||place!==card.location||!workplace||
     !html.includes('<span>Tchibo GmbH</span>')||!html.includes('href="/talentcommunity/apply/'+card.id+'/?locale=de_DE"')||
     !html.includes('</html>'))fail('Identität, Arbeitgeber, Standort oder Bewerbung ungeprüft');
  const content=html.split('<span itemprop="description" class="jobdescription">')[1];
  const parts=label(content).match(/Deine Aufgaben:(.{30,}?)Dein Profil:(.{30,}?)Deine Vorteile:/);
  const date=html.match(/id="job-date">\s*<strong>Datum:\s*<\/strong>\s*(\d{2})\.(\d{2})\.(\d{4})/);
  if(!parts||!date)fail('Aufgaben, Profil oder Datum nicht belegt');
  const posted=date[3]+'-'+date[2]+'-'+date[1];
  if(!Number.isFinite(Date.parse(posted))||new Date(posted).toISOString().slice(0,10)!==posted)fail('Datum ungültig');
  return {id:card.id,title,url:canonical,date_posted:posted,language:'de',
    employment_type:/Praktikum/i.test(title)?'Praktikum':/Werkstudent/i.test(title)?'Werkstudent':null,
    locations:[{city:workplace[1],country:'DE'}],description:'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2]};
}

export async function fetchTchibo(source,client,response,robots){
  if(source.company_id!=='tchibo'||source.endpoint!==tchiboEndpoint)fail('Quelle nicht freigegeben');
  const get=async url=>{
    await robots(source,url);
    return client.get(url,{hosts:source.allowed_hosts});
  };
  const ids=new Set(),candidates=[],jobs=[];
  let total;
  for(let page=1;;page++){
    const result=tchiboPage(response.body,page);
    total??=result.total;
    if(total!==result.total)fail('Suchumfang geändert');
    for(const card of result.cards){
      if(ids.has(card.id))fail('Überlappende Suchseiten');
      ids.add(card.id);
      if(card.location.includes(', DE,')&&shouldFetchMarketingDetail(card.title))candidates.push(card);
    }
    if(!result.next)break;
    response=await get(result.next);
  }
  if(ids.size!==total||candidates.length>30)fail('Anzahl prüfen');
  for(const card of candidates)jobs.push(tchiboJob((await get(card.url)).body,card));
  return {status:'complete',jobs,raw_count:total};
}
