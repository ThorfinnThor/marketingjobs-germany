import {decode,hash,plain} from '../../lib/safe.js';
import {PartialError} from '../http.js';

// These lists establish which positions warrant a manual check, never the
// job location, deadline, tasks or publication status. Each profile is tied
// to one reviewed employer URL. A changed card must not look like a closure.
const boards={
 'neugebauer-kabel':['https://www.neugebauer-kabel.com/jobs',/^Neugebauer Kabel - Karriere$/,
  /aria-controls="collapseStelle\w+">/g,/^([^<]+)<\/button>/,null,/^\/jobs$/],
 'knupfer-metallbau':['https://www.knupfer-metallbau.de/karriere',/^Karriere bei Knupfer Metallbau/,
  /href="(?=\/karriere\/[\w-]+" class="blog-card-title-wrapper w-inline-block")/g,/<h2 class="heading-style-h3 blog-card-title">([^<]+)<\/h2>/,/^([^"]+)"/,/^\/karriere\/[\w-]+$/],
 'tkv-ulm':['https://www.thermoking-sued.de/jobs.html',/^Jobs - tkv.*Transport-Kälte-Vertrieb GmbH/,
  /<a href="(?=[^"]+\.html" target="_blank" rel="noopener"><strong>)/g,/<strong>([^<]+)<\/strong>/,/^([^"]+)"/,/^\/[\w%-]+\.html$/],
 'hawe-laupheim':['https://hawe-werkzeuge.de/karriere/',/^Karriere - HaWe$/,
  /<a class="icon arrow" title="[^"]+" href="[^"]+"[^>]*>/g,/^([^<]+)<\/a>/,null,/^\/karriere\/$/],
 'day4solutions':['https://day4solutions.de/jobs',/^Jobs - Day4Solutions$/,
  /<h3>/g,/^([\s\S]*?)<\/h3>/,null,/^\/jobs$/],
 'aurivus':['https://aurivus.com/careers/',/^Careers . aurivus$/i,
  /<li class="post-\d+ job_listing type-job_listing [^>]+>/g,/<div class="position">\s*<h3>([\s\S]*?)<\/h3>/,/^\s*<a href="([^"]+)"/,/^\/job\/[\w-]+\/$/],
 'aristaflow':['https://www.aristaflow.com/karriere.html',/^Jobs Softwareentwicklung in Ulm und Berlin$/,
  /<h3 class="">\s*<a href="(?=\/karriere\/)/g,/^[^"]+">([^<]+)<\/a>/,/^([^"]+)"/,/^\/karriere\/[\w-]+\.html$/],
 'blautalbau':['https://blautalbau.de/jobs',/^Jobs - Blautal Bauunternehmen GmbH$/,
  /<h4>\s*<a href="(?=https:\/\/blautalbau\.de\/job\/)/g,/^[^"]+">([^<]+)<\/a>/,/^([^"]+)"/,/^\/job\/[\w-]+$/],
 'uldo':['https://uldo.de/karriere/',/^KARRIERE . Uldo Backmittel GmbH$/i,
  /<h5 style="color: #000;">/g,/^([\s\S]*?)<\/h5>/,null,/^\/karriere\/$/],
 'hirsch-finningen':['https://www.hirsch-nu.de/jobs/index.php',/^Jobs \/ Stellenangebote - Ulm \/ Neu-Ulm - Hotel-Restaurant Hirsch$/,
  /<h4 class="job-title mb-2 text-left">/g,/^([^<]+)<\/h4>/,null,/^\/jobs\/index\.php$/],
 'hauff-technik':['https://www.hauff-technik.de/karriere',/^Hauff-Technik GmbH & Co\. KG$/,
  /<td class="real_table_col1">/g,/^\s*<a target="_self" href="[^"]+">([^<]+)<\/a>/,/^\s*<a target="_self" href="([^"]+)"/,/^\/karriere\/[\w-]+-de-j\d+\.html$/],
 'scheppach':['https://www.scheppach.com/karriere/',/^Karriere \| Scheppach$/,
  /<li class="sp-job" /g,/<h3 class="sp-job-title">([^<]+)<\/h3>/,/class="sp-job-link" href="([^"]+)"/,/^\/karriere\/stelle\/[A-F0-9-]{36}$/],
 'braun-steine':['https://karriere.braun-steine.de/jobs/',/^Jobs \| Karriere \| braun-steine$/,
  /<a href="(?=\/Stellenausschreibungen\/)/g,/<div class="block__body__title h2">\s*([^<]+)<\/div>/,/^([^"]+)"/,/^\/Stellenausschreibungen\/[\w-]+\.php$/],
 'molino':['https://www.molino.de/karriere/',/^Karriere bei Molino .*Molino GmbH$/i,
  /<a class="job-link rv(?: d\d+)?" /g,/^href="[^"]+"><h2>([^<]+)<\/h2>/,/^href="([^"]+)"/,/^\/karriere\/[\w-]+\/$/],
 'buehler-ulm':['https://buehlerulm.de/karriere/',/Bühler.*Ulm/i,
  /<h5 class="text-heading-default font-weight-bold h5 animate-in heading-text el-title_custom_color mb-12"[^>]*>/g,/^([\s\S]*?)<\/h5>/,/href="([^"]+)"/,/^\/[\w-]+\/$/],
 'julius-gaiser':['https://www.gaiser-online.de/karriere',/^Gaiser:/i,
  /<td class="uk-width-2-5@m ga-stelle-titel">/g,/<a [^>]+class="ga-stelle-detail">([\s\S]*?)<\/a>/,/href="([^"]+)"/,/^\/karriere\/[\w/-]+$/],
 'ranft-neu-ulm':['https://www.ranft-neu-ulm.de/karriere/',/Ranft Neu-Ulm/i,
  /<h2>/g,/^([\s\S]*?)<\/h2>/,null,/^\/karriere\/$/],
 'goetz-metalle':['https://www.goetz-neu-ulm.de/karriere/',/Karriere bei Götz/i,
  /<h3 class="kt-adv-heading5709_[^"]+"[^>]*>/g,/^([\s\S]*?)<\/h3>/,/href="([^"]+)"><span class="kt-btn-inner-text">Zum Job/,/^\/[\w-]+\/$/],
 'peg-ulm':['https://www.peg-ulm.de/peg-ulm/karriere/',/PEG Ulm/i,
  /<h3>/g,/^([\s\S]*?)<\/h3>/,null,/^\/peg-ulm\/karriere\/$/],
 'kupil':['https://www.kupil.de/karriere/',/Kupil Fenster/i,
  /<h4 class="elementor-heading-title elementor-size-default">\s*(?=<a )/g,/<a [^>]+>([\s\S]*?)<\/a>/,/href="([^"]+)"/,/^\/karriere\/[\w-]+\/$/],
 'mantz':['https://www.mantz-stadthygiene.de/karriere/',/Karriere bei Mantz/i,
  /<h3 class="elementor-heading-title elementor-size-default">/g,/^([\s\S]*?)<\/h3>/,/href="([^"]+)"/,/^\/jobs\/[\w-]+\/$/],
 'ulrich-medical':['https://www.ulrichmedical.com/de/karriere/stellenangebote',/ulrich medical/i,
  /class="c-event-card-title"/g,/<h3\b[^>]*>([\s\S]+?)<\/h3>/, /href="([^"]+)"/,/^\/de\/jobs\/requisition\/[a-f0-9-]{36}$/],
 'jaus-bakery':['https://www.jaus-bakery.de/karriere/',/jaus Bakery/i,
  /<h3 class="cd-job-name">/g,/^([^<]+)<\/h3>/,/<p href="([^"]+)"/,/^\/karriere\/[\w-]+\/$/],
 'oetinger-aluminium':['https://www.oetinger.net/karriere/',/Oetinger Aluminium/i,
  /<p class="section-process__excerpt">/g,/^([\s\S]+?)<\/p>/,/<a href="([^"]+)" class="button">\s*Zum Stellenangebot\s*<\/a>/,/^\/job\/[\w-]+\/$/],
 'adlatus-robotics':['https://www.adlatus.eu/karriere/',/Adlatus Robotics/i,
  /class="fusion-rollover-link"/g,/>((?:[^<]|<br\s*\/?>)+)<\/a>/,/href="([^"]+)"/,/^\/[\w-]+\/$/],
 'mayer-laichingen':['https://www.mayer-laichingen.de/karriere',/Mayer Group/i,
  /<a href="(?=https:\/\/www\.mayer-laichingen\.de\/karriere\/)/g,/<h6\b[^>]*>([\s\S]+?)<\/h6>/,/^([^"]+)"/,/^\/karriere\/[\w-]+$/],
 'wetzel-oblaten':['https://www.wetzel-oblaten.de/karriere',/Karriere bei Wetzel/i,
  /<h3 class="w-heading w-heading--card">/g,/<a [^>]+>([\s\S]+?)<\/a>/,/href="([^"]+)"/,/^\/karriere\/[\w-]+$/],
 'rimmele-formentechnik':['https://formentechnik.com/karriere/',/RIMMELE Formentechnik/i,
  /class="job-content"/g,/<h5>([\s\S]+?)<\/h5>/,/href="([^"]+)"/,/^\/job\/[\w-]+\/$/],
 'hermann-medizintechnik':['https://hermann-medizintechnik.de/karriere',/HERMANN Medizintechnik/i,
  /data-framer-name="Stellenkarte"/g,/<h3\b[^>]*>([\s\S]+?)<\/h3>/,/href="([^"]+)"/,/^\/karriere\/stellen\/[\w%()-]+$/],
 'cellofoam':['https://www.cellofoam.de/unternehmen/jobs/offene-stellen/',/^Offene Stellen$/i,
  /class="card-title mt-3"/g,/<a [^>]*>([\s\S]+?)<\/a>/,/href="([^"]+)"/,/^\/unternehmen\/jobs\/job-details\/$/],
 'eberhardt-modulbau':['https://eberhardt.eu/unternehmen/karriere/',/EBERHARDT Modulbau/i,
  /<hr class="hrstyle2" \/>\s*<h1>/g,/^([\s\S]+?)<\/h1>/,null,/^\/unternehmen\/karriere\/$/]
};
const fail=message=>{throw new PartialError('Schwaben: '+message);};
const label=value=>plain(value||'').replace(/\s+/g,' ').trim();
export function swabiaList(html,s){
 const key=s.company_id,profile=Object.hasOwn(boards,key)&&boards[key];
 if(!profile||!s.discovery_only||s.endpoint!==profile[0]||s.board_url!==profile[0]||
    !profile[1].test(label(html.match(/<title\b[^>]*>([\s\S]+?)<\/title>/i)?.[1]))||
    !html.includes('</html>')||/rel=["']next["']|weitere Stellen laden|mehr Stellen anzeigen/i.test(html))
   fail('Portal nicht bestätigt oder unvollständig');
 let h=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
 // HaWe keeps links to historic ads inside hidden paragraphs.
 if(key==='hawe-laupheim')h=h.replace(/<p\b[^>]*\shidden(?:\s[^>]*)?>[\s\S]*?<\/p>/gi,'');
 if(key==='adlatus-robotics'&&!h.includes('fusion-blog-rollover" data-pages="1"'))fail('weitere Seiten');
 if(key==='cellofoam'&&label(h.match(/<ul class="pagination[^"]*">([\s\S]*?)<\/ul>/)?.[1])!=='1')fail('Seitenzahl');
 const cards=h.split(profile[2]).slice(1),ids=new Set();
 if(key==='aurivus'&&(!h.includes('data-per_page="10"')||cards.length>=10||/load_more_jobs/.test(h)))fail('weitere Stellen möglich');
 if(key==='hauff-technik'&&(!h.includes('<table id="joboffers" class="real_table">')||
    /loadMoreVacancy|class="pagination/.test(h)||cards.length!==(h.match(/<div id="job_teaser">/g)||[]).length))fail('Hauff: Stellenliste unvollständig');
 if(key==='molino'&&cards.length!==(h.match(/<a\b[^>]*\bjob-link\b/gi)||[]).length)fail('Stellenkarte geändert');
 if(key==='peg-ulm'&&label(cards[0]?.match(profile[3])?.[1])==='Karriere bei der PEG')cards.shift();
 if(key==='mantz'){
  if(!cards.at(-2)?.startsWith('Kontaktdaten</h3>')||!cards.at(-1)?.startsWith('Wichtige Links</h3>'))fail('Ende der Stellenliste');
  cards.splice(-2);
 }
 if(key==='eberhardt-modulbau'){
  if(!label(cards[0]?.match(profile[3])?.[1]).startsWith('Karriere bei EBERHARDT'))fail('Abschnitt fehlt');
  cards.shift();
 }
 if(!cards.length||cards.length>100)fail('Anzahl der Stellen');
 return cards.map(card=>{
  const title=label(card.match(profile[3])?.[1]).replaceAll('&shy;','');
  const href=profile[4]?decode(card.match(profile[4])?.[1]||''):s.board_url;
  if(!title||title.length>220||!href)fail('unvollständige Stellenkarte');
  const u=new URL(href,s.board_url);
  // The job URL works without the transient selector. Never store that selector.
  if(key==='hauff-technik'&&/^\?sid=[a-f0-9]{32}$/.test(u.search))u.search='';
  if(key==='julius-gaiser'&&/^#c\d+$/.test(u.hash))u.hash='';
  if(u.origin!==new URL(s.board_url).origin||u.username||u.password||u.hash||!profile[5].test(u.pathname)||
     key!=='cellofoam'&&u.search)fail('unerwartetes Stellenziel');
  let id=hash(profile[4]?u.href:title).slice(0,20);
  // Several Gaiser job titles point to sections of the same role page.
  if(key==='julius-gaiser')id=hash([u.href,title]).slice(0,20);
  if(key==='cellofoam'){
   const q=u.searchParams;
   id=q.get('tx_jobapplications_detailview[posting]');
   if(q.size!==4||q.get('tx_jobapplications_detailview[action]')!=='show'||
      q.get('tx_jobapplications_detailview[controller]')!=='Posting'||!/^\d+$/.test(id)||
      !/^[a-f0-9]{64}$/.test(q.get('cHash')))fail('Stellenkennung');
  }
  if(ids.has(id))fail('doppelte Karte');
  ids.add(id);
  return {id,title,url:u.href,locations:[],description:'',needs_detail_review:true};
 });
}
