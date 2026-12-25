// Every enabled board belongs to exactly one daily import. Keep high-volume
// APIs together so their host-level robots requests can be shared.
const platforms=new Set(['personio','personio-html','ashby','greenhouse','softgarden','recruitee']);
const schedules=new Map([['17 3 * * *','platforms'],['17 15 * * *','employers']]);
export const dailyGroup=s=>platforms.has(s.ats)?'platforms':'employers';

export function resolveGroup(schedule,manual='all'){
  if(schedule){
    if(!schedules.has(schedule))throw new Error('Unbekannter Zeitplan für den Import');
    return schedules.get(schedule);
  }
  if(!['all','platforms','employers'].includes(manual))throw new Error('Ungültige Quellengruppe');
  return manual;
}
