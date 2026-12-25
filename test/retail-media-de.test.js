import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {marketingPage,marketingDetail,marketingSearch,fetchMarketingSearch} from '../src/ingest/adapters/retail-media-de.js';
import {parseSouthernList,reviewedVfbPosting,southernBoards} from '../src/ingest/adapters/southern-careers.js';
import {parseRecruitee} from '../src/ingest/adapters/recruitee.js';

const source={company_id:'kaufland',endpoint:marketingSearch.kaufland};
const title='Praktikant Kampagnenmanagement (m/w/d)',path='/Deutschland/job/Heilbronn/123/';
const list='<html><div aria-label="Suchergebnisse für Marketing. Seite 1 von 1, Ergebnisse 1 bis 1 von 1"></div>'+
 '<tr class="data-row"><td><a href="'+path+'" class="jobTitle-link">'+title+'</a><a class="jobTitle-link" href="'+path+'">'+title+'</a>'+
 '<span class="jobLocation">Heilbronn, DE, 74072</span></td></tr></html>';
const [card]=marketingPage(list,source,1).cards;
const detail='<html><meta name="robots" content="index"><link rel="canonical" href="'+card.url+'"><meta itemprop="streetAddress" content="Heilbronn, DE, 74072">'+
 '<meta itemprop="datePosted" content="Fri Dec 18 02:00:00 UTC 2026"><meta itemprop="hiringOrganization" content="Kaufland">'+
 '<span lang="de" itemprop="title">'+title+'</span><span itemprop="description">#teamkaufland Das erwartet dich bei uns Du planst und betreust Kampagnen im Bereich Social Media. '+
 'Das bieten wir Ein Kurs in Salesforce. Was dich ausmacht Ein Studium im Bereich Marketing. Ein Anschreiben?</span><a href="/talentcommunity/apply/123/?locale=de_DE">Jetzt bewerben</a></html>';
test('Kaufland requires complete search and live DE application, excluding benefits',async()=>{
 const seen=[];
 const r=await fetchMarketingSearch(source,{get:async()=>({body:detail})},{body:list},(_,u)=>seen.push(u));
 assert.deepEqual(seen,[card.url]);
 assert.equal(r.jobs[0].date_posted,'2026-12-18');
 assert.equal(r.jobs[0].locations[0].city,'Heilbronn');
 assert.doesNotMatch(r.jobs[0].description,/Salesforce/);
 for(const token of ['Kaufland','Heilbronn, DE','canonical','apply/123','Was dich ausmacht','datePosted'])
   assert.throws(()=>marketingDetail(detail.replace(token,'X'),source,card));
 for(const token of ['Seite 1 von 1','bis 1 von 1',path,title,'Marketing.'])
   assert.throws(()=>marketingPage(list.replace(token,'X'),source,1));
 const page=list.replace('1 von 1,','1 von 2,').replace('bis 1 von 1','bis 1 von 2');
 assert.throws(()=>marketingPage(page,source,1));
 const next=page+'<a href="?q=Marketing&amp;searchby=location&amp;d=15&amp;startrow=1" rel="nofollow" title="Seite 2">';
 await assert.rejects(fetchMarketingSearch(source,{get:async()=>({body:next})},{body:next},()=>{}));
});
test('ProSiebenSat.1 uses its own portal, identity and sections',()=>{
 const s={company_id:'prosiebensat1',endpoint:marketingSearch.prosiebensat1};
 const page=list.replaceAll('/Deutschland/job/','/job/');
 const [c]=marketingPage(page,s,1).cards;
 const h=detail.replace(card.url,c.url).replace('Kaufland','prosiebens').replace('#teamkaufland','ProSiebenSat.1 ist').replace('Das bieten wir', 'Das bringst du mit Mehrjährige Erfahrung im Digitalmarketing.').replace('Was dich ausmacht','Das bieten wir dir');
 assert.equal(marketingDetail(h,s,c).id,'123');
 assert.throws(()=>marketingDetail(detail,s,c));
});
test('Bad Waldsee requires a reviewed PDF, matching list title and identical bytes',()=>{
 const [company_id,endpoint]=southernBoards['waldsee-pdf'];
 const s={company_id,endpoint,detail_template:'waldsee-pdf'};
 const url='https://www.3d-model.com/wp-content/uploads/2025/10/Stellenausschreibung_Online-Marketing.pdf';
 const list='<html>Schau dir unsere aktuellen Stellenangebote an<p>Werkstudent Marketing</p><a href="'+url+'">Mehr</a>Theorie trifft Praxis</html>';
 const [r]=parseSouthernList(list,s);
 const bytes=Buffer.from('%PDF-example');
 s.reviewed_pdfs=[{url,list_title:r.title,title:r.title,employment_type:'Werkstudent',tasks:'SEO und CRM',sha256:createHash('sha256').update(bytes).digest('hex')}];
 assert.equal(reviewedVfbPosting(bytes,r,s).locations[0].city,'Bad Waldsee');
 assert.equal(reviewedVfbPosting(Buffer.from('%PDF-change'),r,s).needs_detail_review,true);
 assert.equal(reviewedVfbPosting(bytes,{...r,title:'Other'},s).needs_detail_review,true);
 assert.throws(()=>parseSouthernList(list.replace('www.3d-model.com','unverified.example'),s));
});
test('OnlineDialog separates duties from agency pitches and requirements',()=>{
 const [j]=parseRecruitee({offers:[{title:'Teamhead Social Media',id:23,careers_url:'https://onlinedialog.recruitee.com/o/teamhead',description:'<p>Google Ads</p><p>Als Teamhead betreust du die Social Media Kanäle.</p><p>Was du mitbringst</p><p>Salesforce</p>'}]});
 assert.match(j.description,/betreust/);
 assert.doesNotMatch(j.description,/Google Ads|Salesforce/);
});
