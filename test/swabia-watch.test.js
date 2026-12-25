import test from 'node:test';
import assert from 'node:assert/strict';
import {swabiaList} from '../src/ingest/adapters/swabia-watch.js';
import {fetchIller} from '../src/ingest/adapters/iller-careers.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify,roleTasks} from '../src/lib/taxonomy.js';
import {localBitePage} from '../src/ingest/adapters/donau-bite.js';
import {parsePersonioBoard} from '../src/ingest/adapters/personio-html.js';

test('e.wa riss requires its own live empty message, full template and both official links',()=>{
 const s={company_id:'ewa-riss',board_url:'https://e-wa-riss-gmbhundcokg.jobs.personio.com/'};
 const h='<html><title>Jobs bei e.wa riss GmbH &amp; Co. KG</title><p class="no-jobs-title">Derzeit keine offenen Positionen</p><a href="https://www.ewa-riss.de/jobs">Jobs</a><a href="https://www.ewa-riss.de/impressum">Impressum</a></html>';
 assert.deepEqual(parsePersonioBoard(h,s),[]);
 for(const token of ['Derzeit','</html>','/jobs"','/impressum"','e.wa riss'])
   assert.throws(()=>parsePersonioBoard(h.replace(token,''),s));
 assert.throws(()=>parsePersonioBoard(h.replace('</html>','<a class="job-box">X</a></html>'),s));
});

const title='Performance Marketing Manager (m/w/d)';
const make=(company_id,url)=>({id:company_id+'-direct',company_id,ats:'native-approved',detail_template:'swabia-watch',discovery_only:true,board_url:url,endpoint:url});
const cases=[
 ['neugebauer-kabel','https://www.neugebauer-kabel.com/jobs','Neugebauer Kabel - Karriere',
  '<button aria-controls="collapseStelleVier">ROLE</button>'],
 ['knupfer-metallbau','https://www.knupfer-metallbau.de/karriere','Karriere bei Knupfer Metallbau',
  '<a href="/karriere/beispiel" class="blog-card-title-wrapper w-inline-block"><h2 class="heading-style-h3 blog-card-title">ROLE</h2></a>'],
 ['tkv-ulm','https://www.thermoking-sued.de/jobs.html','Jobs - tkv* Transport-Kälte-Vertrieb GmbH',
  '<a href="beispiel.html" target="_blank" rel="noopener"><strong>ROLE</strong></a>'],
 ['day4solutions','https://day4solutions.de/jobs','Jobs - Day4Solutions','<h3>ROLE</h3>'],
 ['aurivus','https://aurivus.com/careers/','Careers – aurivus',
  '<div data-per_page="10"><li class="post-12 job_listing type-job_listing status-publish"><a href="https://aurivus.com/job/beispiel/"><div class="position"><h3>ROLE</h3></div></a></li></div>'],
 ['aristaflow','https://www.aristaflow.com/karriere.html','Jobs Softwareentwicklung in Ulm und Berlin',
  '<h3 class=""><a href="/karriere/beispiel.html">ROLE</a></h3>'],
 ['blautalbau','https://blautalbau.de/jobs','Jobs - Blautal Bauunternehmen GmbH',
  '<h4><a href="https://blautalbau.de/job/beispiel">ROLE</a></h4>'],
 ['uldo','https://uldo.de/karriere/','KARRIERE – Uldo Backmittel GmbH','<h5 style="color: #000;">ROLE</h5>'],
 ['hirsch-finningen','https://www.hirsch-nu.de/jobs/index.php','Jobs / Stellenangebote - Ulm / Neu-Ulm - Hotel-Restaurant Hirsch',
  '<h4 class="job-title mb-2 text-left">ROLE</h4>'],
 ['molino','https://www.molino.de/karriere/','Karriere bei Molino | Offene Stellen | Molino GmbH',
  '<a class="job-link rv d1" href="/karriere/beispiel/"><h2>ROLE</h2></a>'],
 ['buehler-ulm','https://buehlerulm.de/karriere/','Bühler in Ulm',
  '<h5 class="text-heading-default font-weight-bold h5 animate-in heading-text el-title_custom_color mb-12">ROLE</h5><a href="/beispiel/">Mehr</a>'],
 ['julius-gaiser','https://www.gaiser-online.de/karriere','Gaiser: Karriere',
  '<td class="uk-width-2-5@m ga-stelle-titel"><a href="/karriere/job-m/w/d#c123" class="ga-stelle-detail">ROLE</a></td>'],
 ['ranft-neu-ulm','https://www.ranft-neu-ulm.de/karriere/','Ranft Neu-Ulm','<h2>ROLE</h2>'],
 ['goetz-metalle','https://www.goetz-neu-ulm.de/karriere/','Karriere bei Götz',
  '<h3 class="kt-adv-heading5709_test">ROLE</h3><a href="/beispiel/"><span class="kt-btn-inner-text">Zum Job</span></a>'],
 ['peg-ulm','https://www.peg-ulm.de/peg-ulm/karriere/','Karriere PEG Ulm','<h3>Karriere bei der PEG</h3><h3>ROLE</h3>'],
 ['kupil','https://www.kupil.de/karriere/','Kupil Fenster',
  '<h4 class="elementor-heading-title elementor-size-default"><a href="/karriere/beispiel/">ROLE</a></h4>'],
 ['mantz','https://www.mantz-stadthygiene.de/karriere/','Karriere bei Mantz',
  '<h3 class="elementor-heading-title elementor-size-default">ROLE</h3><a href="/jobs/beispiel/">Mehr</a><h3 class="elementor-heading-title elementor-size-default">Kontaktdaten</h3><h3 class="elementor-heading-title elementor-size-default">Wichtige Links</h3>'],
 ['ulrich-medical','https://www.ulrichmedical.com/de/karriere/stellenangebote','Stellenangebote – ulrich medical',
  '<div class="c-event-card-title"><h3>ROLE</h3></div><a href="/de/jobs/requisition/ccddbbef-2234-4898-9d65-a851b51e8bef">Mehr</a>'],
 ['jaus-bakery','https://www.jaus-bakery.de/karriere/','Stellenausschreibungen - jaus Bakery',
  '<h3 class="cd-job-name">ROLE</h3><p href="/karriere/beispiel/">Infos</p>'],
 ['oetinger-aluminium','https://www.oetinger.net/karriere/','Karriere - Oetinger Aluminium',
  '<p class="section-process__excerpt">ROLE</p><a href="/job/beispiel/" class="button">Zum Stellenangebot</a>'],
 ['adlatus-robotics','https://www.adlatus.eu/karriere/','Adlatus Robotics',
  '<div class="fusion-blog-rollover" data-pages="1"><a class="fusion-rollover-link" href="/beispiel/">ROLE</a></div>'],
 ['mayer-laichingen','https://www.mayer-laichingen.de/karriere','Mayer Group',
  '<a href="https://www.mayer-laichingen.de/karriere/beispiel"><h6>ROLE</h6></a>'],
 ['wetzel-oblaten','https://www.wetzel-oblaten.de/karriere','Karriere bei Wetzel',
  '<h3 class="w-heading w-heading--card"><a href="/karriere/beispiel">ROLE</a></h3>'],
 ['rimmele-formentechnik','https://formentechnik.com/karriere/','RIMMELE Formentechnik',
  '<div class="job-content"><h5><a href="/job/beispiel/"><span>ROLE</span></a></h5></div>'],
 ['hermann-medizintechnik','https://hermann-medizintechnik.de/karriere','HERMANN Medizintechnik',
  '<a data-framer-name="Stellenkarte" href="./karriere/stellen/beispiel"><h3>ROLE</h3></a>'],
 ['cellofoam','https://www.cellofoam.de/unternehmen/jobs/offene-stellen/','Offene Stellen',
  '<div class="card-title mt-3"><a href="/unternehmen/jobs/job-details/?tx_jobapplications_detailview%5Baction%5D=show&amp;tx_jobapplications_detailview%5Bcontroller%5D=Posting&amp;tx_jobapplications_detailview%5Bposting%5D=17&amp;cHash='+'b'.repeat(64)+'">ROLE</a></div><ul class="pagination"><li>1</li></ul>'],
 ['eberhardt-modulbau','https://eberhardt.eu/unternehmen/karriere/','EBERHARDT Modulbau',
  '<hr class="hrstyle2" /><h1>Karriere bei EBERHARDT</h1><hr class="hrstyle2" /><h1>ROLE</h1>']
];
for(const [id,url,page,sample] of cases)test(id+' monitors only matching positions pending evidence',async()=>{
 const source=make(id,url),html='<html><title>'+page+'</title>'+sample.replace('ROLE',title)+'</html>';
 const listed=await fetchIller(source,{}, {body:html});
 assert.equal(listed.jobs.length,1);
 const [row]=listed.jobs;
 assert.equal(row.title,title);
 assert.equal(row.needs_detail_review,true);
 assert.deepEqual(row.locations,[]);
 assert.notEqual(normalizeJob(row,source).classification.decision,'publish');
 assert.equal((await fetchIller(source,{}, {body:html.replace(title,'Techniker (m/w/d)')})).jobs.length,0);
 assert.throws(()=>swabiaList(html,{...source,discovery_only:false}));
 assert.throws(()=>swabiaList(html.replace('</html>',''),source));
 assert.throws(()=>swabiaList(html.replace(title,''),source));
 assert.throws(()=>swabiaList(html.replace('</html>','<a rel="next">weiter</a></html>'),source));
 if(sample.includes('href='))assert.throws(()=>swabiaList(html.replace(/href="[^"]+"/,'href="https://example.com/job/1"'),source));
});
test('HaWe Laupheim ignores the archived PDF inside a hidden paragraph',()=>{
 const s=make('hawe-laupheim','https://hawe-werkzeuge.de/karriere/');
 const link=t=>'<a class="icon arrow" title="Link" href="#job">'+t+'</a>';
 const html='<title>Karriere - HaWe</title>'+link('Ausbildung')+'<p hidden>'+link(title)+'</p></html>';
 assert.deepEqual(swabiaList(html,s).map(j=>j.title),['Ausbildung']);
 const [,row]=swabiaList(html.replace(' hidden',''),s);
 assert.equal(row.title,title);
 assert.equal(row.needs_detail_review,true);
});
test('Reisacher keeps incomplete country evidence out of automated publication',()=>{
 const s={company_id:'autohaus-reisacher',endpoint:'https://cs-assets.b-ite.com/autohaus-reisacher/jobs-api/fach-fuehrugnskraefte-listing.min.js'};
 const id='b'.repeat(40),row={id,rootHash:id,title,employer:{name:'Autohaus Reisacher GmbH'},address:{city:'Memmingen'},
 url:'https://karriere.reisacher.de/jobposting/'+id+'0',applyUrl:'https://karriere.reisacher.de/de/jobposting/'+id+'0/apply'};
 const list=x=>localBitePage({jobPostings:[x],page:{total:1,offset:0}},0,s);
 assert.deepEqual(list(row)[0].locations,[]);
 assert.equal(list({...row,address:{city:'Memmingen',country:'de'}})[0].locations[0].city,'Memmingen');
 assert.throws(()=>list({...row,employer:{name:'Andere Firma'}}));
});
test('Key Responsibilities identifies tasks without treating the qualifications as tasks',()=>{
 const tasks='Key Responsibilities:\nManage DACH SEO campaigns.\nQualifications:\nExperience with Meta Ads.';
 assert.equal(classify('Digital Marketing Specialist',tasks).decision,'publish');
 assert.doesNotMatch(roleTasks(tasks),/Meta Ads/);
 assert.equal(classify('Digital Marketing Specialist',tasks.replace('Manage DACH SEO campaigns.','Meet other teams.')).decision,'review');
});
