import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify,extractSkills} from '../src/lib/taxonomy.js';

const source={id:'local-test',company_id:'local',board_url:'https://example.jobs.personio.de/',role_sections:{'41':{tasks:'Dein zukünftiges Aufgabengebiet',profile:'Dein Profil',remote_type:'Hybrid',hybrid_evidence:'Bis zu 50 % mobil arbeiten.'}}};
const xml=(title='Redakteur / Content Manager Produktkommunikation (m/w/d)',office='Ulm',tasks='Eigene Marketingtexte und Kampagnen für Produktlaunches erstellen.',profile='Kenntnisse in SEO und Projektmanagement.')=>`<workzag-jobs><position><id>41</id><name>${title}</name><office>${office}</office><additionalOffices><office>Remote</office></additionalOffices><employmentType>permanent</employmentType><schedule>full-time</schedule><createdAt>2026-07-27</createdAt><jobDescriptions><jobDescription><name>Vorteile</name><value>Bis zu 50 % mobil arbeiten. Fortbildung in GA4 und Salesforce.</value></jobDescription><jobDescription><name>Dein zukünftiges Aufgabengebiet</name><value>${tasks}</value></jobDescription><jobDescription><name>Dein Profil</name><value>${profile}</value></jobDescription><jobDescription><name>Über uns</name><value>Wir sind Spezialisten für CRM und Google Ads.</value></jobDescription></jobDescriptions></position></workzag-jobs>`;

test('reviewed Personio sections isolate actual role evidence and retain the physical Hybrid workplace',()=>{
 const raw=parsePersonio(xml(),source)[0],job=normalizeJob(raw,source,'2026-10-28T12:00:00Z');
 assert.equal(job.classification.decision,'publish');assert.equal(job.focus,'broader');
 assert.deepEqual(job.tags,['Projektmanagement','SEO']);assert.equal(job.remote_type,'Hybrid');
 assert.equal(job.locations.length,1);assert.equal(job.locations[0].city,'Ulm');
 assert.equal(job.date_posted,null);assert.equal(job.valid_through,null);assert.equal(job.employment_type,'Vollzeit');
 assert.ok(!raw.description.includes('Salesforce'));assert.ok(!raw.description.includes('Google Ads'));
 assert.equal(parsePersonio(xml().replace('Bis zu 50 % mobil arbeiten.','Veränderte Benefits.'),source)[0].remote_type,null);
});
test('reviewed Personio sections fail on missing or duplicated headings and Hybrid without a physical office',()=>{
 assert.throws(()=>parsePersonio(xml().replace('<name>Dein Profil</name>','<name>Geändert</name>'),source),/abschnitte/i);
 assert.throws(()=>parsePersonio(xml().replace('</jobDescriptions>','<jobDescription><name>Dein Profil</name><value>Doppelt</value></jobDescription></jobDescriptions>'),source),/abschnitte/i);
 assert.throws(()=>parsePersonio(xml(undefined,'Remote'),source),/Hybrid/);
});
test('ordinary Personio sources keep their original section behavior and real publication deadlines',()=>{
 const raw=parsePersonio(xml().replace('</position>','<publishedAt>2026-10-10</publishedAt><validThrough>2026-10-15</validThrough></position>'),{...source,role_sections:undefined})[0];
 assert.ok(raw.description.includes('Vorteile'));assert.equal(raw.date_posted,'2026-10-10');
 assert.equal(normalizeJob(raw,source,'2026-10-28T12:00:00Z').status,'closed');
});
test('Brand Partnerships requires own campaign tasks; sales and supplier roles remain excluded',()=>{
 const title='Manager Brand Partnerships & Merchandising';
 assert.equal(classify(title,'Deine Aufgaben:\nCo-Branding, Joint Campaigns und Aktivierungskampagnen steuern.\nDein Profil:\nMarkenführung.').decision,'publish');
 assert.equal(classify(title).decision,'review');
 assert.equal(classify('Sales Manager Brand Partnerships','Deine Aufgaben:\nKampagnen.').decision,'reject');
 assert.notEqual(classify('Merchandising Manager','Deine Aufgaben:\nLieferanten, Lager und Bestellungen betreuen.').decision,'publish');
});
test('actual German LinkedIn/Facebook advertising evidence supports both platform skills, ordinary social content does not',()=>{
 const title='Marketing Allrounder';
 const skills=extractSkills(title,'Deine Aufgaben:\nLinkedIn-/Facebook-Werbeanzeigen konzipieren und optimieren.\nDein Profil:\nWordPress.');
 assert.deepEqual(skills.map(x=>x.tag),['Meta Ads','LinkedIn Ads','WordPress']);
 assert.ok(skills.find(x=>x.tag==='LinkedIn Ads').evidence.includes('LinkedIn-/Facebook-Werbeanzeigen'));
 assert.deepEqual(extractSkills(title,'Deine Aufgaben:\nLinkedIn und Facebook mit Inhalten pflegen.\nDein Profil:\nKreativität.').map(x=>x.tag),[]);
 assert.deepEqual(extractSkills(title,'Deine Aufgaben:\nTexte schreiben.\nWas wir bieten:\nLinkedIn-/Facebook-Werbeanzeigen Kurse.'),[]);
});
