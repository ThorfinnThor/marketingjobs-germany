import { matches } from './filter.js';
import { fold } from './skills.js';
const form=document.querySelector('#filters');
const controls=[...form.elements].filter(c=>c.name);
const cards=[...document.querySelectorAll('[data-job-id]')];
let jobs=null;
function readUrl(){const params=new URLSearchParams(location.search);for(const c of controls){if(c.type==='checkbox')c.checked=params.getAll(c.name).includes(c.value);else c.value=params.get(c.name)||'';}return params;}
function paramsFromForm(){const params=new URLSearchParams();for(const [k,v] of new FormData(form))if(String(v).trim())params.append(k,String(v).trim());return params;}
const skillSearch=document.querySelector('#skill-search');
function findSkills(){
  const term=fold(skillSearch.value).trim();
  for(const row of document.querySelectorAll('[data-skill-search]'))row.hidden=!row.querySelector('input').checked&&!fold(row.dataset.skillSearch).includes(term);
  for(const group of document.querySelectorAll('.skill-group'))group.hidden=![...group.querySelectorAll('[data-skill-search]')].some(row=>!row.hidden);
}
skillSearch.addEventListener('input',findSkills);
function apply(params,update=true){
  if(!jobs)return;
  const ids=new Set(jobs.filter(j=>matches(j,params)).map(j=>j.id));
  for(const card of cards)card.hidden=!ids.has(card.dataset.jobId);
  document.querySelector('#result-count').textContent=`${ids.size} offene ${ids.size===1?'Stelle':'Stellen'}`;
  document.querySelector('#empty-state').hidden=ids.size>0;
  const selected=controls.filter(c=>c.type==='checkbox'&&c.checked);
  document.querySelector('#selected-skill-count').textContent=selected.length?`${selected.length} ausgewählt`:'Alle Fähigkeiten';
  const chips=document.querySelector('#selected-skills');chips.replaceChildren();
  for(const c of selected){const button=document.createElement('button');button.type='button';button.className='skill-chip';button.textContent=c.value+' ×';button.setAttribute('aria-label',c.value+' entfernen');button.addEventListener('click',()=>{c.checked=false;apply(paramsFromForm());});chips.append(button);}
  findSkills();
  if(update)history.replaceState(null,'',`/jobs/${params.size?'?'+params:''}`);
}
const initial=readUrl();
form.addEventListener('submit',event=>{event.preventDefault();apply(paramsFromForm());});
form.addEventListener('change',()=>apply(paramsFromForm()));
let timer;
form.elements.q.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>apply(paramsFromForm()),130);});
form.addEventListener('reset',()=>{clearTimeout(timer);setTimeout(()=>{for(const c of controls){if(c.type==='checkbox')c.checked=false;else c.value='';}skillSearch.value='';apply(new URLSearchParams());},0);});
document.querySelector('#empty-reset').addEventListener('click',()=>form.reset());
addEventListener('popstate',()=>apply(readUrl(),false));
try{
  const snapshot=document.querySelector('meta[name="atlas-snapshot"]').content;
  const response=await fetch('/data/search-index.json?v='+encodeURIComponent(snapshot),{credentials:'omit'});
  if(!response.ok)throw new Error('Index unavailable');
  jobs=await response.json();
  apply(initial,false);
}catch{
  const note=document.querySelector('.search-note');
  note.textContent='Die Filter konnten nicht geladen werden. Alle Stellen bleiben lesbar; bitte lade die Seite erneut.';
  note.setAttribute('role','status');
}
