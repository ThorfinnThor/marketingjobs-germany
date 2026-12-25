import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFischerList,parseFischerDetail} from '../src/ingest/adapters/fischerappelt.js';
import {parseAgencyJobs,parseAgencyDetail} from '../src/ingest/adapters/agency-jobs.js';
import {normalizeJob,effectiveStatus} from '../src/lib/normalize.js';

const canonical=url=>'<link rel="canonical" href="'+url+'">';
const json=j=>'<script type="application/ld+json">'+JSON.stringify(j)+'</script>';
const tasks='Du steuerst das Budget für laufende Kampagnen und erstellst Auswertungen.';
const profile='Du kennst dich mit den wichtigsten Plattformen aus und arbeitest gerne im Team.';

test('squadt never imports archive cards or silently accepts a missing archive separator',()=>{
 const endpoint='https://squadt.com/karriere/',s={endpoint,detail_template:'squadt-jobs',company_id:'feed-da56d22edd0bb193',id:'squadt-direct'};
 const card=slug=>'<a id="link" class="ct-link job-list-item" href="'+endpoint+slug+'/"><div class="ct-code-block">SEA Manager<div class="suffix">(m/w/d)</div></div><div class="chip-jobs-category">Professional</div></a>';
 const h=canonical(endpoint)+'Welches Berufslevel passt zu dir? '+card('sea')+
   '<details><summary><div>Ältere Stellenanzeigen ansehen</div></summary><div id="disabled_jobs">'+card('old')+'</div></details></html>';
 const jobs=parseAgencyJobs(h,s),r=jobs[0];
 assert.deepEqual(jobs.map(x=>x.id),['sea']);
 assert.throws(()=>parseAgencyJobs(h.replace('disabled_jobs','other'),s));
 const detail=canonical(r.url)+'<h1>'+r.title+'</h1>Remote possible 33602 Bielefeld Klingt das ganz nach dir? '+profile+
  ' Bist du bereit für neue Herausforderungen? '+tasks+' Lust auf das nächste Level? Jetzt bewerben <label for="label-file_lebenslauf">Anhang</label>'+
  json({'@type':'JobPosting',title:r.title,hiringOrganization:{name:'squadt GmbH'},jobLocationType:'TELECOMMUTE',
    applicantLocationRequirements:{name:'Germany'},jobLocation:{address:{addressLocality:'Bielefeld',addressCountry:'Deutschland'}},
    datePosted:'2020-06-02',validThrough:'2024-06-02'})+'</html>';
 const job=normalizeJob(parseAgencyDetail(detail,r,s),s);
 assert.equal(effectiveStatus(job,'2026-01-01T00:00:00Z'),'closed');
 assert.equal(job.remote_type,'Remote');
 assert.throws(()=>parseAgencyDetail(detail.replace('2024-06-02','undated'),r,s));
 assert.throws(()=>parseAgencyDetail(detail.replace('squadt GmbH','Other'),r,s));
});

const origin='https://www.fischerappelt.de';
const title='Social Media Manager (m/w/d)';
const agency={id:'fischerappelt-direct',company_id:'fischerappelt',detail_template:'fischerappelt-group',agency_companies:{'PUK agency':'puk-agency'}};
const board=canonical(origin+'/karriere/jobs')+'<a class="jobTeaser__link" href="/jobs/senior-account-manager"><p class="jobTeaser__companies">PUK agency</p>'+
  '<h2>'+title+'</h2><div class="jobTeaser__locations">Stuttgart</div></a></html>';
const loc=slug=>'<url><loc>'+origin+'/jobs/'+slug+'</loc><lastmod>2026-01-01</lastmod></url>';
const list='<urlset>'+loc('senior-account-manager')+loc('additional-marketing')+'</urlset>';
test('sitemap supplements first page with no guessed count and detects duplicate or missing cards',()=>{
 const jobs=parseFischerList(board,list);
 assert.equal(jobs.length,2);
 assert.equal(jobs[0].title,title);
 assert.equal(jobs[1].title,undefined);
 assert.throws(()=>parseFischerList(board,list.replace('additional-marketing','senior-account-manager')));
 assert.throws(()=>parseFischerList(board,list.replace('senior-account-manager','other')));
 assert.throws(()=>parseFischerList(board,list.slice(0,-12)));
});
test('Stuttgart role uses the actual title and hiring agency even when an older slug was reused',()=>{
 const [r]=parseFischerList(board,list);
 const h=canonical(r.url)+'<h1>'+title+'</h1>PUK agency Stuttgart full-time Was du mitbringst '+tasks+' Was dich erwartet '+profile+
   ' Deine Benefits bei uns SEO <button class="form__toggle"><span class="button__label">Let&#x27;s talk</span></button>'+
   json({'@type':'JobPosting',title:'**'+title+'**',datePosted:'2026-10-13',hiringOrganization:{name:'PUK agency'},
     jobLocation:{address:{addressCountry:'Deutschland',postalCode:'70180',addressLocality:'Stuttgart'}}})+'</html>';
 const row=parseFischerDetail(h,r,agency);
 assert.equal(normalizeJob(row,agency).company_id,'puk-agency');
 assert.equal(row.locations[0].city,'Stuttgart');
 assert.doesNotMatch(row.description,/SEO/);
 assert.throws(()=>parseFischerDetail(h.replace('form__toggle','closed'),r,agency));
 assert.throws(()=>parseFischerDetail(h.replace('70180',''),r,agency));
 assert.throws(()=>parseFischerDetail(h.replace(title,'Account Manager'),r,agency));
 assert.equal(parseFischerDetail(h,r,{...agency,agency_companies:{}}).needs_detail_review,true);
});
