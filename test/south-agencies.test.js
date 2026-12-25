import test from 'node:test';
import assert from 'node:assert/strict';
import {southAgencyCards,southAgencyJob,fetchSouthAgency} from '../src/ingest/adapters/south-agencies.js';
import {normalizeJob} from '../src/lib/normalize.js';
import {classify} from '../src/lib/taxonomy.js';

const endpoint='https://www.analyticaa.com/online-marketing-karriere/';
test('Content and general marketing require actual duties, never qualifications alone',()=>{
  const tasks='Aufgabenbereich:\nSocial Media mit Redaktionsplänen, Auswertung der Performance. Abstimmung mit der Performance-Agentur zu CTR und Conversion.';
  for(const name of ['Praktikant Content Creation','Werkstudent Marketing','Videographer & Social Content Producer']){
    assert.equal(classify(name,tasks).decision,'publish');
    assert.notEqual(classify(name,tasks.replace(':\n',':\nOrganisation.\nVoraussetzungen:\n')).decision,'publish');
  }
});
test('Ajaska requires a live Munich card, application and verified hiring company',()=>{
  const endpoint='https://ajaska.de/karriere/',title='Online Marketing Manager (m/w/d)';
  const source={company_id:'ajaska',id:'ajaska-test',board_url:endpoint,endpoint,detail_template:'agency-south',agency_companies:{'Einfach zum Angebot GmbH':'einfach-zum-angebot'}};
  const list='<html><title>Ajaska</title><div class="jobcard__title">'+title+'</div><div class="jobcard__meta"><span class="jobcard__chip is-live">Live</span><span class="jobcard__chip">München</span><span class="jobcard__chip">Vollzeit</span></div></div><div class="jobcard__cta"><a href="/karriere/ads/">Ansehen</a></div></html>';
  const [tile]=southAgencyCards(list,source);
  const html='<html><link rel="canonical" href="'+endpoint+'ads/"><h1>'+title+'</h1>Aktiv · live 📍 München Vollzeit Einfach zum Angebot GmbH Das sind deine Aufgaben Planung und Monitoring von Google Ads Kampagnen. Das erwarten wir von dir Erfahrung im Bereich SEA. Tech-Stack Jetzt bewerben <a href="mailto:jobs@ajaska.de">Bewerbung</a></html>';
  const raw=southAgencyJob(html,tile,source);
  assert.equal(normalizeJob(raw,source).company_id,'einfach-zum-angebot');
  assert.throws(()=>normalizeJob(raw,{...source,company_id:'other'}));
  assert.throws(()=>southAgencyCards(list.replace('Live','Old'),source));
  for(const t of ['Aktiv','mailto','Einfach zum Angebot GmbH','München'])
    assert.throws(()=>southAgencyJob(html.replace(t,'X'),tile,source));
});
const s={company_id:'analyticaa',id:'example',board_url:endpoint,endpoint};
const title='SEA Consultant (m/w/d)',url='https://www.analyticaa.com/sea-consultant-ads/';
const list='<html><title>AnalyticaA Karriere</title><a class="job" href="'+url+'"><span>'+title+'</span></a></html>';
const [card]=southAgencyCards(list,s);
const schema={'@type':'JobPosting',title:'SEA Manager (m/w/d)',hiringOrganization:{name:'AnalyticaA GmbH'},
  datePosted:'2026-10-19',validThrough:'2027-01-30',jobLocation:{address:{addressLocality:'München',addressCountry:'DE'}}};
const html='<html><link rel="canonical" href="'+url+'"><h1>'+title+'</h1>'+
  '<script type="application/ld+json">'+JSON.stringify(schema)+'</script>Jetzt bewerben. Die Aufgaben '+
  'Du entwickelst Paid Search Kampagnen und steuerst Google Ads. Was die Arbeit bei uns ausmacht Freiräume. '+
  'Ideale Voraussetzungen Mehrjährige Erfahrung im SEA. Was für die Arbeit bei uns spricht Social Media</html>';
test('Agency lists must be complete, on the verified domain and free of duplicate cards',()=>{
  assert.equal(card.title,title);
  assert.throws(()=>southAgencyCards(list,{...s,endpoint:'https://example.org/'}));
  for(const changed of [list+list,list+'<a class="job">',list.replace(url,'https://example.org/ads/'),list.replace('AnalyticaA','Other'),list+'<link rel="next">'])
    assert.throws(()=>southAgencyCards(changed,s));
});
test('München SEA listing uses the employer heading, date and duties, excluding benefits',async()=>{
  const seen=[];
  const result=await fetchSouthAgency(s,{get:async u=>{assert.equal(u,url);return {body:html};}},{body:list},(_,u)=>seen.push(u));
  assert.deepEqual(seen,[url]);
  const [job]=result.jobs;
  assert.equal(job.title,title);
  assert.equal(job.locations[0].city,'München');
  assert.match(job.description,/Google Ads/);
  assert.doesNotMatch(job.description,/Social Media/);
  assert.equal(normalizeJob(job,s,'2027-02-01T10:00:00Z').status,'closed');
  for(const token of ['München','Jetzt bewerben','JobPosting','AnalyticaA','canonical','Ideale Voraussetzungen','SEA Manager','2027-01-30'])
    assert.throws(()=>southAgencyJob(html.replace(token,'X'),card,s),token);
});
test('Do not infer a posting date from a Proficio listing without schema',()=>{
  const url='https://proficio.de/karriere/sea/',endpoint='https://proficio.de/karriere/';
  const source={company_id:'proficio',board_url:endpoint,endpoint};
  const page='<html><link rel="canonical" href="'+url+'"><h1>'+title+'</h1>Ort: München. Jetzt bewerben als <a href="mailto:hr@example.org">SEA</a>'+
    'Deine Aufgaben Du optimierst für Kunden regelmäßig die Google Ads Kampagnen. Deine Qualifikationen Erfahrung mit Geboten. Was wir bieten</html>';
  assert.equal(southAgencyJob(page,{title,url,id:'sea'},source).date_posted,null);
  assert.throws(()=>southAgencyJob(page.replace('München','Berlin'),{title,url,id:'sea'},source));
});
