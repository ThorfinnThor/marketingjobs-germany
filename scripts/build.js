import { readFile,writeFile,mkdir,rm,copyFile,readdir } from 'node:fs/promises';
import { join,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from '../src/lib/store.js';
import { validateData } from '../src/lib/validate.js';
import { activeJobs,effectiveStatus } from '../src/lib/normalize.js';
import { hash,slugify,escapeHtml as e } from '../src/lib/safe.js';
import { stats } from '../src/lib/stats.js';
import {regionalOrder} from '../src/lib/search.js';
import { siteOrigin,layout,atlasBody,searchBody,detailBody,collectionBody,companiesBody,methodologyBody,legalBody,labelCategory } from '../src/lib/seo.js';

const root=fileURLToPath(new URL('../',import.meta.url));
export async function build({rootDir=root,siteUrl=process.env.SITE_URL,now=process.env.BUILD_AS_OF||new Date().toISOString()}={}) {
  const started=performance.now();
  const [allJobs,companies,sources,state,review,operator,map]=await Promise.all(['jobs','companies','sources','source-state','review','operator'].map(n=>readJson(join(rootDir,`data/${n}.json`))).concat(readJson(join(rootDir,'public/assets/germany.json'))));
  validateData({jobs:allJobs,companies,sources,state,review});
  const jobs=activeJobs(allJobs,now).sort((a,b)=>regionalOrder(a)-regionalOrder(b)||(b.date_posted||b.first_seen).localeCompare(a.date_posted||a.first_seen)||a.id.localeCompare(b.id));
  const origin=siteOrigin(siteUrl),local=new URL(origin).hostname==='localhost',s=stats(jobs);
  const assetVersion=hash(await Promise.all(['public/assets/search.js','public/assets/styles.css','src/lib/search.js','src/lib/skills.js'].map(p=>readFile(join(rootDir,p),'utf8')))).slice(0,12);
  const companyMap=new Map(companies.map(c=>[c.id,c]));
  const publicState=sources.filter(s=>s.enabled).map(s=>({id:s.id,status:state[s.id]?.status||'pending',last_success:state[s.id]?.last_success?.slice(0,10)||null,error:state[s.id]?.error||null}));
  // Hash public semantics only; attempt times, missing counters and conditional headers do not force deployment.
  const visibleJobs=allJobs.filter(j=>j.classification.decision==='publish').map(({content_hash,missing_count,...j})=>({...j,first_seen:j.first_seen.slice(0,10),last_seen:j.last_seen.slice(0,10),status:effectiveStatus(j,now)}));
  const visibleState=publicState.map(s=>({...s,last_success:s.last_success?.slice(0,10)||null}));
  const snapshot=hash({jobs:visibleJobs,companies,sources:sources.filter(s=>s.enabled).map(s=>({id:s.id,board_url:s.board_url})),state:visibleState,operator,origin}).slice(0,16);
  const dist=join(rootDir,'dist');await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
  const routes=[];
  async function page(path,title,description,body,{noindex=false,active='atlas'}={}) {
    const filename=path.endsWith('.html')?path.slice(1):join(path.slice(1),'index.html');
    const dest=join(dist,filename);await mkdir(dirname(dest),{recursive:true});
    await writeFile(dest,layout({title,description,body,path,origin,noindex:noindex||local,active,snapshot,assetVersion}));
    if(!noindex&&path!=='/404.html')routes.push(path);
  }
  await page('/','Marketing-Jobs in Deutschland entdecken',`${s.total} offene Marketing-Stellen bei ${s.companies} Unternehmen. Performance, Growth, Paid Media und mehr aus geprüften Arbeitgeberquellen und Jobfeeds.`,atlasBody({jobs,companies,sources,state,mapPath:map.path}));
  await page('/jobs/','Marketing-Jobs suchen und filtern',`${s.total} bestätigte Stellen mit kombinierbaren Filtern für Rolle, Stadt, Remote, Seniorität, Vertragsart, Sprache und Skills.`,searchBody(jobs,companies),{noindex:true,active:'jobs'});
  for(const job of allJobs.filter(j=>j.classification.decision==='publish')) {
    const status=effectiveStatus(job,now),company=companyMap.get(job.company_id);
    await page(`/jobs/${job.slug}/`,`${job.title} bei ${company.name}`,job.description_or_summary.slice(0,160),detailBody(job,company,origin,now),{noindex:status!=='active',active:'jobs'});
  }
  await page('/companies/','Unternehmen mit offenen Marketing-Stellen','Entdecke Arbeitgeber mit aktuell bestätigten Marketing-Jobs in Deutschland.',companiesBody(companies,jobs),{active:'companies'});
  for(const company of companies.filter(c=>jobs.some(j=>j.company_id===c.id))) {
    const list=jobs.filter(j=>j.company_id===company.id);
    await page(`/companies/${company.slug}/`,`${company.name}: Marketing-Jobs`,`${list.length} offene Marketing-Stellen bei ${company.name}.`,collectionBody({eyebrow:'UNTERNEHMEN',title:company.name,description:`${list.length} bestätigte Stellen aus den jeweils verlinkten Quellen. Aufgaben und Bewerbungsbedingungen stehen in der Originalanzeige.`,jobs:list,companies}),{active:'companies',noindex:list.length<2});
  }
  for(const [city] of s.cities) {
    const list=jobs.filter(j=>j.locations.some(l=>l.city===city));
    await page(`/cities/${slugify(city)}/`,`Marketing-Jobs in ${city}`,`${list.length} bestätigte Marketing-Stellen mit Standort ${city}.`,collectionBody({eyebrow:'STADT / DEUTSCHLAND',title:`Marketing in ${city}.`,description:`Stellen, deren Originalquelle ${city} als Standort nennt. Eine Stelle mit mehreren Städten wird hier einmal gezählt. Das Remote-Modell ist separat angegeben.`,jobs:list,companies}),{noindex:list.length<3||new Set(list.map(j=>j.company_id)).size<2});
  }
  for(const [role] of s.roles) {
    const list=jobs.filter(j=>j.category===role);
    await page(`/roles/${role}/`,`${labelCategory(role)}: offene Stellen`,`${list.length} bestätigte Stellen für ${labelCategory(role)} in Deutschland.`,collectionBody({eyebrow:'ROLLENFOKUS',title:labelCategory(role),description:'Die Zuordnung folgt belegbaren Rollenaufgaben und gewichtet den Titel stärker als Firmen-Boilerplate. Unklare Treffer werden vor der Veröffentlichung geprüft.',jobs:list,companies}),{noindex:list.length<3||new Set(list.map(j=>j.company_id)).size<2});
  }
  await page('/methodology/','Daten, Quellen und Methodik','Wie der MarketingJob Atlas Stellen klassifiziert, Quellen prüft und die Aktualität offenlegt.',methodologyBody({sources,companies,state,jobs,staleCount:allJobs.filter(j=>effectiveStatus(j,now)==='stale').length}),{active:'methodology'});
  await page('/impressum/','Impressum','Betreiberinformationen zum MarketingJob Atlas.',legalBody('impressum',operator),{noindex:!operator.verified});
  await page('/datenschutz/','Datenschutzhinweise','Technische Datenschutzhinweise zum MarketingJob Atlas.',legalBody('datenschutz',operator),{noindex:!operator.verified});
  await page('/404.html','Seite nicht gefunden','Die angefragte Seite ist nicht verfügbar.',`<section class="not-found"><p class="eyebrow">404 / NEUE RICHTUNG GESUCHT</p><h1>Hier geht es<br><span>woanders weiter.</span></h1><p>Diese Seite gibt es nicht. Im Atlas findest du aktuelle Marketing-Stellen.</p><a class="button primary" href="/jobs/">Jobs entdecken ↗</a></section>`,{noindex:true});
  const assets=join(dist,'assets');await mkdir(assets,{recursive:true});
  for(const filename of ['styles.css','search.js','favicon.svg'])await copyFile(join(rootDir,'public/assets',filename),join(assets,filename));
  await copyFile(join(rootDir,'src/lib/search.js'),join(assets,'filter.js'));
  await copyFile(join(rootDir,'src/lib/skills.js'),join(assets,'skills.js'));
  // Version the complete module graph so returning visitors receive compatible
  // filter code after deployments despite the one-hour static asset cache.
  for(const name of ['search.js','filter.js']){
    const path=join(assets,name),code=await readFile(path,'utf8');
    await writeFile(path,code.replace(/from '\.\/(filter|skills)\.js'/g,`from './$1.js?v=${assetVersion}'`));
  }
  await copyFile(join(rootDir,'public/_headers'),join(dist,'_headers'));
  await mkdir(join(dist,'data'),{recursive:true});
  const index=jobs.map(j=>({id:j.id,title:j.title,slug:j.slug,company:companyMap.get(j.company_id).name,company_id:j.company_id,employer_type:companyMap.get(j.company_id).employer_type,category:j.category,focus:j.focus||'specialist',...(j.alternate_titles?.length?{alternate_titles:j.alternate_titles}:{}),tags:j.tags,seniority:j.seniority,employment_type:j.employment_type,locations:j.locations.map(({city,region,country})=>({city,region,country})),remote_type:j.remote_type,language:j.language}));
  await writeFile(join(dist,'data/search-index.json'),JSON.stringify(index));
  await writeFile(join(dist,'data/stats.json'),JSON.stringify({...s,snapshot,sources:publicState.map(({id,status,last_success})=>({id,status,last_success}))}));
  await writeFile(join(dist,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.sort().map(path=>`<url><loc>${e(origin+path)}</loc></url>`).join('')}</urlset>`);
  await writeFile(join(dist,'robots.txt'),`User-agent: *\n${local?'Disallow: /':'Allow: /\nDisallow: /jobs/?'}\nSitemap: ${origin}/sitemap.xml\n`);
  async function files(path){let rows=[];for(const d of await readdir(path,{withFileTypes:true})){const p=join(path,d.name);rows.push(...(d.isDirectory()?await files(p):[p]));}return rows;}
  const content=await Promise.all((await files(dist)).sort().map(async p=>[p.slice(dist.length),hash(await readFile(p))]));
  const publicHash=hash(content);await writeFile(join(dist,'build-hash.txt'),publicHash+'\n');
  const report={public_hash:publicHash,snapshot,pages:content.filter(([p])=>p.endsWith('.html')).length,active_jobs:jobs.length,companies:s.companies,build_ms:Math.round(performance.now()-started)};
  console.log(JSON.stringify(report));return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url))await build();
