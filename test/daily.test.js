import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseSmarketerBoard,parseSmarketerDetail} from '../src/ingest/adapters/smarketer.js';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {classify} from '../src/lib/taxonomy.js';
import {normalizeJob} from '../src/lib/normalize.js';
const html=await readFile(new URL('./fixtures/smarketer.html',import.meta.url),'utf8');
const source={ats:'smarketer-html',board_url:'https://www.smarketer.group/de/karriere/jobs/',endpoint:'https://www.smarketer.group/de/karriere/jobs/',allowed_hosts:['www.smarketer.group']};
const detail=raw=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'JobPosting',title:raw.title+' | Smarketer Group',description:'Deine Aufgaben: Paid Social Kampagnen mit Meta Ads und ROAS steuern.',datePosted:'2026-10-01',employmentType:'FULL_TIME',jobLocation:{address:{addressLocality:'Headquarters',addressCountry:'Germany'}},mainEntityOfPage:{'@id':raw.url+'#webpage'}}]})+'</script>';
test('Smarketer board requires the complete observed list, unique references and approved paths',()=>{
  assert.equal(parseSmarketerBoard(html,source).length,2);
  for(const changed of [html.replace('2 offene','3 offene'),html.replace('/jobs/developer/','/jobs/paid-social/'),html.replace('https://www.smarketer.group/de/karriere/jobs/developer/','https://evil.example/job/')])assert.throws(()=>parseSmarketerBoard(changed,source));
  assert.throws(()=>parseSmarketerBoard('<html>New template</html>',source));
});
test('Smarketer details require exact title and canonical reference, and never map remote to headquarters',()=>{
  const row=parseSmarketerBoard(html,source)[0];const parsed=parseSmarketerDetail(detail(row),row);
  assert.equal(parsed.date_posted,'2026-10-01');assert.deepEqual(parsed.locations,[{label:'Berlin'}]);
  assert.throws(()=>parseSmarketerDetail(detail(row),{...row,title:'Another role'}));
  assert.throws(()=>parseSmarketerDetail(detail(row),{...row,url:'https://www.smarketer.group/de/karriere/jobs/other/'}));
  const remote={...row,locations:[{label:'Remote'}],remote_type:'Remote'};
  assert.deepEqual(parseSmarketerDetail(detail(row),remote).locations,[{label:'Remote'}]);
});
test('Smarketer ingestion fetches only relevant details under robots checks and does not 304-skip changed details',async()=>{
  const row=parseSmarketerBoard(html,source)[0],requests=[],robots=[];
  const client={get:async(url,options)=>{requests.push({url,options});return {status:200,headers:{},body:url===source.endpoint?html:detail(row)};}};
  const result=await fetchBoard(source,client,{complete_snapshot:true,etag:'old'},async(s,url)=>robots.push(url));
  assert.equal(result.jobs.length,2);assert.equal(requests.length,2);assert.equal(robots.length,1);
  assert.equal(requests[0].options.headers['if-none-match'],undefined);
});
test('explicit Social Media Ads and marketing data titles retain their marketing roles',()=>{
  assert.equal(classify('Social Media Ads (Senior) Specialist').category,'paid-social');
  assert.equal(classify('Online Marketing Manager Data & Analytics').category,'analytics-tracking');
  for(const title of ['Paid Search Talent Community','Initiativbewerbung Performance Marketing','Future Opportunities Paid Social'])assert.equal(classify(title,'Your tasks: Run paid search campaigns.').decision,'reject');
  assert.equal(classify('Business Development Lead - Media Buyers','Your tasks: Close deals with media buyers.').decision,'reject');
  assert.equal(classify('Werkstudent E-Commerce Logistik – Lifecycle, Retouren','Deine Aufgaben: Retouren und Life Cycle Management.').decision,'reject');
});
test('verified ATS office evidence resolves ambiguous labels without applying company-wide country defaults',()=>{
  const s={id:'source',company_id:'company',location_evidence:[{label:'Office 63',country:'DE',city:'Berlin',region:'Berlin',evidence_url:'https://example.com/job/1',verified_at:'2026-10-27'}]};
  const raw={id:'1',title:'SEA Manager',url:'https://example.com/job/1',locations:[{label:'Office 63'}]};
  assert.equal(normalizeJob(raw,s).locations[0].city,'Berlin');
  assert.equal(normalizeJob({...raw,locations:[{label:'Another office'}]},s).classification.decision,'reject');
  assert.equal(normalizeJob({...raw,locations:[{label:'Office 63',country:'AT'}]},s).classification.decision,'reject');
  assert.equal(normalizeJob(raw,{...s,location_evidence:[{label:'Office 63',country:'DE'}]}).classification.decision,'reject');
});
