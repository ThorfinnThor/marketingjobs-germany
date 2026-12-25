// Every enabled board belongs to exactly one daily import. Keep high-volume
// APIs together so their host-level robots requests can be shared.
// Personio XML uses two requests per tenant incl. robots. Leave enough
// room in the other groups to refill detail caches after parser changes.
const networks=new Set(['personio-html','ashby','greenhouse','softgarden','recruitee']);
const regional=new Set(['native-approved','bite-public']);
const schedules=new Map([
  ['17 3 * * *','platforms'],['17 9 * * *','networks'],
  ['17 15 * * *','employers'],['17 21 * * *','regional']
]);
export function dailyGroup({ats,detail_template}){
  if(ats==='personio')return 'platforms';
  if(networks.has(ats))return 'networks';
  // Keep the small independent HTML lists away from detail-heavy widgets.
  if(ats==='native-approved'&&['iller-positions','aplantis-positions'].includes(detail_template))return 'employers';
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
