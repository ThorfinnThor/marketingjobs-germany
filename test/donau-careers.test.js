import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {millPosting,millJob,millDetail,ventisBoard,ventisList,ventisDetail} from '../src/ingest/adapters/donau-careers.js';
import {sixtList,sixtSearch} from '../src/ingest/adapters/sixt.js';
import {parsePfeifferFeed} from '../src/ingest/adapters/southern-expansion.js';
const ld=j=>'<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',...j})+'</script>';
const source=(company_id,detail_template,endpoint,board_url=endpoint)=>({company_id,detail_template,endpoint,board_url,ats:'native-approved',allowed_hosts:[new URL(endpoint).hostname]});

test('SchapfenMühle requires the exact employer, task evidence, expiry and working application reference',async()=>{
 const id=millPosting.split('/').at(-1);
 const j={title:'Produkt-/Marketingmanager (m/w/d)',datePosted:'2023-11-13',validThrough:'2027-03-31T21:59:00Z',
  identifier:{value:id},hiringOrganization:{name:'SchapfenMühle GmbH & Co. KG'},
  jobLocation:{address:{postalCode:'89081',addressLocality:'Ulm',addressCountry:'de',streetAddress:'Franzenhauserweg 21'}},
  description:'Ihr Aufgabengebiet: Mitarbeit beim Verpackungsmanagement, Planung der Produktrelaunches und Ausbau des Social-Media-Kanals. Ihr Profil: Berufserfahrung im Marketing für Lebensmittel. Wir bieten: SQL'};
 const page='<link href="'+millPosting+'" rel="canonical"/><a href="https://jobs.b-ite.com/de/jobposting/'+id+'0/apply">Bewerben</a>'+ld(j);
 const row=millDetail(page);
 assert.equal(row.url,millJob);
 assert.equal(row.valid_through,j.validThrough);
 assert.equal(row.locations[0].city,'Ulm');
 assert.doesNotMatch(row.description,/SQL/);
 for(const key of ['89081','validThrough','Produktrelaunches','/apply','SchapfenMühle'])assert.throws(()=>millDetail(page.replace(key,'x')));
 const s=source('schapfenmuehle','schapfenmuehle-posting',millPosting,millJob);
 const run=status=>fetchBoard(s,{get:async()=>{throw new Error('HTTP '+status);}});
 assert.deepEqual((await run(410)).closed_ids,[id]);
 await assert.rejects(run(403),/403/);
 await assert.rejects(run(404),/404/);
});

test('e-ventis cross-checks card IDs, job locations, identity and German local closing time',()=>{
 const path='/de/job__seo__76.html',url=ventisBoard.slice(0,-1)+path;
 const page='<link rel="canonical" href="'+ventisBoard+'">Stellenangebote <div data-viewlet-job-job-id="76"><a href="'+path+'" title="SEO Manager">SEO</a><a href="'+path+'" class="ev-box-btn-default ev-btn-details">Details</a></div><footer></footer>';
 const [c]=ventisList(page);
 assert.equal(c.url,url);
 assert.throws(()=>ventisList(page.replace('id="76"','id="79"')));
 assert.throws(()=>ventisList(page.replace('</footer>','')));
 const j={title:'SEO Manager (m/w/d)',employmentType:'FULL_TIME',description:'Information',datePosted:'2024-03-01',
   hiringOrganization:{name:'e-ventis GmbH',sameAs:'https://www.e-ventis.de'},
   jobLocation:{address:{addressLocality:'Grafenau',addressCountry:'DE',postalCode:'94481'}},validThrough:'2027-04-30T23:59'};
 const detail='<link rel="canonical" href="'+url+'"><span>Jetzt bewerben</span><div class="jbm-job-content-tasks-body">Aufbau der Suchstrategie für verschiedene lokale Marken.</div><div class="jbm-job-content-profile-body">Erfahrung im Umgang mit Google Ads.</div>'+ld(j);
 assert.equal(ventisDetail(detail,c).valid_through,'2027-04-30T21:59:00.000Z');
 assert.equal(ventisDetail(detail.replace('04-30','01-30'),c).valid_through,'2027-01-30T22:59:00.000Z');
 assert.throws(()=>ventisDetail(detail.replace('94481','94480'),c));
 assert.throws(()=>ventisDetail(detail.replace('04-30','04-31'),c));
});

test('SIXT rejects partial lists and merges alternate ads by the actual requisition number',async()=>{
 const items=[1,2].map(n=>({slug:'12345678-9abc-4abc-9abc-123456789ab'+n,title:'CRM Manager '+n,city:'München',
   url:'/de/jobs/12345678-9abc-4abc-9abc-123456789ab'+n,role:'Marketing & Communications',country_slug:'DE',trashed:false}));
 const data={items,filters:{country:'DE',role:'3310111'},page:1,has_more:false,total:2};
 const board='<span class="js-jobs-counter-animated">2</span>'+items.map(x=>'<a href="'+x.url+'" class="stretched-link text-reset">Anzeige</a>').join('')+
   "window.__JOB_SEARCH_INITIAL_STATE__ = JSON.parse('"+JSON.stringify(data).replaceAll('"','\\u0022')+"');";
 for(const changed of [board.replace('>2<','>1<'),board.replace('false','true'),board.replace('3310111','other')])assert.throws(()=>sixtList(changed));
 const s=source('sixt','sixt-marketing',sixtSearch);
 const get=async url=>{
   if(url===sixtSearch)return {body:board};
   const x=items.find(r=>url.endsWith(r.slug));
   const record={title:x.title,identifier:{value:'REF10987B'},datePosted:'2026-09-0'+x.slug.at(-1),url,directApply:true,
    hiringOrganization:{name:'SIXT Germany'},jobLocation:{address:{addressLocality:x.city,addressCountry:'Germany'}},
    description:'YOURS TO OWN Develop and test campaigns for customer lifecycle. YOUR SKILLS MATTER Hands-on experience running CRM projects. WHAT WE OFFER SQL'};
   return{body:'<link rel="canonical" href="'+url+'"><a href="'+x.url+'/apply">Apply</a>'+ld(record)};
 };
 const seen=[];
 const r=await fetchBoard(s,{get},{},async(_,url)=>seen.push(url));
 assert.equal(seen.length,2);
 assert.equal(r.raw_count,2);
 assert.equal(r.jobs.length,1);
 assert.equal(r.jobs[0].id,'REF10987B');
 assert.equal(r.jobs[0].title,'CRM Manager 2');
 assert.doesNotMatch(r.jobs[0].description,/SQL/);
});

test('PFEIFFER & MAY rejects missing entries and extracts a role only from known headings',()=>{
 const board='https://pfeiffer-may-gruppe.career.softgarden.de/',url=board+'jobs/123/X/',s={board_url:board,allowed_hosts:[new URL(board).hostname]};
 const j={'@type':'JobPosting',identifier:{value:'123'},title:'Marketing Manager',hiringOrganization:{name:'PFEIFFER & MAY SE'},
   url,'@id':url+'#jobposting',directApply:true,jobLocation:{address:{addressLocality:'Neu-Ulm',addressCountry:'DE'}},
   description:'Ihr Platz bei uns Sie steuern die digitalen Kampagnen. Sie begeistern uns – Ihr Profil Erfahrung in der Kampagnenplanung. Unser Einsatz – Ihre Vorteile SQL'};
 const d={'@type':'DataFeed',meta:{source:board,schema:'https://schema.org/JobPosting'},numberOfItems:1,dataFeedElement:[{'@type':'DataFeedItem',item:j}]};
 assert.equal(parsePfeifferFeed(d,s)[0].locations[0].city,'Neu-Ulm');
 assert.throws(()=>parsePfeifferFeed({...d,numberOfItems:2},s));
 j.description='Ohne Abschnitte';
 assert.throws(()=>parsePfeifferFeed(d,s));
});
