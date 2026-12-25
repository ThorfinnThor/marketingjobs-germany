import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchArbeitnow} from '../src/ingest/adapters/arbeitnow.js';
import {fetchVodafone} from '../src/ingest/adapters/vodafone.js';
import {parseUnitedBoard,parseUnitedDetail} from '../src/ingest/adapters/united-internet.js';
import {parseHirschenDetail} from '../src/ingest/adapters/hirschen.js';
import {feedCompany} from '../src/lib/feed-companies.js';
import {normalizeJob,activeJobs,dedupeJobs} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';
import {matches} from '../src/lib/search.js';
import {locations} from '../src/lib/geo.js';
import {jobCard,detailBody} from '../src/lib/seo.js';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {reusableDetail} from '../src/ingest/detail-cache.js';
import {hash} from '../src/lib/safe.js';
import {parsePersonioDetail} from '../src/ingest/adapters/personio-html.js';
import {HttpClient} from '../src/ingest/http.js';
const now='2026-10-27T10:00:00.000Z',source={id:'example',company_id:'example',board_url:'https://example.com/'};
const job=(id='a')=>normalizeJob({id,title:'Performance Marketing Manager',locations:['Berlin'],url:`https://example.com/${id}`},source,now);
const apiJob=slug=>({slug,title:'SEO Manager',company_name:'Example GmbH',description:'Your tasks: Optimize SEO campaigns.',location:'Berlin',remote:false,url:`https://www.arbeitnow.com/jobs/companies/example/${slug}`});
const page=(n,rows,next)=>({body:JSON.stringify({data:rows,meta:{current_page:n},links:{next}})});

test('partner feed completes all pages, coalesces overlapping slugs, rejects unsafe pagination',async()=>{
  const s={allowed_hosts:['www.arbeitnow.com']},calls=[];
  const client={check(){},sleep:async ms=>calls.push(ms),get:async url=>{calls.push(url);return page(2,[apiJob('a'),apiJob('b')],null);}};
  const result=await fetchArbeitnow(s,client,page(1,[apiJob('a')],'https://www.arbeitnow.com/api/job-board-api?page=2'),async()=>{});
  assert.equal(result.status,'complete');assert.equal(result.jobs.length,2);assert.equal(result.jobs[0].date_posted,null);assert.ok(calls.includes(3000));
  await assert.rejects(fetchArbeitnow(s,client,page(1,[],'https://evil.example/api?page=2'),async()=>{}),/Folgelink/);
  await assert.rejects(fetchArbeitnow(s,{...client,get:async()=>{throw Error('HTTP 429');}},page(1,[apiJob('a')],'https://www.arbeitnow.com/api/job-board-api?page=2'),async()=>{}),/429/);
  await assert.rejects(fetchArbeitnow(s,client,{body:'{"data":[]}'},async()=>{}),/Pagination/);
});
test('partner employers match known legal names without inventing websites or sectors',()=>{
  const existing={id:'known',name:'Example GmbH',slug:'example',website:'https://example.com',employer_type:'agency'};
  assert.equal(feedCompany('Example',[existing],{id:'feed'}).id,'known');
  const unknown=feedCompany('New Employer',[],{id:'feed'});assert.equal(unknown.website,null);assert.equal(unknown.employer_type,null);
  assert.equal(feedCompany('New Employer',[],{id:'feed'}).id,unknown.id);
  assert.notEqual(feedCompany('New Employer',[{...existing,name:'New Employer AG'},{...existing,id:'other',name:'New Employer GmbH'}],{id:'feed'}).id,'known');
});
test('current underlying ATS openings merge languages/locations and expired aliases cannot suppress them',()=>{
  const a={...job('a'),source_position_id:'position'},b={...job('b'),source_position_id:'position',title:'Performance Marketing Lead',locations:locations(['München'])};
  const merged=dedupeJobs([a,b]);assert.equal(merged.length,1);assert.equal(merged[0].locations.length,2);assert.ok(merged[0].alternate_titles.includes(b.title));assert.equal(a.locations.length,1);
  const closed={...a,id:'0',status:'closed'};assert.equal(activeJobs([closed,b],now).length,1);
  assert.equal(activeJobs([{...a,valid_through:'2026-10-26T00:00:00.000Z'}],now).length,0);
  const partner={...a,id:'arbeitnow:copy',source_type:'partner-feed',source_url:'https://www.arbeitnow.com/jobs/copy',remote_type:'Hybrid'};
  assert.equal(dedupeJobs([partner,a])[0].id,a.id);assert.equal(dedupeJobs([partner,a]).length,1);
});
test('broader marketing and media roles need role evidence and retain separate focus filtering',()=>{
  for(const title of ['Brand Marketing Manager','Content Marketing Manager','Social Media Manager','Marketing Manager'])assert.equal(classify(title).decision,'publish',title);
  assert.equal(classify('Client Service Manager','Dein Job: Du entwickelst Mediastrategien und steuerst Werbekampagnen. Darum du: Erfahrung mit SQL.').category,'media-campaign-strategy');
  assert.notEqual(classify('Client Service Manager','About us: We develop Mediastrategien und Werbekampagnen. Your tasks: Handle support requests.').decision,'publish');
  for(const title of ['Finance Manager Marketing','Procurement Marketing Manager','Sales Marketing Manager','Software Engineer Marketing','Talent Pool Social Media','IT Inhouse Consultant ERP & CRM'])assert.notEqual(classify(title,'Your tasks: Plan marketing campaigns.').decision,'publish',title);
  const broader=normalizeJob({id:'social',title:'Social Media Manager',locations:['Berlin'],url:'https://example.com/social'},source,now);
  assert.equal(broader.focus,'broader');assert.equal(matches({...broader,company:'Example'},new URLSearchParams('focus=specialist')),false);assert.equal(matches({...broader,company:'Example'},new URLSearchParams('focus=broader')),true);
});
test('official municipality names extend Germany coverage without fabricating coordinates or foreign locations',()=>{
  assert.deepEqual(locations(['Speyer']).map(l=>[l.city,l.country,l.lon]),[['Speyer','DE',null]]);
  assert.equal(locations(['Berlin, France']).length,0);assert.equal(locations(['Berlin, New Hampshire, United States']).length,0);
  assert.equal(locations(['Unknown Village']).length,0);
});
test('partner provenance is visible beside each job and the apply link is labelled honestly',()=>{
  const j=normalizeJob({id:'feed',title:'SEO Manager',locations:['Berlin'],url:apiJob('a').url},{id:'arbeitnow-api',ats:'arbeitnow-api',company_id:'example'},now);
  const company={id:'example',slug:'example',name:'Example',employer_type:null};
  assert.match(jobCard(j,company),/Quelle:.*Arbeitnow/);const detail=detailBody(j,company,'https://example.com',now);
  assert.match(detail,/Anzeige bei Arbeitnow öffnen/);assert.doesNotMatch(detail,/Beim Arbeitgeber bewerben|application\/ld\+json/);
});
test('Vodafone completes pagination and validates current detail/apply status before publication',async()=>{
  const s={endpoint:'https://jobs.vodafone.com/api/pcsx/search?domain=vodafone.com&query=Marketing&location=Germany&start=0',board_url:'https://jobs.vodafone.com/',allowed_hosts:['jobs.vodafone.com']};
  const position={id:1,name:'SEO Manager',locations:['Düsseldorf, Germany'],positionUrl:'/careers/job/1',postedTs:1790000000};
  const answer=(positions,count=2)=>({body:JSON.stringify({status:200,error:{message:'',body:''},data:{positions,count}})});
  const client={get:async url=>url.includes('position_details')?{body:JSON.stringify({status:200,error:{message:'',body:''},data:{...position,jobDescription:'Your tasks: Manage SEO campaigns.',publicUrl:'https://jobs.vodafone.com/careers/job/1',positionUserActions:{applyAction:{status:'allowed'}}}})}:answer([{...position,id:2,name:'Sales Associate'}])};
  const result=await fetchVodafone(s,client,answer([position]),async()=>{});assert.equal(result.jobs.length,2);assert.ok(result.jobs[0].description.includes('SEO campaigns'));assert.equal(result.jobs[0].date_posted,new Date(position.postedTs*1000).toISOString());
  await assert.rejects(fetchVodafone(s,{get:async()=>answer([position],3)},answer([position]),async()=>{}),/verändert/);
  await assert.rejects(fetchVodafone(s,{get:async()=>({body:JSON.stringify({status:200,data:{...position,jobDescription:'x'},metadata:{isFallback:true}})})},answer([position],1),async()=>{}),/Detail/);
});
test('United Internet checks listed totals, stable IDs and matching native structured details',()=>{
  const html='Es wurden 1 Ergebnisse gefunden.<a href="/jobs-karriere/stellenangebot/sf-42-seo-manager/"><div class="joboffer-title text-default show-for-large">SEO Manager</div><div><i class="far fa-map-marker-alt"></i>Berlin</div><div><i class="far fa-hashtag"></i>SF-42</div></a>';
  const [row]=parseUnitedBoard(html,{board_url:'https://www.united-internet.de/'});assert.equal(row.id,'SF-42');
  assert.throws(()=>parseUnitedBoard(html.replace('1 Ergebnisse','2 Ergebnisse'),{board_url:'https://www.united-internet.de/'}),/unvollständig/);
  const detail='<div class="joboffer-details" data-job-id="42"></div><script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',title:'SEO Manager',description:'<h2>Aufgaben</h2><p>SEO campaigns</p>',jobLocation:[{address:{addressLocality:'Berlin',addressCountry:'DE'}}]})+'</script>';
  assert.equal(parseUnitedDetail(detail,row).locations[0].country,'DE');assert.throws(()=>parseUnitedDetail(detail.replace('data-job-id="42"','data-job-id="43"'),row),/identität/i);
});
test('Hirschen verifies native post identity and excludes form and similar-job boilerplate',()=>{
  const row={id:'42',title:'Social Media Manager',url:'https://hirschen-group.com/job/social-media-manager-100/'};
  const html='<article class="job-post"><h1>Social Media Manager</h1><h2>Was zu tun ist</h2><p>Social media campaigns</p><div id="apply-now">Bewerbungsformular</div>Similar Jobs: SQL</article><input name="page_url" value="'+row.url+'"><input name="page_id" value="42"><input name="wpforms[post_id]" value="42">';
  const parsed=parseHirschenDetail(html,row);assert.doesNotMatch(parsed.description,/Similar Jobs|Bewerbungsformular/);assert.throws(()=>parseHirschenDetail(html.replace('name="page_id" value="42"','name="page_id" value="43"'),row),/identität/i);
});
test('daily lists reconfirm unchanged details while new/changed and overdue details are fetched',async()=>{
  const s={...source,ats:'personio-html',endpoint:'https://example.com/',allowed_hosts:['example.com']};
  const board='<span class="page_jobsGroupCount__abc">1</span><a class="page_job__a job-box" href="/job/42"><h3>Junior Performance Marketing Manager</h3></a>';
  const detail='<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',title:'Junior Performance Marketing Manager',description:'Your tasks: Google Ads campaigns.',jobLocation:{address:{addressLocality:'Berlin',addressCountry:'DE'}}})+'</script>';
  const calls=[],client={get:async url=>{calls.push(url);return {status:200,headers:{},body:url===s.endpoint?board:detail};}};
  const first=await fetchBoard(s,client,{},async()=>{},now);assert.equal(calls.length,2);assert.equal(first.jobs.length,1);
  const previous={complete_snapshot:true,detail_cache:first.detail_cache};calls.length=0;
  const second=await fetchBoard(s,client,previous,async()=>{},'2026-10-27T11:00:00.000Z');assert.equal(calls.length,1);assert.deepEqual(second.reused_ids,['42']);assert.deepEqual(second.observed_ids,['42']);assert.equal(second.jobs.length,0);
  calls.length=0;await fetchBoard(s,client,previous,async()=>{},'2026-11-05T11:00:00.000Z');assert.equal(calls.length,2);
  const raw={id:'42',title:'New title'};assert.equal(reusableDetail({complete_snapshot:true,detail_cache:{'42':{fingerprint:hash({...raw,title:'Old title'}),verified_at:now}}},raw,s.id,now),false);
});
test('observed native Personio detail fallback requires explicit approval and matching identity',()=>{
  const row={id:'42',title:'Commerce Media Manager',url:'https://example.com/job/42'};
  const html='<link rel="canonical" href="https://example.com/job/42?language=de"><h1 class="job-position-title">Commerce Media Manager</h1><a href="/job/42/apply">Bewerben</a><div class="JobAttributes_jobMetaItemLocation__abc"><span>Hamburg</span></div><div class="page_jobDescription__abc"><h2>Ihre Aufgaben</h2><div><p>Amazon PPC campaigns</p></div></div><footer>Unrelated SQL</footer>';
  assert.throws(()=>parsePersonioDetail(html,row),/ohne JobPosting/);
  const parsed=parsePersonioDetail(html,row,{detail_template:'verified-native-personio'});assert.deepEqual(parsed.locations,['Hamburg']);assert.doesNotMatch(parsed.description,/Unrelated SQL/);
  assert.throws(()=>parsePersonioDetail(html.replace('/job/42?','/job/43?'),row,{detail_template:'verified-native-personio'}),/identität/i);
});
test('WENKO verifies office and reversed sections without promoting benefits or the office code',()=>{
  const source={detail_template:'wenko-native-personio',company_id:'wenko-wenselaar'};
  const job={id:'91',url:'https://wenko-wenselaar.jobs.personio.de/job/91',title:'SEA Manager'};
  const html='<link rel="canonical" href="'+job.url+'"><h1 class="job-position-title">'+job.title+'</h1>'+
    '<div class="JobAttributes_jobMetaItemLocation__test">1000 Wenko Hilden</div> Teilzeit Festanstellung Auf diese Stelle bewerben <a href="/job/91/apply">Jetzt</a>'+
    '<div class="page_jobDescription__test">Warum wir? Remote-Events und SQL-Trainings. Ihr Profil Erfahrung mit der Analyse von Google Ads. Ihre Aufgaben Auswertung und Optimierung unserer SEA-Kampagnen.</div>';
  const parse=h=>parsePersonioDetail(h,job,source);
  const j=parse(html);
  assert.equal(j.locations[0].city,'Hilden');
  assert.equal(j.employment_type,'Teilzeit');
  assert.equal(j.remote_type,null);
  assert.match(j.description,/^Deine Aufgaben:\nAuswertung/);
  assert.doesNotMatch(j.description,/SQL|Remote/);
  for(const token of ['Hilden','Ihre Aufgaben','Ihr Profil','/apply'])assert.throws(()=>parse(html.replace(token,'-')));
});
test('Orca keeps two alternative locations on one job and validates the application and sections',()=>{
  const source={detail_template:'orca-native-personio',company_id:'orca-group'};
  const job={id:'91',url:'https://orca-group.jobs.personio.com/job/91',title:'Content Marketing Manager'};
  const html='<link rel="canonical" href="'+job.url+'?language=de"><h1 class="job-position-title">'+job.title+'</h1>'+
    '<div class="JobAttributes_jobMetaItemLocation__test">München oder Großraum Rosenheim</div> Vollzeit Festanstellung Auf diese Stelle bewerben <a href="/job/91/apply">Bewerben</a>'+
    '<div class="page_jobDescription__test">Deine Aufgaben Du koordinierst Inhalte und wertest Kampagnen aus. Dein Profil Erfahrung mit Content und Webanalyse. Warum wir? SQL</div>';
  const parse=h=>parsePersonioDetail(h,job,source);
  assert.deepEqual(parse(html).locations.map(l=>l.city),['München','Großraum Rosenheim']);
  assert.doesNotMatch(parse(html).description,/SQL/);
  assert.throws(()=>parse(html.replace('München','Wien')),/Arbeitsort/);
  assert.throws(()=>parse(html.replace('/91/apply','/92/apply')),/identität/);
  assert.throws(()=>parse(html.replace('Dein Profil','Erfahrung')),/Aufgaben/);
});
test('apo.com checks the workplace, application and actual work arrangement before importing',()=>{
  const source={detail_template:'apo-native-personio',company_id:'apo'};
  const job={id:'82',url:'https://apo.jobs.personio.de/job/82',title:'Marketing Manager'};
  const html='<link rel="canonical" href="'+job.url+'"><h1 class="job-position-title">'+job.title+'</h1>'+
    '<div class="JobAttributes_jobMetaItemLocation__test">Markkleeberg, Hybrid, Remote</div> Vollzeit Festanstellung Auf diese Stelle bewerben <a href="/job/82/apply">Bewerben</a>'+
    '<div class="page_jobDescription__test">Deine Aufgaben bei uns Du planst alle CRM-Kampagnen und misst die Conversion. Das bringst du mit Praxiserfahrung mit Google Analytics. Das bieten wir dir SQL Markkleeberg bei Leipzig, 0-100% Remote Work</div>';
  const parse=h=>parsePersonioDetail(h,job,source);
  assert.equal(parse(html).remote_type,'Remote');
  assert.equal(parse(html.replace('100%','60%')).remote_type,'Hybrid');
  assert.doesNotMatch(parse(html).description,/SQL/);
  assert.throws(()=>parse(html.replace('Markkleeberg','Wien')),/Arbeitsort/);
  assert.throws(()=>parse(html.replace('/82/apply','/83/apply')),/identität/);
});
test('provider-specific pacing adds a stricter interval without weakening the global limiter',async()=>{
  const waits=[],client=new HttpClient({spacing:1000,hostSpacing:{'example.com':3000},sleep:async ms=>waits.push(ms),resolve:async()=>[{address:'1.1.1.1',family:4}],transport:async()=>({status:200,headers:{},body:''})});
  await client.get('https://example.com/a',{hosts:['example.com']});await client.get('https://example.com/b',{hosts:['example.com']});
  assert.equal(client.requests,2);assert.ok(waits.some(ms=>ms>2900));
});
