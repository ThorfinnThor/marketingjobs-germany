import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRapunzelFeed,parseGrumaFeed} from '../src/ingest/adapters/southern-expansion.js';
import {parsePersonioBoard} from '../src/ingest/adapters/personio-html.js';
import {locations} from '../src/lib/geo.js';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
import {parseGreenhouse} from '../src/ingest/adapters/greenhouse.js';
import {parseAshby} from '../src/ingest/adapters/ashby.js';
import {feedCompany} from '../src/lib/feed-companies.js';
import {dedupeJobs,normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';
import {inLocalRegion,inMunichRegion} from '../src/lib/search.js';

const board='https://jobs.rapunzel.de/';
const source={id:'rapunzel-test',company_id:'rapunzel-naturkost-gmbh-co-kg',
  ats:'native-approved',detail_template:'rapunzel-feed',board_url:board,
  endpoint:board+'jobs.feed.json',allowed_hosts:['jobs.rapunzel.de']};
const fixture=()=>({
  '@type':'DataFeed',meta:{source:board,schema:'https://schema.org/JobPosting'},
  numberOfItems:1,dataFeedElement:[{'@type':'DataFeedItem',item:{
    '@type':'JobPosting',hiringOrganization:{name:'Rapunzel Naturkost GmbH & Co. KG'},
    identifier:{value:123},title:'Performance Marketing',directApply:true,
    url:board+'jobs/123/Test/','@id':board+'jobs/123/Test/#jobposting',
    jobLocation:{address:{addressLocality:'Legau',addressCountry:'DE',addressRegion:'Bayern'}},
    validThrough:'2027-01-01T10:00:00+01:00',
    description:'Was Dich erwartet: Budgets für Google Ads verwalten. Was du mitbringen solltest: Sicherer Umgang mit Meta Ads. Das bietet Rapunzel: HubSpot',
    employmentType:['OTHER']
  }}]
});

test('Gruma accepts the complete first-party feed and separates job requirements from benefits',()=>{
 const origin='https://karriere.gruma.de/',s={board_url:origin,allowed_hosts:['karriere.gruma.de']};
 const data=fixture(),j=data.dataFeedElement[0].item;
 data.meta.source=origin;
 j.hiringOrganization.name='GRUMA Nutzfahrzeuge GmbH';
 j.url=origin+'jobs/123/Test/';
 j['@id']=j.url+'#jobposting';
 j.jobLocation.address.addressLocality='Affing';
 j.description='Was Du bei uns bewegst Planung von Kampagnen mit Google Ads. Dein Profil Erfahrung mit Meta Ads und Tracking. Was dich bei uns erwartet HubSpot';
 const [row]=parseGrumaFeed(data,s);
 assert.match(row.description,/Google Ads/);
 assert.doesNotMatch(row.description,/HubSpot/);
 assert.equal(row.locations[0].city,'Affing');
 assert.equal(row.valid_through,j.validThrough);
 assert.throws(()=>parseGrumaFeed({...data,nextPage:2},s));
 j.hiringOrganization.name='Unverified';
 assert.throws(()=>parseGrumaFeed(data,s));
});

test('Carl Götz requires the verified empty page, not missing markup or a conflicting card',()=>{
 const s={company_id:'carl-goetz-gmbh',board_url:'https://carl-goetz-gmbh.jobs.personio.de/'};
 const page='<title>Jobs bei Carl Götz Unternehmensgruppe</title><p class="no-jobs-title">Derzeit keine offenen Positionen</p><a href="https://www.carlgoetz.de/impressum">Impressum</a>';
 assert.deepEqual(parsePersonioBoard(page,s),[]);
 assert.throws(()=>parsePersonioBoard(page.replace('keine offenen','einige offene'),s));
 assert.throws(()=>parsePersonioBoard(page+'<a href="/job/123">Job</a>',s));
 assert.throws(()=>parsePersonioBoard(page,{...s,company_id:'other'}));
});

test('English state names in a German ATS must still match the Munich region',()=>{
 const places=locations([{city:'Gräfelfing',country:'DE',region:'Bavaria'}]);
 assert.equal(places[0].region,'Bayern');
 assert.ok(inMunichRegion({locations:places}));
});

test('Rapunzel keeps the actual location, deadline and only role evidence',()=>{
  const [raw]=parseRapunzelFeed(fixture(),source);
  const job=normalizeJob(raw,source,'2027-01-01T09:00:01.000Z');
  assert.equal(job.locations[0].city,'Legau');
  assert.equal(job.locations[0].region,'Bayern');
  assert.equal(job.status,'closed');
  assert.equal(job.employment_type,null);
  assert.ok(job.tags.includes('Google Ads')&&job.tags.includes('Meta Ads'));
  assert.ok(!job.tags.includes('HubSpot'));
});

test('Rapunzel rejects incomplete feeds, changed IDs, organizations, dates and job sections',()=>{
  for(const change of [
    f=>f.numberOfItems++, f=>f.nextPage='next', f=>f.meta.source='https://example.org/',
    f=>{f.numberOfItems++;f.dataFeedElement.push(f.dataFeedElement[0]);},
    (_,j)=>j.hiringOrganization.name='Test', (_,j)=>j.identifier.value=42, (_,j)=>j.directApply=false,
    (_,j)=>j.jobLocation=[], (_,j)=>j.validThrough='unknown', (_,j)=>j.description='new template',
    (_,j)=>{j.url='https://example.org/jobs/123/test/';j['@id']=j.url+'#jobposting';}
  ]){
    const f=fixture();change(f,f.dataFeedElement[0].item);
    assert.throws(()=>parseRapunzelFeed(f,source));
  }
});

test('full DataFeed revalidates with an ETag only after a complete import',async()=>{
  const client={get:async(url,{headers})=>{
    assert.equal(url,source.endpoint);assert.equal(headers['if-none-match'],'abc');return {status:304};
  }};
  const prior={complete_snapshot:true,etag:'abc'};
  assert.equal((await fetchBoard(source,client,prior)).status,'not_modified');
  await assert.rejects(fetchBoard({...source,company_id:'other'},client,prior));
});

test('English and German gender variants ending in x count once at the same employer and office',()=>{
  const first={id:'a',company_id:'same',source_type:'partner-feed',source_url:'https://example.org/a',title:'B2B Marketing Manager (m/f/x) 80-100%',locations:[{city:'Berlin',country:'DE'}]};
  const second={...first,id:'b',source_url:'https://example.org/b',title:'B2B Marketing Manager (m/w/x) 80-100%'};
  assert.equal(dedupeJobs([first,second]).length,1);
  assert.equal(dedupeJobs([first,{...second,title:'B2B Marketing Manager (m/w/x) 50%'}]).length,2);
  assert.equal(dedupeJobs([first,{...second,locations:[{city:'Hamburg',country:'DE'}]}]).length,2);
});

test('single-city partner copy yields to a direct opening with verified additional offices',()=>{
  const berlin={city:'Berlin',country:'DE',region:'Berlin'},munich={city:'München',country:'DE',region:'Bayern'};
  const direct={id:'d',company_id:'one',source_url:'https://example.org/d',title:'SEA Manager',locations:[berlin,munich]};
  const partner={...direct,id:'p',source_url:'https://example.org/p',source_type:'partner-feed',locations:[berlin]};
  assert.deepEqual(dedupeJobs([partner,direct]).map(x=>x.id),['d']);
  for(const change of [{company_id:'two'},{locations:[{country:'DE'}]},{locations:[{...berlin,city:'Potsdam'}]},{source_type:undefined}])
    assert.equal(dedupeJobs([direct,{...partner,...change}]).length,2);
  assert.equal(feedCompany('Old name',[{name:'New name',id:'one',feed_aliases:['Old name']}],{id:'p'}).id,'one');
});

test('student titles and contradictory work schedules do not create false job types',()=>{
  const personio='<workzag-jobs><position><id>1</id><name>Marketing in Vollzeit</name><schedule>part-time</schedule></position></workzag-jobs>';
  assert.equal(parsePersonio(personio,source)[0].employment_type,null);
  const row={title:'Working Student Marketing',id:'2',employmentType:'Intern',jobUrl:board,absolute_url:board};
  assert.equal(parseAshby({jobs:[row]})[0].employment_type,'Werkstudent');
  assert.equal(parseGreenhouse({meta:{total:1},jobs:[row]})[0].employment_type,'Werkstudent');
  assert.equal(parseAshby({jobs:[{...row,title:'Intern / Working Student'}]})[0].employment_type,null);
});

test('Growth Strategist needs evidence of acquisition channel ownership',()=>{
  assert.equal(classify('Growth Strategist','Your tasks: Build acquisition channels, manage budgets and monitor ROAS').category,'user-acquisition');
  assert.notEqual(classify('Growth Strategist','Your tasks: Review business budgets.').decision,'publish');
});

test('Schorndorf near Stuttgart requires a state, Sauerlach is in the Munich preset',()=>{
  const job=(city,region)=>({locations:[{city,country:'DE',region}]});
  assert.ok(inLocalRegion(job('Schorndorf','Baden-Württemberg')));
  assert.ok(!inLocalRegion(job('Schorndorf','Bayern')));
  assert.ok(!inLocalRegion(job('Schorndorf',null)));
  assert.ok(inMunichRegion(job('Sauerlach','Bayern')));
});
