import test from 'node:test';
import assert from 'node:assert/strict';
import {mahleCards,mahleJob,fetchMahle,mahleBoard,mahleSearch} from '../src/ingest/adapters/mahle.js';
const list='Marketing UND Deutschland Ergebnisse 1 – 1 von 1 Seite 1 von 1 <tr class="data-row"><td><a href="/job/Marketing/123/" class="jobTitle-link">Marketing Trainee</a></td><td class="colLocation hidden-phone"><span>Schorndorf, DE, 73614</span></td></tr></html>';
const detail='<link rel="canonical" href="https://careers.mahle.com/job/Marketing/123/"><span itemprop="title">Marketing Trainee</span><meta itemprop="datePosted" content="2026-03-01"><meta itemprop="hiringOrganization" content="MAHLE"><meta itemprop="streetAddress" content="Schorndorf, DE, 73614"> Aufgaben und was wir bieten Kampagnen und Marketing Analytics im internationalen Team umsetzen. Was wir suchen Du hast schon erste Marketing-Erfahrung durch Praktika gesammelt. Auswahlgespräche: Frühjahr. Bewerbungsfrist Verlieren Sie keine Zeit, bewerben Sie sich, so lange die Stellenausschreibung online ist.<a href="/talentcommunity/apply/123/">JETZT BEWERBEN</a></html>';
test('MAHLE requires a complete German search and the exact application and location',async()=>{
 const source={company_id:'mahle',endpoint:mahleSearch,board_url:mahleBoard};
 const checked=[];
 const result=await fetchMahle(source,{get:async url=>{assert.equal(checked[0],url);return {body:detail};}},{body:list},async(s,url)=>checked.push(url));
 assert.equal(result.jobs.length,1);
 assert.equal(result.jobs[0].locations[0].city,'Schorndorf');
 assert.doesNotMatch(result.jobs[0].description,/Auswahlgespräche/);
 assert.throws(()=>mahleCards(list.replace('1 von 1','1 von 2')));
 assert.throws(()=>mahleCards(list.replace('DE,','AT,')));
 const [card]=mahleCards(list);
 for(const d of [detail.replace('Schorndorf','Stuttgart'),detail.replace('apply/123','apply/234'),detail.replace('JETZT BEWERBEN','bereits besetzt'),detail.replace('online ist','online ist. Nicht mehr verfügbar')])assert.throws(()=>mahleJob(d,card));
});
