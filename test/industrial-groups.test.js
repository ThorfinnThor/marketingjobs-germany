import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {dailyGroup} from '../src/ingest/schedule.js';
import {inLocalRegion} from '../src/lib/search.js';
const sources=JSON.parse(readFileSync(new URL('../data/sources.json',import.meta.url)));
const state=p=>'<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:p}})+'</script>';
const ld=j=>'<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',...j})+'</script>';
const run=async(id,list,detail)=>{
 const s=sources.find(s=>s.company_id===id);
 assert.equal(dailyGroup(s),'corporate');
 const r=await fetchBoard(s,{get:async u=>({body:u===s.endpoint?list:detail})});
 return r.jobs.map(j=>normalizeJob(j,s));
};
const name='Liebherr-Hausgeräte Ochsenhausen GmbH',city='Ulm',date='2026-12-03';
const path='/de-int/j/karriere/offene-stellen/777-de-5370610',title='Pflichtpraktikum UX und AB-Tests';
const row={jobId:'777',jobDetailPageUrl:path,city:{label:city},company:{name},title,workArea:{label:'Marketing / PR / Kommunikation'}};
const facet=(facetId,id)=>({facetId,values:[{selected:true,id}]});
const list=state({hydrationData:{jlpData:{pageIndex:1,locale:'de-int',detailPageId:5370610,term:'',total:1,totalJobs:1,
 facetGroups:[{facets:[facet('workArea',1013841648),facet('country',2344617153)]}],jobs:[row]}}})+'<a href="'+path+'">Stelle</a>';
const detail=state({pageModel:{components:{additionalContent:[{job:{...row,country:{value:'DE'},site:{label:city},createdDateTime:date+'T00:00:00Z',
 url:'https://career5.successfactors.eu/career?company=LiMySLive&career_job_req_id=777&career_ns=job_application&lang=de_DE'}}]}}})+
 ld({hiringOrganization:{name},title,jobLocation:{address:{addressLocality:city,addressCountry:'DE'}},datePosted:date,
  description:'Deine Aufgaben A/B Testing im E-Commerce, Auswertung und Landingpages Das bringst du mit Google Ads'});
const lie=(l,d=detail)=>run('liebherr-native',l,d);
test('Only Biberach with matching postcode is merged into the existing local filter',async()=>{
 const moved=detail.replaceAll('Ulm','Biberach');
 const other=list.replaceAll('Ulm','Biberach');
 const [job]=await lie(other,moved.replace('"addressCountry"', '"postalCode":"88400","addressCountry"'));
 assert.equal(job.locations[0].city,'Biberach an der Riß');
 assert(inLocalRegion(job));
 assert.equal((await lie(other,moved))[0].locations[0].city,'Biberach');
 assert(inLocalRegion({locations:[{city:'Wernau',region:'Baden-Württemberg',country:'DE'}]}));
 assert(!inLocalRegion({locations:[{city:'Wernau',region:'Bayern',country:'DE'}]}));
});
test('Liebherr uses the structured workplace instead of the legal entity name and requires experimentation tasks',async()=>{
 const [job]=await lie(list);
 assert.equal(job.company_id,'liebherr-ochsenhausen');
 assert.equal(job.locations[0].city,'Ulm');
 assert.equal(job.classification.decision,'publish');
 assert.equal(job.category,'cro-experimentation');
 assert.ok(!job.tags.includes('Google Ads'));
 assert.equal((await lie(list,detail.replace('E-Commerce','Produktentwicklung')))[0].classification.decision,'review');
 assert.equal((await lie(list.replace(name,'Other GmbH')))[0].classification.decision,'review');
});
test('Liebherr fails closed for changes to the filters, application, location, count or posting reference',async()=>{
 for(const bad of [list.replace('2344617153','1'),list.replace('"total":1','"total":2'),list.replace('href=','data=')])
   await assert.rejects(lie(bad));
 for(const bad of [detail.replace('_id=777','_id=778'),detail.replace('"addressLocality":"Ulm"','"addressLocality":"München"'),detail.replace(name,'Unknown')])
   await assert.rejects(lie(list,bad));
});
const bshList='<option selected="selected" value="marketing">Marketing</option><tbody data-turbo="false">'+
 '<tr><td><a href="/889-web/de/job.html">Werkstudent Website-Management</a></td><td><span title="Deutschland: München">München</span></td>'+
 '<td class="index-job-portal-valid-from">03.12.2026</td></tr></tbody> Es werden 1 Stellen angezeigt.';
const bshJob=ld({title:'Werkstudent Website-Management',hiringOrganization:{name:'BSH Hausgeräte GmbH'},
 jobLocation:[{address:{addressLocality:'München',addressCountry:'DE'}}],datePosted:date+' 00:00:00 +0100',validThrough:'2035-02-01 23:59:59 +0100',
 description:'München | Teilzeit | folgenden Aufgaben: SEO und GEO für Markenwebsites Dein Profil Paid Social'})+
 '<a href="https://jobs.bsh-group.de/jobs/889-web/job_application/new">Bewerben</a>';
const bsh=(list,d=bshJob)=>run('bsh-hausgeraete',list,d);
test('BSH requires real SEO tasks, matching active list, deadline and job-specific application',async()=>{
 const [j]=await bsh(bshList);
 assert.equal(j.category,'seo-organic');
 assert.equal(j.employment_type,'Teilzeit');
 assert.equal(j.valid_through,'2035-02-01T22:59:59.000Z');
 assert.equal((await bsh(bshList,bshJob.replace('SEO','Fotos')))[0].classification.decision,'review');
 await assert.rejects(bsh(bshList.replace('1 Stellen','2 Stellen')));
 await assert.rejects(bsh(bshList,bshJob.replace('889-web','890-web')));
});
