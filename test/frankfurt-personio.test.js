import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePersonioDetail} from '../src/ingest/adapters/personio-html.js';
import {classify} from '../src/lib/taxonomy.js';
const page=(job,place,duties)=>'<html><link rel="canonical" href="'+job.url+'"><h1 class="job-position-title">'+job.title+'</h1>'+
  '<div class="JobAttributes_jobMetaItemLocation__123">'+place+'</div> Vollzeit Festanstellung <a href="/job/'+job.id+'/apply">Bewerben</a>'+
  '<div class="page_jobDescription__foo">'+duties+'</div></html>';
test('Frankfurt fallback needs exact board, location, task evidence and application',()=>{
  const job={id:'123',title:'Social Media Manager',url:'https://gen-up.jobs.personio.de/job/123'};
  const s={detail_template:'frankfurt-native-personio',board_identifier:'gen-up'};
  const h=page(job,'Frankfurt am Main','Deine Aufgaben Du koordinierst die Kampagnen der Agentur für unsere Kanäle. ⚙️ Das bringst du mit Du hast schon viele Kampagnen für Agenturen begleitet. ✨ Wohin du dich entwickeln kannst: Recruiting');
  const actual=parsePersonioDetail(h,job,s);
  assert.equal(actual.locations[0].city,'Frankfurt am Main');
  assert.doesNotMatch(actual.description,/Recruiting/);
  for(const token of ['gen-up','am Main','apply','Deine Aufgaben','Das bringst du mit','</html>'])assert.throws(()=>parsePersonioDetail(h.replace(token,'andere'),job,s));
});
test('Frankfurt airport typo requires exact place and confirmation in the title',()=>{
  const job={id:'1',title:'Social Media Manager in Frankfurt am Main/ Flughafen – Teilzeit',url:'https://eclear.jobs.personio.de/job/1'};
  const s={detail_template:'frankfurt-native-personio',board_identifier:'eclear'};
  const h=page(job,'Frankfut am Main (Flughafen)','Deine Rolle Du steuerst zahlreiche Social-Media-Kampagnen und erstellst Inhalte für die sozialen Netzwerke. Open Application').replace('Vollzeit','Teilzeit');
  assert.equal(parsePersonioDetail(h,job,s).locations[0].city,'Frankfurt am Main');
  assert.throws(()=>parsePersonioDetail(h.replace('Frankfut','Andere Stadt'),job,s));
  const other={...job,title:'Social Media Manager'};
  assert.throws(()=>parsePersonioDetail(h.replace(job.title,other.title),other,s));
});
test('A content specialist needs campaign ownership across product launches and channels',()=>{
 const title='Senior Content Specialist (m/f/d) Product & Technology';
 const body='Your Responsibilities: Manage our own channels on LinkedIn for product launches.';
 assert.equal(classify(title,body).decision,'publish');
 assert.notEqual(classify(title,body.replace('product launches','maintenance')).decision,'publish');
});
