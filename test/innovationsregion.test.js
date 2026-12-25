import test from 'node:test';
import assert from 'node:assert/strict';
import {innovationPage,innovationJob,fetchInnovationsregion} from '../src/ingest/adapters/innovationsregion.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';
import {matches} from '../src/lib/search.js';

const base='https://karriere-innovationsregion.de/',root=base+'job-postings',slug='volk-firmengruppe';
const s={ats:'native-approved',id:'voelk-ulm-direct',company_id:'voelk-ulm',board_identifier:slug,detail_template:'innovationsregion',
 board_url:base+'employers/'+slug,endpoint:root+'?filter-employer='+slug,partner_label:'Innovationsregion Ulm',partner_home:base};
const title='Marketing Manager (m/w/d)',id='e'.repeat(40);
function list(n=1,total=1,start=0){
 let html='<h1 class="result-count bpi-result-list__count ng-star-inserted"> '+total+' Stellenangebote </h1>';
 for(let i=0;i<n;i++)html+='<a class="bpi-job-posting-list-item__link" href="'+root+'/'+slug+'-role-'+(i+start)+'?filter-employer='+slug+(start?'&amp;from='+(start+1):'')+'">'+
  '<h2 class="bpi-job-posting-list-item__title primary-content">'+title+'</h2><span id="jobposting-employer-name" class="name">VÖLK Firmengruppe</span></a>';
 return html+(start+n<total?'<a class="bpi-pagination-controls__buttons__next-page" href="'+s.endpoint+'&amp;from='+(start+n+1)+'">weiter</a>':'')+'</html>';
}
const job={'@type':'JobPosting',title,identifier:{name:'Bite JobPosting',value:id},datePosted:'2026-10-10',validThrough:'2026-11-30T22:00:00Z',
 hiringOrganization:{name:'VÖLK Firmengruppe',identifier:{value:'dc4cabab-46c6-4d32-a3a1-10ac6d18a043'}},
 jobLocation:{address:{addressLocality:'Ulm',postalCode:'89077'}},employmentType:['FULL_TIME','PART_TIME'],
 description:'Ihr Aufgabengebiet: Entwicklung von Kampagnen und Planung der Newsletter. Ihr Profil: Du bist sicher in der Arbeit mit Adobe CC, InDesign, Photoshop, Illustrator. Wir bieten: SQL'};
const detail='<link rel="canonical" href="'+root+'/'+slug+'-role-0"><h1>'+title+'</h1><a href="'+s.board_url+'">Profil</a>'+
 '<script type="application/ld+json">'+JSON.stringify(job)+'</script>'+
 '<a href="https://jobs.b-ite.com/de/jobposting/'+id+'0/apply?ref=innovationsregion-ulm-karriereportal">Jetzt bewerben </a></html>';
test('Ulm regional listings enforce exact filters, full counts and continuous pages',()=>{
 const first=innovationPage(list(20,21),s);
 assert.equal(first.next,s.endpoint+'&from=21');
 assert.equal(innovationPage(list(1,21,20),s,20).cards.length,1);
 for(const bad of [list(19,21),list(20,21).replace('from=21','from=41'),list().replace('VÖLK','Other'),list().replace('filter-employer','other'),list().replace('</html>','')])
   assert.throws(()=>innovationPage(bad,s));
});
test('Regional role links use the real publisher and evidence, not the list cursor or private application form',async()=>{
 const response=await fetchInnovationsregion(s,{get:async()=>({body:detail})},{body:list()},async()=>{});
 const row=normalizeJob(response.jobs[0],s,'2026-10-11T00:00:00Z');
 assert.equal(row.source_type,'partner-feed');
 assert.equal(row.source_label,s.partner_label);
 assert.equal(row.apply_url,root+'/'+slug+'-role-0');
 assert.equal(row.valid_through,'2026-11-30T22:00:00.000Z');
 assert.equal(row.employment_type,'Voll- oder Teilzeit');
 for(const tag of ['Newsletter','Photoshop','InDesign','Illustrator','Adobe Creative Cloud'])assert.ok(row.tags.includes(tag));
 assert.ok(!row.tags.includes('SQL'));
 assert.ok(matches(row,new URLSearchParams({city:'Ulm',skill:'InDesign'})));
 const [card]=innovationPage(list(),s).cards;
 for(const part of ['89077','dc4cabab','validThrough','jobposting/','aufgabengebiet:','role-0','/apply?ref='])
   assert.throws(()=>innovationJob(detail.replace(part==='aufgabengebiet:'?'Aufgabengebiet:':part,'changed'),card,s));
});
test('Regional internships need demonstrable marketing work, not a commerce or graphics title alone',()=>{
 for(const t of ['Semesterpraktikum Marketing / Grafikdesign','Praxissemester im Bereich E-Commerce'])
   assert.notEqual(classify(t,'Deine Aufgaben: Produkte verschicken').decision,'publish');
 assert.equal(classify('Praxissemester im Bereich E-Commerce','Deine Aufgaben: SEO und Content-Marketing-Kampagnen für Social Media').decision,'publish');
 assert.equal(classify('Semesterpraktikum Marketing / Grafikdesign','Deine Aufgaben: Social-Media-Aktivitäten, zielgruppenorientierte Akquise, Newsletter und Onlinekampagnen.').decision,'publish');
});
