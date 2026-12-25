import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';
const xml=urls=>'<urlset>'+urls.map(u=>'<url><loc>'+u+'</loc></url>').join('')+'</urlset>';
const ld=o=>'<script type="application/ld+json">'+JSON.stringify(o)+'</script>';
function check(id,endpoint,urls,detail) {
  const calls=[];
  const s={company_id:id,id,detail_template:'group-sitemap',ats:'native-approved',endpoint};
  return fetchBoard(s,{get:async u=>({body:u===endpoint?xml(urls):detail})},{},async(_,u)=>calls.push(u))
    .then(r=>({...r,calls,jobs:r.jobs.map(row=>normalizeJob(row,s))}));
}
const bmSlug='Praktikant-Marketing-MINI';
const bmwUrl='https://jobs.bmwgroup.com/job/Munich-'+bmSlug+'-BY-80809/4321/';
const bmwHtml='<link rel="canonical" href="https://jobs.bmwgroup.com/job/'+bmSlug+'/555-de_DE/">'+
  '<a href="/talentcommunity/apply/555/?locale=de_DE">Jetzt bewerben</a><script>jobID : 555,</script>'+
  'Stellenbezeichnung: Praktikant Marketing MINI Startdatum der Ausschreibung: 19.12.26 '+
  'Was erwartet dich? Marketingpläne und Newsletter Was bringst du mit? Eventmanagement und Google Ads';
const bmw=(html,urls=[bmwUrl])=>check('bmw-group','https://jobs.bmwgroup.com/sitemap.xml',urls,html);
test('BMW uses the canonical application number and does not infer a site from generic benefits',async()=>{
 const r=await bmw(bmwHtml,[bmwUrl,bmwUrl.replace('Munich','München').replace('4321','7654'),bmwUrl.replace('-BY-80809','-ON')]);
 assert.equal(r.calls.length,2);
 assert.equal(r.jobs.length,1);
 assert.equal(r.jobs[0].source_job_id,'555');
 assert.deepEqual(r.observed_ids,['555']);
 assert.equal(r.jobs[0].locations[0].city,'München');
 assert.equal(r.jobs[0].date_posted.slice(0,10),'2026-12-19');
 assert.deepEqual(r.jobs[0].tags,['Newsletter']);
 await assert.rejects(bmw(bmwHtml.replace('apply/555','apply/551')));
 await assert.rejects(bmw(bmwHtml,[bmwUrl.replace('-BY-', '-BW-')]));
});
const puUrl='https://about.puma.com/en/jobs/senior-manager-crm-europe-r92123';
const puHtml=ld({'@graph':[{'@type':'JobPosting','@id':puUrl,title:'Senior Manager CRM Europe',datePosted:'2026-12-01',
 hiringOrganization:{name:'PUMA'},jobLocation:{address:{addressCountry:'Germany',addressLocality:'Herzogenaurach'}}}]})+
  '<script type="application/ld+json">{"employmentType": FULL_TIME, "datePosted":"2026-11-15"}</script>'+
  '<h2>Your mission</h2>Manage our CRM and email marketing.<h2>Your talent</h2>Google Ads'+
  '<a href="https://puma.wd502.myworkdayjobs.com/Jobs_at_Puma/job/Office/marketing_R92123/apply">Apply now</a>';
const pu=html=>check('puma-se','https://about.puma.com/sitemap.xml',[puUrl],html);
test('PUMA requires the application link to match the graph ID and avoids conflicting dates',async()=>{
 const [job]=(await pu(puHtml)).jobs;
 assert.equal(job.date_posted,null);
 assert.equal(job.employment_type,'Vollzeit');
 assert.equal(job.category,'crm-lifecycle');
 assert.equal(job.locations[0].region,'Bayern');
 assert(!job.tags.includes('Google Ads'));
 assert.equal((await pu(puHtml.replace('Germany','USA'))).jobs.length,0);
 await assert.rejects(pu(puHtml.replace('R92123/apply','R92122/apply')));
 await assert.rejects(pu(puHtml.replace('europe-r92123','asia-r92123')));
});
const dmUrl='https://www.dm-jobs.de/job/praktikum-seo-marketing/12345/';
const dmHtml=ld({'@type':'JobPosting',title:'Praktikum SEO',identifier:{value:'12345'},datePosted:'2026-12-01',
  hiringOrganization:{name:'dm Deutschland'},jobLocationType:'TELECOMMUTE',applicantLocationRequirements:{name:'DE'}})+
  '<a href="/job/praktikum-seo-marketing/12345/apply/">Apply</a><h2>Deine Aufgaben</h2>SEO-Content und Tracking'+
  '<h2>Deine Qualifikationen</h2>Google Ads<dt><span>Adresse</span></dt><dd>Musterweg 1 76131 Karlsruhe</dd>'+
  '<dt><span>Geschäftsbereich, Einsatzort</span></dt><dd>Marketing, hybrid</dd>';
const dm=html=>check('dm-drogerie-markt','https://www.dm-jobs.de/sitemap/jobs.xml',[dmUrl],html);
test('dm uses the workplace in the job facts, not a generic remote flag or the imprint',async()=>{
 const [job]=(await dm(dmHtml)).jobs;
 assert.equal(job.remote_type,'Hybrid');
 assert.equal(job.locations[0].city,'Karlsruhe');
 assert.equal(job.category,'seo-organic');
 await assert.rejects(dm(dmHtml.replace('Adresse','Impressum')));
 await assert.rejects(dm(dmHtml.replace('12345/apply','12346/apply')));
});
