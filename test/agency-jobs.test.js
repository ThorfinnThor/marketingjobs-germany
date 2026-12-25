import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAgencyJobs,parseAgencyDetail,fetchAgency,agencyBoards} from '../src/ingest/adapters/agency-jobs.js';
import {parseSoftgardenBoard,parseSoftgardenDetail} from '../src/ingest/adapters/softgarden.js';
import {parsePersonioDetail} from '../src/ingest/adapters/personio-html.js';
import {classify} from '../src/lib/taxonomy.js';
import {normalizeJob} from '../src/lib/normalize.js';

function board(detail_template){
 const [company_id,endpoint]=agencyBoards[detail_template];
 return {company_id,endpoint,detail_template,id:company_id+'-direct'};
}
const canonical=url=>'<link rel="canonical" href="'+url+'">';
const json=j=>'<script type="application/ld+json">'+JSON.stringify(j)+'</script>';
const tasks='Du betreust die Google Ads Kampagnen unserer Kunden.';
const profile='Du verstehst die wichtigsten Kennzahlen und Tools.';

test('construktiv checks both lists, actual application, organization and deadline',()=>{
 const s=board('construktiv-jobs'),url=s.endpoint+'42-beispiel/';
 const body=canonical(s.endpoint)+['vacancy_departments','vacancies_by_department'].map(k=>
   'data-page="0" data-pages="0" data-listing-source="const_'+k+'"').join(' ')+
   '<div class="jet-engine-listing-overlay-wrap" data-url="'+url+'"><h4 class="job">SEA Manager</h4></div>'+
   '<a href="'+url+'" class="jet-engine-listing-overlay-link"></a></html>';
 const [r]=parseAgencyJobs(body,s);
 assert.equal(r.id,'42');
 assert.throws(()=>parseAgencyJobs(body.replace('data-pages="0"','data-pages="2"'),s));
 assert.throws(()=>parseAgencyJobs(body.replace('42-','99-'),s));
 const detail=canonical(url)+'<h1>SEA Manager</h1>Bremen <a href="'+url+'bewerben/">Jetzt bewerben</a>'+json({'@graph':[{
   '@type':'JobPosting',title:r.title,directApply:true,hiringOrganization:{'@id':'https://construktiv.de/#organization'},
   jobLocation:{address:{addressLocality:'Bremen',addressCountry:'DE',postalCode:'28195'}},validThrough:'2020-01-01',
   description:'Deine Aufgaben '+tasks+' So überzeugst du uns '+profile+' Was wir dir bieten'
 }]})+'</html>';
 const detailJob=parseAgencyDetail(detail,r,s);
 assert.equal(detailJob.locations[0].city,'Bremen');
 assert.equal(detailJob.valid_through,'2020-01-01');
 assert.throws(()=>parseAgencyDetail(detail.replace('#organization','#other'),r,s));
 assert.throws(()=>parseAgencyDetail(detail.replace('/bewerben/','/archiv/'),r,s));
});

test('Scholz & Friends requires a continuous sequence and unique positions across pages',async()=>{
 const s=board('sf-jobs');
 const page=(i,id)=>canonical(s.endpoint)+'<a class="link" href="/jobs/logistik-'+id+'">'+
   '<span class="label typo-headline-primary-sm">Logistik</span><span class="typo-body-md">Hamburg</span></a>'+
   '<a href="/jobs/application/initiative-job">Initiative</a>'+[1,2].map(n=>
   '<a class="page typo-body-md-bold'+(n===i?' page--active':'')+'" href="/jobs'+(n>1?'?page='+n:'')+'"'+(i===n?' aria-current="page"':'')+'>'+n+'</a>').join('')+
   (i===1?'<a href="/jobs?page=2" rel="next">Weiter</a>':'')+'</html>';
 const fetch=next=>fetchAgency(s,{get:async()=>({body:next})},{body:page(1,21)},async()=>{});
 assert.deepEqual((await fetch(page(2,22))).observed_ids,['21','22']);
 await assert.rejects(fetch(page(2,21)),/Doppelte/);
 await assert.rejects(fetch(page(1,22)),/Seitennavigation/);
});

test('OMMAX only uses matching destination links and German cities, with actual job form',()=>{
 const s=board('ommax-jobs'),url=s.endpoint+'/paid-search';
 const html=canonical(s.endpoint)+'<tr><td class="job-table-title" data-label="Location">'+
   ['Paid Search Manager','Team','München, Berlin, London','Mehr'].map(t=>'<a href="'+url+'">'+t+'</a>').join('')+'</td></tr></html>';
 const [r]=parseAgencyJobs(html,s);
 assert.deepEqual(r.locations.map(l=>l.city),['München','Berlin']);
 assert.throws(()=>parseAgencyJobs(html.replace('paid-search','other'),s));
 const detail=canonical(url)+'<h1>'+r.title+'</h1>Wen wir suchen: '+tasks+' Was Du mitbringst: '+profile+
   ' Was Dich erwartet: SEO <form data-job-application-form><input name="job_position_id" value="42">Bewirb dich</form></html>';
 assert.doesNotMatch(parseAgencyDetail(detail,r,s).description,/SEO/);
 assert.throws(()=>parseAgencyDetail(detail.replace('job_position_id','other'),r,s));
});

test('Bonnier: verified publisher must match board, employer, title and German workplace',()=>{
 const s={id:'book',company_id:'group',board_url:'https://bonnier.softgarden.io/',detail_template:'bonnier-publishers',
   publisher_companies:{'Münchner Verlagsgruppe':'publisher'}};
 const body='var complete_job_id_list = jobs_selected = [42];<div class="matchElement" id="job_id_42">'+
   '<div class="matchValue title"><a href="/job/42/paid">Performance Marketing Manager</a></div>'+
   '<div class="matchValue sg_company_id">Münchner Verlagsgruppe</div><span class="location-view-item">München</span></div></section>';
 const [r]=parseSoftgardenBoard(body,s);
 const html=canonical(r.url)+'<h1 id="main-title">'+r.title+'</h1>Wir wünschen uns: '+profile+' Deine Aufgaben: '+tasks+
   ' Klingt das spannend für dich? Online bewerben'+json({'@type':'JobPosting',title:r.title,description:'Rolle',hiringOrganization:{name:r.employer},
     jobLocation:{address:{addressLocality:'München',addressCountry:'DE'}}});
 const row=parseSoftgardenDetail(html,r,s);
 assert.equal(normalizeJob(row,s).company_id,'publisher');
 assert.throws(()=>normalizeJob(row,{...s,publisher_companies:{}}));
 assert.throws(()=>parseSoftgardenDetail(html.replace('München','Hamburg'),r,s));
 assert.throws(()=>parseSoftgardenDetail(html.replace('Münchner Verlagsgruppe','other'),r,s));
 assert.throws(()=>parseSoftgardenBoard(body.replace('sg_company_id','unused'),s));
});

test('TravelWorks suppresses artificial remote address and keeps conditional home office as hybrid',()=>{
 const s={detail_template:'travelworks-html',board_url:'https://travelworks.jobs.personio.de/'};
 const r={id:'42',url:s.board_url+'job/42',title:'SEA Manager'};
 const detail=canonical(r.url)+'<h1 class="job-position-title">'+r.title+'</h1><a href="/job/42/apply">Jetzt</a>'+json({
   '@type':'JobPosting',title:r.title,hiringOrganization:{name:'TravelWorks'},identifier:{value:'42-1'},
   description:'Deine Aufgaben '+tasks+' Dein Profil '+profile+' Was erwartet dich bei TravelWorks Hybrid-Option',
   jobLocation:['Münster','Remote'].map(addressLocality=>({address:{addressLocality,addressCountry:'DE'}}))});
 const row=parsePersonioDetail(detail,r,s);
 assert.equal(row.remote_type,'Hybrid');
 assert.deepEqual(row.locations.map(l=>l.city),['Münster']);
 assert.throws(()=>parsePersonioDetail(detail.replace('Münster','Remote'),r,s));
 assert.throws(()=>parsePersonioDetail(detail.replace('42-1','43-1'),r,s));
});

test('Content Creation requires brand and social responsibilities',()=>{
 const title='Werkstudent Content Creation';
 assert.equal(classify(title,'Deine Aufgaben:\nDu entwickelst Inhalte für Brands auf Instagram.').decision,'publish');
 assert.notEqual(classify(title,'Deine Aufgaben:\nDu pflegst interne Vorlagen.').decision,'publish');
});
