import test from 'node:test';
import assert from 'node:assert/strict';
import {eyesCards,eyesDetail} from '../src/ingest/adapters/eyes-more.js';

const endpoint='https://career.eyesandmore.de/jobs/',s={endpoint,board_url:endpoint,company_id:'eyes-and-more'};
const title='CRM Specialist (m/w/d)',id='123',slug=id+'-crm-specialist/',url=endpoint+slug;
const card={id,title,url};
test('eyes + more reconciles the complete job count and every link ID',()=>{
 const html='<link rel="canonical" href="'+endpoint+'"><span id="count-jobs">1</span>'+
   '<div class="single-job bg-peach" id="pid-42"><a href="'+url+'" title="'+title+' &#8211; Hamburg &#8211; ID: 123 &#8211;">Job</a></div></html>';
 assert.deepEqual(eyesCards(html,s),[card]);
 for(const part of ['ID: 123','>1<','</html>'])assert.throws(()=>eyesCards(html.replace(part,'x'),s));
});
test('CRM: require real application, ignore sliding expiry, keep fixed deadline and remove benefits',()=>{
 const schema={'@type':'JobPosting',title,url,identifier:{value:id},hiringOrganization:{name:'eyes and more GmbH'},
   jobLocation:{address:{addressLocality:'Hamburg',addressCountry:'DE'}},datePosted:'2025-01-02',validThrough:'2025-06-30'};
 const html='<link rel="canonical" href="'+url+'"><script type="application/ld+json">'+JSON.stringify(schema)+'</script>'+
   '<h1>'+title+'</h1>Auf einen Blick Hamburg Marketing Deine Aufgaben: Newsletter erstellen Dein Profil: Salesforce '+
   'Wir freuen uns über deine Online-Bewerbung SQL <iframe src="https://eyesandmoregmbh-1681220218.teamtailor.com/jobs/'+slug+'applications/new?iframe=true"></iframe></html>';
 const row=eyesDetail(html,card);
 assert.equal(row.valid_through,'2025-06-30');
 assert.doesNotMatch(row.description,/SQL/);
 assert.equal(eyesDetail(html.replace('2025-06-30',new Date(Date.now()+360*86400000).toISOString()),card).valid_through,null);
 assert.throws(()=>eyesDetail(html.replace('Hamburg','München'),card));
 assert.throws(()=>eyesDetail(html.replace('applications/new','closed'),card));
});
