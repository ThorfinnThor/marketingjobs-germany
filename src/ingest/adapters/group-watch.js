import {marketing,requireData,sitemap,text,unrelated} from './corporate.js';

// These lists supply possible leads only. In particular Workday's sitemap is
// a rolling subset, so its omissions can never withdraw a published opening.
const zeissRoot='https://zeissgroup.wd3.myworkdayjobs.com/External/';
const eberRoot='https://www.eberspaecher-career.com/de/jobboerse';
const enbwRoot='https://careers.enbw.com/de/de';
const festoRoot='https://jobs.festo.com';
const boards={
  'bechtle':['https://jobs.bechtle.com/sitemap.xml',bechtle],
  'zeiss-group':[zeissRoot+'siteMap.xml',zeiss],
  'enbw':[enbwRoot+'/sitemap.xml',enbw],
  'festo':[festoRoot+'/search/?q=Marketing&optionsFacetsDD_country=DE&locale=de_DE',festo],
  'eberspaecher':[eberRoot+'?type=1694680698&tx_successfactors_ajax[page]=1&tx_successfactors_ajax[titleId]=&tx_successfactors_ajax[location]=&tx_successfactors_ajax[targetDems]=&tx_successfactors_ajax[funcAreas]=functionalArea_Marketing_Communication&tx_successfactors_ajax[detailPid]=64681',eberspaecher]
};
function bechtle(body){
  const root='https://jobs.bechtle.com/';
  return sitemap(body,root).filter(url=>url.startsWith(root+'job/')).map(url=>{
    const m=/\/job\/([^/]+)\/(\d+)\/$/.exec(url);
    requireData(m,'Bechtle Stellenkennung');
    const slug=decodeURIComponent(m[1]).replaceAll('-',' ');
    return {id:m[2],url,title:/\b\d{5}$/.test(slug)&&!/application consultant|ausbildung|vertrieb/i.test(slug)?slug:''};
  });
}
function zeiss(body) {
  const root=zeissRoot+'job/';
  return sitemap(body,root).map(url=>{
    const slug=decodeURIComponent(url.slice(root.length));
    const m=/^([^/]+)\/(.+)_JR_(\d+)(?:-\d+)?$/.exec(slug);
    requireData(m,'ZEISS Stellenkennung');
    const local=/^(?:Oberkochen|Aalen|Jena|München|Munich|Ulm|Berlin|Hamburg|Leipzig|Dresden|Göttingen|Wetzlar|Stuttgart|Karlsruhe|Braunschweig|Roßdorf|Neu-Isenburg)(?:--Germany)?$/i.test(m[1]);
    return {url,id:m[3],title:local?m[2]:''};
  });
}
function enbw(body) {
  const root=enbwRoot+'/job/';
  return sitemap(body,enbwRoot).filter(l=>l.startsWith(root)).map(url=>{
    const m=/^EBQEBQGLOBAL(\d+)EXTERNALDEDE\/([^/]+)$/.exec(url.slice(root.length));
    requireData(m,'EnBW Stellenkennung');
    return {url:new URL(url).href,id:m[1],title:decodeURIComponent(m[2])};
  });
}
function festo(body) {
  const total=text(body).match(/Ergebnisse 1 [–-] (\d+) von (\d+) Seite 1 von 1\b/);
  const rows=[...body.matchAll(/<tr class="data-row">([\s\S]*?)<\/tr>/g)];
  requireData(body.includes('</html>')&&total&&total[1]===total[2]&&+total[2]===rows.length,'Festo Suchergebnis unvollständig');
  return rows.map(([,html])=>{
    const m=/<a href="(\/job\/[^"/]+\/(\d+)\/)" class="jobTitle-link">([^<]+)<\/a>/.exec(html);
    requireData(m&&/, DE, \d{5}\b/.test(text(html)),'Festo DE Stellenkarte');
    return {url:festoRoot+m[1],id:m[2],title:text(m[3])};
  });
}
function eberspaecher(body) {
  const data=JSON.parse(body);
  const rows=[...data.html.matchAll(/<a class="sfjob" href="(\/de\/jobboerse\/detail\/[\w-]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  requireData(data.hasMoreResults===false&&data.totalResults===rows.length,'Eberspächer Ergebnis unvollständig');
  return rows.map(([,href,html])=>{
    const id=text(html).match(/Stellen ID (\d+)/)?.[1];
    const title=text(html.match(/<div class="sfbold">([^<]+)<\/div>/)?.[1]);
    requireData(id&&title&&/class="sfjob-location">\s*[^<\s]/.test(html),'Eberspächer Stellenkarte');
    return {url:new URL(href,eberRoot).href,id,title};
  });
}
export function groupWatch(s,body) {
  const [endpoint,parse]=boards[s.company_id]||[];
  requireData(parse&&endpoint===s.endpoint&&s.discovery_only===true,'nicht freigegebene Beobachtung');
  const list=parse(body);
  requireData(list.length&&new Set(list.map(r=>r.id)).size===list.length&&new Set(list.map(r=>r.url)).size===list.length,'leere oder mehrdeutige Liste');
  const jobs=list.filter(r=>marketing.test(r.title)&&!unrelated.test(r.title)).map(({url,id})=>({
    url,id,title:'Marketingbezug prüfen',description:'',locations:[],needs_detail_review:true
  }));
  return {jobs,observed_ids:jobs.map(j=>j.id),raw_count:list.length,status:'complete'};
}
