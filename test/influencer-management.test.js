import test from 'node:test';import assert from 'node:assert/strict';
import {classify} from '../src/lib/taxonomy.js';
import {parsePersonio} from '../src/ingest/adapters/personio.js';
test('joint influencer and creator management requires actual marketing tasks',()=>{
 for(const title of ['Voll-/Teilzeit Influencer und Creator Management','Werkstudent/-in im Bereich Influencer & Creator Management']){
  const c=classify(title,'Deine Aufgaben:\nInfluencer-Kampagnen planen und umsetzen, Kampagnenperformance anhand KPIs auswerten.\nDein Profil:\nMedienerfahrung.');
  assert.equal(c.decision,'publish');assert.equal(c.category,'influencer-marketing');
  assert.equal(classify(title,'Deine Aufgaben:\nTermine koordinieren und Rechnungen buchen.\nDein Profil:\nOrganisation.').decision,'review');
 }
 assert.equal(classify('Talentpool Influencer und Creator Management','Deine Aufgaben:\nInfluencer-Kampagnen.').decision,'reject');
});
test('Personio preserves mixed working hours as unknown and distinguishes student titles from generic intern categories',()=>{
 const row=(name,schedule='part-time',type='intern')=>parsePersonio('<workzag-jobs><position><id>1</id><name>'+name+'</name><office>München</office><schedule>'+schedule+'</schedule><employmentType>'+type+'</employmentType></position></workzag-jobs>',{board_url:'https://example.com/'})[0];
 assert.equal(row('Performance Marketing Manager','full-or-part-time','permanent').employment_type,null);
 assert.equal(row('Werkstudent:in Marketing Operations').employment_type,'Werkstudent');
 assert.equal(row('Werkstudent / Praktikum Marketing').employment_type,null);
 assert.equal(row('Praktikum Marketing').employment_type,'Praktikum');
 assert.equal(row('Marketing Manager','part-time','permanent').employment_type,'Teilzeit');
});
