import test from 'node:test';
import assert from 'node:assert/strict';
import {tchiboPage,tchiboJob,fetchTchibo,tchiboEndpoint} from '../src/ingest/adapters/tchibo.js';
const page='<html><table aria-label="Suchergebnisse für . Seite 1 von 1, Ergebnisse 1 bis 1 von 1">'+
  '<tr class="data-row"><td><a href="/job/Media/123/" class="jobTitle-link">Praktikum Marketing</a>'+
  '<a class="jobTitle-link" href="/job/Media/123/">Praktikum Marketing</a>'+
  '<span class="jobLocation">Hamburg, Hamburg, DE, 22297</span></td></tr></table></html>';
const url='https://jobs.tchibo.com/job/Media/123/';
const detail='<html><link rel="canonical" href="'+url+'"><h1 id="job-title" itemprop="title">Praktikum Marketing</h1>'+
  '<p id="job-date"><strong>Datum: </strong>01.12.2026</p><span class="jobGeoLocation">Hamburg, Hamburg, DE, 22297</span>'+
  '<span>Tchibo GmbH</span><a href="/talentcommunity/apply/123/?locale=de_DE">Jetzt bewerben</a>'+
  '<span itemprop="description" class="jobdescription">Deine Aufgaben: Kampagnen für unsere Produkte entwickeln. Dein Profil: Du bist aktuell an der Hochschule eingeschrieben. Deine Vorteile: Seminare zu Meta Ads.</span></html>';
test('Tchibo matches duplicate mobile and desktop links, date, place and job ID',async()=>{
  const seen=[];
  const result=await fetchTchibo({company_id:'tchibo',endpoint:tchiboEndpoint},{get:async()=>({body:detail})},{body:page},(_,u)=>seen.push(u));
  assert.deepEqual(seen,[url]);
  const [job]=result.jobs;
  assert.equal(job.id,'123');
  assert.equal(job.date_posted,'2026-12-01');
  assert.equal(job.locations[0].city,'Hamburg');
  assert.doesNotMatch(job.description,/Meta Ads/);
  const card=tchiboPage(page,1).cards[0];
  for(const s of ['apply/123','22297','Tchibo GmbH','itemprop="title"','Deine Vorteile:','canonical','01.12.2026','</html>'])
    assert.throws(()=>tchiboJob(detail.replace(s,'other'),card));
});
test('Tchibo fails closed on a truncated search or inconsistent card',()=>{
  for(const s of ['von 1"','Seite 1','/job/Media/123/','jobLocation','</html>'])assert.throws(()=>tchiboPage(page.replace(s,'other'),1));
  assert.throws(()=>tchiboPage(page,2));
});
