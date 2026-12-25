import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {dailyGroup} from '../src/ingest/schedule.js';
const sources=JSON.parse(readFileSync(new URL('../data/sources.json',import.meta.url)));
async function check(company_id,list,detail){
 const s=sources.find(s=>s.company_id===company_id);
 assert.equal(dailyGroup(s),'corporate');
 const r=await fetchBoard(s,{get:async u=>({body:u===s.endpoint?list:detail})});
 return r.jobs.map(j=>normalizeJob(j,s));
}
const title='CRM Market Activation Manager // international';
const breList=JSON.stringify({filter:{fieldofwork:[{label:'Marketing / Kommunikation'}]},
 results:[{title,city:'Stuttgart',fieldofwork:'E-Commerce',detaillink:'https://www.e-breuninger.de/de/stellenangebot/1234/'}]});
const breJob='<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',title,
 datePosted:'2026-01-03',validThrough:'2031-07-12T11:30',description:'CRM: segmentierte Newsletter entlang des Lifecycle.',
 hiringOrganization:{name:'Breuninger'},identifier:{name:'Breuninger',value:'REF221A'},
 jobLocation:{address:{addressLocality:'Stuttgart',addressCountry:'DE'}}})+
 '</script><a href="https://jobs.smartrecruiters.com/EBreuningerGmbHCo/1234-application">Apply</a>';
test('Breuninger checks employer, ID, city and German deadline and publishes only derived facts',async()=>{
 const run=d=>check('breuninger',breList,d);
 const [j]=await run(breJob);
 assert.equal(j.category,'crm-lifecycle');
 assert.equal(j.classification.decision,'publish');
 assert.equal(j.valid_through,'2031-07-12T09:30:00.000Z');
 assert.equal((await run(breJob.replace('07-12','01-12')))[0].valid_through,'2031-01-12T10:30:00.000Z');
 assert(!JSON.stringify(j).includes('segmentierte Newsletter'));
 assert.notEqual(j.title,title);
 await assert.rejects(run(breJob.replace('1234-','111-')));
 await assert.rejects(run(breJob.replace('Stuttgart','Ulm')));
 await assert.rejects(run(breJob.replace('Breuninger','Other')));
 assert.equal((await run(breJob.replace('Newsletter','Produkte')))[0].classification.decision,'review');
});
const xml=l=>'<urlset><url><loc>'+l+'</loc></url></urlset>';
const b=xml('https://careersportal.bestsecret.com/job/Aschheim-Working-Student-Online-Marketing/87/');
const detail='<link rel="canonical" href="https://careersportal.bestsecret.com/job/Working-Student-Online-Marketing/32-en_US/">'+
 '<a href="/talentcommunity/apply/32/?locale=en_US">Apply</a><script>jobID : 32,</script>'+
 'Working Student Online Marketing Job Description Team: Marketing Job Location: Munich, Germany Position Type: Fixed-term, Part-time Work Flexibility: Hybrid, Onsite '+
 'Your Responsibilities: performance marketing campaigns on Meta and TikTok, A/B tests Your Qualifications: CRM';
test('BESTSECRET uses explicit job location and job number instead of sitemap slug and corporate site',async()=>{
 const run=d=>check('bestsecret',b,d);
 const [j]=await run(detail);
 assert.equal(j.category,'performance-marketing');
 assert.equal(j.locations[0].city,'München');
 assert.equal(j.source_job_id,'32');
 assert.equal(j.remote_type,'Hybrid');
 assert(!j.tags.includes('CRM'));
 await assert.rejects(run(detail.replace('32-en','25-en')));
 await assert.rejects(run(detail.replace('Germany','France')));
 assert.equal((await run(detail.replace('A/B tests','design')))[0].classification.decision,'review');
});
test('Bechtle German links remain private and foreign locations never become jobs',async()=>{
 const url='https://jobs.bechtle.com/job/Neckarsulm-Marketing-Manager-74172/1234/';
 const [j]=await check('bechtle',xml(url));
 assert.equal(j.classification.decision,'review');
 assert.equal(j.locations.length,0);
 await assert.rejects(check('bechtle',xml(url.replace('/job/','/gb/job/'))),{name:'PartialError'});
});
