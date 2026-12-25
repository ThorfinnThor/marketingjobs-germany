// Every enabled board belongs to exactly one daily import. Keep high-volume
// APIs together so their host-level robots requests can be shared.
// Personio XML uses two requests per tenant incl. robots. Split tenants by
// their permanent board name, so adding a source cannot move other boards
// between daily slots and a burst of new vacancies stays within the limit.
const networks=new Set(['personio-html','ashby','greenhouse','softgarden']);
const regional=new Set(['native-approved','bite-public']);
const schedules=new Map([
  ['17 0 * * *','corporate'],
  ['17 3 * * *','platforms'],['17 6 * * *','platforms-mz'],
  ['17 9 * * *','networks'],
  ['17 12 * * *','discovery'],
  ['17 15 * * *','employers'],['17 18 * * *','additional'],['17 21 * * *','regional']
]);
export function dailyGroup({ats,detail_template,board_identifier,focus_fulltime}){
  if(focus_fulltime)return 'corporate';
  if(ats==='native-approved'&&['mercedes-de','porsche-de','daimler-truck-de','bosch-postings','group-sitemap','group-watch','industrial-groups','fashion-groups'].includes(detail_template))return 'corporate';
  if(ats==='bite-public'&&board_identifier==='werdich'||
     ats==='native-approved'&&detail_template==='swabia-watch'&&
       ['aurivus','aristaflow','blautalbau','uldo','hirsch-finningen','day4solutions',
        'neugebauer-kabel','knupfer-metallbau','tkv-ulm','hawe-laupheim'].includes(board_identifier))return 'discovery';
  if(ats==='bite-public'&&['gustav-gerster','fritz-stiefel','gloria-garten','hamburg-media-school','prophete','bohnacker-studium'].includes(board_identifier))return 'additional';
  if(ats==='recruitee'||ats==='personio'&&/^[e-grs]/i.test(board_identifier||'')||
    ats==='native-approved'&&['mahle-de','solidus-pdf','langenau-inline','eyes-more','alp-inline','media-jobs'].includes(detail_template))return 'additional';
  if(ats==='personio')return /^[m-z]/i.test(board_identifier||'')?'platforms-mz':'platforms';
  if(networks.has(ats))return 'networks';
  // Reserve room for Arbeitnow's full traversal (up to 40 pages + robots).
  // Its same-day cache can hide this cost during a manual run.
  if(ats==='arbeitnow-api'||ats==='yubhub-api'||ats==='native-approved'&&['agency-south','retail-media-de','innovationsregion','karlsruhe-inline','hws-careers'].includes(detail_template))return 'discovery';
  // Keep the small independent HTML lists away from detail-heavy widgets.
  if(ats==='native-approved'&&['iller-positions','aplantis-positions','swabia-watch','rewe-marketing','tchibo-list','dfa-jobs','hensoldt-de'].includes(detail_template))return 'employers';
  if(regional.has(ats))return 'regional';
  return 'employers';
}

export function resolveGroup(schedule,manual='all'){
  if(schedule){
    if(!schedules.has(schedule))throw new Error('Unbekannter Zeitplan für den Import');
    return schedules.get(schedule);
  }
  if(manual!=='all'&&![...schedules.values()].includes(manual))throw new Error('Ungültige Quellengruppe');
  return manual;
}
