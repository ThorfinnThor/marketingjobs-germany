import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLandig, parseLandigDetail, parseCompassioList} from '../src/ingest/adapters/regional-commerce.js';
import {parseRegionalList} from '../src/ingest/adapters/regional-native.js';
import {parseUnitedBoard} from '../src/ingest/adapters/united-internet.js';
import {parseEmployerList} from '../src/ingest/adapters/employer-native.js';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
import {classify} from '../src/lib/taxonomy.js';

const s={board_url:'https://test.example/',allowed_hosts:['test.example']};
const ld=data=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';

test('Landig accepts a separate current detail only for the listed job and employer',()=>{
 const board='<html>Aktuelle Stellenangebote<div class="jobs-container"><a class="jobs-item" data-title="SEO Manager" data-occupation-category="Marketing" href="/job-detail/34/seo-manager/">SEO Manager</a></div></html>';
 const [r]=parseLandig(board,s);
 const j={'@type':'JobPosting','@id':r.url+'#jobposting',identifier:{value:34},title:r.title,hiringOrganization:{name:'Landig + Lava GmbH & Co. KG'},jobLocation:{address:{addressLocality:'Bad Saulgau',addressCountry:'DE'}},description:'Deine Aufgaben: technische Suchmaschinenoptimierung. Dein Profil: SEO und HTML Kenntnisse. Wer wir sind: Meta Ads.'};
 const detail='<html><link rel="canonical" href="'+r.url+'"><h1>'+r.title+'</h1>Jetzt online bewerben'+ld(j)+'</html>';
 assert.equal(parseLandigDetail(detail,r,s).locations[0].city,'Bad Saulgau');
 assert.throws(()=>parseLandigDetail(detail.replace('"value":34','"value":35'),r,s));
 assert.throws(()=>parseLandigDetail(detail.replace('Jetzt online bewerben',''),r,s));
 assert.throws(()=>parseLandig(board.replace('data-occupation-category','missing'),s));
});

test('compassio refuses shortened lists even with a complete page footer',()=>{
 const board='<html><h2><span>1 Stellen</span> gefunden</h2><div class="results"><a class="srow" data="social_1-2-3" href="/stellen/social_1-2-3"><h3>Social Media Manager</h3></a></div><footer class="site-footer"></footer></html>';
 assert.equal(parseCompassioList(board,s).length,1);
 assert.throws(()=>parseCompassioList(board.replace('1 Stellen','2 Stellen'),s));
});

test('Lucent counts filled cards as closed even if they accept future applications',()=>{
 const source={...s,detail_template:'lucent-schema'},items=['CRM','SEO'].map((name,i)=>({name,position:i+1,url:s.board_url+'karriere/'+name}));
 const post={'@type':'JobPosting',title:'SEO',url:items[1].url,description:'Deine Aufgaben: SEO.',jobLocation:{address:{addressLocality:'Nersingen',addressCountry:'DE'}}};
 const board='Aktuell 1 offene Positionen<a class="job" href="/karriere/CRM">CRM Plätze aktuell vergeben Zur Stelle</a><a class="job" href="/karriere/SEO">SEO · Hybrid Zur Stelle</a>'+ld({'@graph':[{'@type':'ItemList',itemListElement:items},post]});
 const [a,b]=parseRegionalList(board,source);
 assert.equal(a.closed,true);assert.equal(b.remote_type,'Hybrid');
 assert.throws(()=>parseRegionalList(board.replace('Plätze aktuell vergeben',''),source));
 assert.throws(()=>parseRegionalList(board.replace('/karriere/SEO','/karriere/CRM'),source));
 assert.throws(()=>parseRegionalList(board.replace('"title":"SEO"','"title":"CRM"'),source));
});

test('Mihalca CMS migration keeps job identity and verifies the workplace and application',()=>{
 const board='1 von 1 Stellen<details class="job" data-ort="ulm" data-zeit="vollzeit"><h3>Content Creator & Marketing Manager (m/w/d)</h3>Ulm Vollzeit Deine Aufgaben: Social Media Kampagnen und Marketing für unsere Marke selbständig betreuen. Was wir suchen: Erfahrung. Was wir bieten: Benefits.<a href="/bewerbung/?stelle=content-marketing">Bewerben</a></details>';
 const src={...s,detail_template:'mihalca-native'};
 assert.equal(parseRegionalList(board,src)[0].id,'heading-3113362');
 assert.throws(()=>parseRegionalList(board.replace('data-ort="ulm"','data-ort="bonn"'),src));
 assert.throws(()=>parseRegionalList(board.replace('1 von 1','1 von 2'),src));
});

test('UZIN requires a complete single page or real pagination links',()=>{
 const board='<html>Jobportal<div class="card card-job "><a href="/karriere/jobportal/detail/1/seo"><h3>SEO</h3></a></div><div class="data-job-not-found hidden"></div>Zum internationalen Jobportal</html>';
 const src={...s,detail_template:'uzin-native'};
 assert.equal(parseEmployerList(board,src).jobs.length,1);
 assert.throws(()=>parseEmployerList(board+'<a rel="next">',src));
 assert.throws(()=>parseEmployerList(board.replace(' hidden',''),src));
});

test('United Internet never merges unrelated locations with a reused reference',()=>{
 const line=(id,title,city)=>'<a href="/stellenangebot/'+id+'-event"><div class="joboffer-title show-for-large">'+title+' (w/m/d)</div><div><i class="fa-hashtag"></i>I-1681</div><div><i class="fa-map-marker-alt"></i>'+city+'</div></a>';
 const board='Es wurden 2 Ergebnisse gefunden'+line('5027317101','Event Marketing Manager','Berlin')+line('5027358101','Event Manager','Ulm');
 const src={...s,withheld_job_ids:['I-1681']};
 assert.throws(()=>parseUnitedBoard(board,s));
 assert.throws(()=>parseUnitedBoard(board.replace('5027317101','12345'),src));
 assert.deepEqual(parseUnitedBoard(board,src)[0].locations,['Berlin']);
});

test('Personio remote requires the reviewed benefit as well as a German posting',()=>{
 const xml='<workzag-jobs><position><id>119</id><name>CRM Manager</name><office>Germany</office><jobDescription><name>Tasks</name><value>Newsletter</value></jobDescription><jobDescription><name>Profile</name><value>Experience</value></jobDescription><jobDescription><name>Benefits</name><value>We are fully remote in Germany</value></jobDescription></position></workzag-jobs>';
 const src={...s,role_sections:{119:{tasks:'Tasks',profile:'Profile',remote_type:'Remote',remote_evidence:'We are fully remote in Germany'}}};
 assert.equal(parsePersonio(xml,src)[0].remote_type,'Remote');
 assert.equal(parsePersonio(xml.replace('fully','formerly'),src)[0].remote_type,null);
 assert.equal(parsePersonio(xml.replace('Germany','Spain'),src)[0].remote_type,null);
});

test('marketing scope requires specific duties for ambiguous roles',()=>{
 for(const [title,task] of [['Werkstudent operatives Marketing','Gestaltung von Flyern und Anzeigen, Werbemittel'],['Senior Social Strategist','Own Facebook brand voice'],['Product Marketing Manager','Own user acquisition'],['Content Creator Video','Du bist das Gesicht unserer Marke']]){
   assert.equal(classify(title,'Your tasks: '+task).decision,'publish',title);
   assert.notEqual(classify(title,'Your tasks: Production. Benefits: '+task).decision,'publish',title);
 }
});
