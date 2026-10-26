import { matches } from './filter.js';
const form=document.querySelector('#filters');
const controls=[...form.elements].filter(c=>c.name);
const cards=[...document.querySelectorAll('[data-job-id]')];
let jobs=null;
function readUrl(){const params=new URLSearchParams(location.search);for(const c of controls)c.value=params.get(c.name)||'';return params;}
function paramsFromForm(){const params=new URLSearchParams();for(const [k,v] of new FormData(form))if(String(v).trim())params.set(k,String(v).trim());return params;}
function apply(params,update=true){
  if(!jobs)return;
  const ids=new Set(jobs.filter(j=>matches(j,params)).map(j=>j.id));
  for(const card of cards)card.hidden=!ids.has(card.dataset.jobId);
  document.querySelector('#result-count').textContent=`${ids.size} offene ${ids.size===1?'Stelle':'Stellen'}`;
  document.querySelector('#empty-state').hidden=ids.size>0;
  if(update)history.replaceState(null,'',`/jobs/${params.size?'?'+params:''}`);
}
const initial=readUrl();
form.addEventListener('submit',event=>{event.preventDefault();apply(paramsFromForm());});
form.addEventListener('change',()=>apply(paramsFromForm()));
let timer;
form.elements.q.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>apply(paramsFromForm()),130);});
form.addEventListener('reset',()=>{clearTimeout(timer);setTimeout(()=>{for(const c of controls)c.value='';apply(new URLSearchParams());},0);});
document.querySelector('#empty-reset').addEventListener('click',()=>form.reset());
addEventListener('popstate',()=>apply(readUrl(),false));
try{
  const response=await fetch('/data/search-index.json',{credentials:'omit'});
  if(!response.ok)throw new Error('Index unavailable');
  jobs=await response.json();
  apply(initial,false);
}catch{
  const note=document.querySelector('.search-note');
  note.textContent='Die Filter konnten nicht geladen werden. Alle Stellen bleiben lesbar; bitte lade die Seite erneut.';
  note.setAttribute('role','status');
}
