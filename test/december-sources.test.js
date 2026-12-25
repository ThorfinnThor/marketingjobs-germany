import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parsePersonioDetail} from '../src/ingest/adapters/personio-html.js';
import {parseSouthernList,reviewedVfbPosting} from '../src/ingest/adapters/southern-careers.js';
import {swabiaList} from '../src/ingest/adapters/swabia-watch.js';
test('Hermaringen review listing only keeps the stable Rexx link',()=>{
 const endpoint='https://www.hauff-technik.de/karriere',s={endpoint,board_url:endpoint,company_id:'hauff-technik',discovery_only:true};
 const url=endpoint+'/Marketing-de-j222.html',sid='?sid='+'b'.repeat(32);
 const page='<title>Hauff-Technik GmbH & Co. KG</title><table id="joboffers" class="real_table">'+
    '<tr><td class="real_table_col1"><a target="_self" href="'+url+sid+'">Marketing</a><div id="job_teaser"></div></td></tr></table></html>';
 const [row]=swabiaList(page,s);
 assert.equal(row.url,url);
 assert.equal(row.needs_detail_review,true);
 assert.throws(()=>swabiaList(page.replace(sid,'?invalid=1'),s));
 assert.throws(()=>swabiaList(page.replace('job_teaser','more'),s));
 assert.throws(()=>swabiaList(page.replace('</table>','</table><a href="loadMoreVacancy()">'),s));
});
import {langenauJobs,alpJobs} from '../src/ingest/adapters/south-agencies.js';
test('ALPSTÜRMER requires job-specific remote eligibility, matching public anchor and application',()=>{
 const url='https://alpstuermer.de/jobs/',s={company_id:'alpstuermer',board_url:url,endpoint:url,allow_source_sections:true};
 const title='Performance Marketing Manager',id='performance-marketing-manager';
 const ld={'@graph':[{'@type':'JobPosting','@id':url+'#'+id,title,datePosted:'2026-10-06',validThrough:'2027-04-06',
   jobLocationType:'TELECOMMUTE',applicantLocationRequirements:{'@type':'Country',name:'DE'},
   hiringOrganization:{name:'ALPSTÜRMER',sameAs:'https://alpstuermer.de/'},
   description:'Deine Aufgaben Google Ads betreuen Das solltest du mitbringen Erfahrung mit Kampagnen Was wir bieten SQL'}]};
 const page='<link rel="canonical" href="'+url+'"><script type="application/ld+json">'+JSON.stringify(ld)+'</script>'+
   '<details class="stelle" id="'+id+'"><span class="stelle__name">'+title+'</span><span class="stelle__ort">Remote</span>'+
   '<a href="mailto:test@example.org">Auf diese Stelle bewerben</a></details>'+
   '<form class="test" action="/formular.php"><option value="'+title+'"></option></form></html>';
 const [job]=alpJobs(page,s);
 assert.deepEqual(job.locations,[{country:'DE'}]);
 assert.equal(job.valid_through,'2027-04-06');
 assert.doesNotMatch(job.description,/SQL/);
 for(const part of ['"DE"','mailto:','value=','#'+id,'Remote','validThrough'])assert.throws(()=>alpJobs(page.replace(part,'changed'),s));
});
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';

test('Langenau checks the live section, exact application option and social production duties',()=>{
 const endpoint='https://lea-napierala.de/jobs',s={id:'a',company_id:'lea-napierala',ats:'native-approved',board_url:endpoint,endpoint,allow_source_sections:true};
 const title='content creator:in social media';
 const body='Reels und Stories konzipieren, drehen und schneiden, Inhalte je Kanal anpassen.';
 const card='<li id="job-content" class="numbered-row"><h3>'+title+'</h3><p class="kicker">wmd // vollzeit oder teilzeit // langenau + remote-anteil</p><p>'+body+'</p><a href="#blitz">bewerben</a></li>';
 const page='<link rel="canonical" href="'+endpoint+'"><h2>offene stellen</h2><ul class="numbered-list">'+card+'</ul><h2>gerade besetzt</h2>'+card+'<div id="blitz"><form method="post" action="/jobs"><select id="blitzbewerbung-stelle" name="stelle"><option value="'+title+'">content</option></select></form></div></html>';
 const list=langenauJobs(page,s);
 assert.equal(list.length,1);
 const j=normalizeJob(list[0],s);
 assert.equal(j.source_section,'job-content');
 assert.equal(j.classification.decision,'publish');
 assert.equal(j.locations[0].city,'Langenau');
 assert.notEqual(classify(title,'Deine Aufgaben:\nBackoffice.\nDein Profil:\n'+body).decision,'publish');
 assert.throws(()=>langenauJobs(page.replace('value=','disabled='),s));
 assert.throws(()=>langenauJobs(page.replace('langenau +','Berlin +'),s));
});

test('Personio without schema requires include-listed education portal, heading, application, duties and explicit workplace',()=>{
 for(const [board_identifier,place,type,title,tasks] of [
  ['iun','Ismaning, Mobile Arbeit','Vollzeit Befristet','Paid Social Manager','Diese spannenden Aufgaben erwarten dich: Kampagnen für unterschiedliche Zielgruppen entwickeln und auswerten. Das zeichnet dich aus: Du bist sehr erfahren in Social Media Werbung. Wir bieten dir: Bonus.'],
  ['ai-academy','Köln','Vollzeit Praktikum/Werkstudium','Online Marketing Praktikum','Das machst du bei uns Kampagnen für unterschiedliche Zielgruppen entwickeln und auswerten. Das bringst du mit Du bist sehr erfahren in Social Media Werbung. Das bekommst du von uns Bonus.']
 ]){
  const source={board_identifier,detail_template:'academy-native-personio'};
  const raw={id:'123',title,url:'https://'+board_identifier+'.jobs.personio.com/job/123'};
  const html='<link rel="canonical" href="'+raw.url+'"><h1 class="job-position-title">'+title+'</h1><div class="JobAttributes_jobMetaItemLocation__x">'+place+'</div> '+type+' <a href="/job/123/apply">Auf diese Stelle bewerben</a><div class="page_jobDescription__x">'+tasks+'</div></html>';
  const job=parsePersonioDetail(html,raw,source);
  assert.equal(job.locations[0].city,place.split(',')[0]);
  assert.equal(job.date_posted,null);
  assert.doesNotMatch(job.description,/Bonus/);
  assert.throws(()=>parsePersonioDetail(html.replace(place,'Berlin'),raw,source));
  assert.throws(()=>parsePersonioDetail(html.replace('/apply','/closed'),raw,source));
  assert.throws(()=>parsePersonioDetail(html,raw,{...source,board_identifier:'foreign'}));
 }
});
test('Solidus collapses identical links and drops approval if PDF bytes change',()=>{
 const url='https://www.solidus.info/wp-content/uploads/2026/06/Stellenanzeige_Marketing.pdf';
 const card='<a href="'+url+'"><span>Stellenbeschreibung Marketing Manager:in</span></a>';
 const list='<title>Arbeiten bei Solidus</title><h2>OFFENE STELLEN</h2>'+card+card+'</html>';
 const bytes=Buffer.from('%PDF-example');
 const s={company_id:'solidus',detail_template:'solidus-pdf',endpoint:'https://www.solidus.info/karriere/',reviewed_pdfs:[
   {url,list_title:'Marketing Manager:in',title:'Marketing Manager:in Digital',tasks:'Newsletter planen.',employment_type:'Vollzeit',sha256:createHash('sha256').update(bytes).digest('hex')}]};
 const rows=parseSouthernList(list,s);
 assert.equal(rows.length,1);
 assert.equal(reviewedVfbPosting(bytes,rows[0],s).locations[0].city,'Tuttlingen');
 assert.equal(reviewedVfbPosting(Buffer.from('%PDF-changed'),rows[0],s).needs_detail_review,true);
 assert.throws(()=>parseSouthernList(list.replace('Marketing Manager:in','Anderer Titel'),s));
 assert.throws(()=>parseSouthernList(list.replace('www.solidus.info','example.org'),s));
});
test('braun-steine only flags roles for review without inferring an office',()=>{
 const endpoint='https://karriere.braun-steine.de/jobs/';
 const s={endpoint,board_url:endpoint,company_id:'braun-steine',discovery_only:true};
 const h='<title>Jobs | Karriere | braun-steine</title><a href="/Stellenausschreibungen/brand.php"><div class="block__body__title h2">Brand Marketing</div></a></html>';
 const [j]=swabiaList(h,s);
 assert.ok(j.needs_detail_review);
 assert.deepEqual(j.locations,[]);
 assert.throws(()=>swabiaList(h,{...s,discovery_only:false}));
});
