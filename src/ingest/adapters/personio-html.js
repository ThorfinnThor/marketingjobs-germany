import { plain } from '../../lib/safe.js';
// Only the observed Personio career-page template. Never follow arbitrary links.
export function parsePersonioBoard(html,source) {
  // Verified portals with an explicit empty state. A missing group,
  // translated message in a script, or conflicting job card is not enough.
  const goetz=source.company_id==='carl-goetz-gmbh'&&source.board_url==='https://carl-goetz-gmbh.jobs.personio.de/'&&
     html.includes('<title>Jobs bei Carl Götz Unternehmensgruppe</title>')&&
     html.includes('href="https://www.carlgoetz.de/impressum"');
  const riss=source.company_id==='ewa-riss'&&source.board_url==='https://e-wa-riss-gmbhundcokg.jobs.personio.com/'&&
     html.includes('<title>Jobs bei e.wa riss GmbH &amp; Co. KG</title>')&&html.includes('</html>')&&
     html.includes('href="https://www.ewa-riss.de/impressum"')&&html.includes('href="https://www.ewa-riss.de/jobs"');
  if((goetz||riss)&&
     /<p class="[^"]*\bno-jobs-title">Derzeit keine offenen Positionen<\/p>/.test(html)&&
     !/<(?:a|span)\b[^>]*(?:job-box|jobsGroupCount|href="\/job\/)/i.test(html))return [];
  const counts=[...html.matchAll(/<span\b[^>]*class="[^"]*jobsGroupCount[^"]*"[^>]*>(\d+)<\/span>/gi)].map(m=>+m[1]);
  const jobs=[...html.matchAll(/<a\b[^>]*class="[^"]*job-box[^"]*"[^>]*href="(\/job\/[\w-]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(([,path,block])=>{
    const title=plain(block.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]);
    if(!title)throw new Error('Personio-HTML ohne Jobtitel');
    return {id:path.split('/').at(-1),title,url:new URL(path,source.board_url).href,description:'',locations:[]};
  });
  if(!counts.length||counts.reduce((a,b)=>a+b,0)!==jobs.length||new Set(jobs.map(j=>j.id)).size!==jobs.length)throw new Error('Personio-HTML unvollständig/Template oder Pagination geändert');
  return jobs;
}
function observedNativeDetail(html,raw,source){
  const canonical=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1],expected=new URL(raw.url),actual=canonical&&new URL(canonical);
  const title=plain(html.match(/<h1\b[^>]*class="[^"]*job-position-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
  const section=pattern=>{
    const openings=[...html.matchAll(pattern)];if(openings.length!==1)throw new Error('Personio-HTML Detailsektion geändert');
    const opening=openings[0],start=opening.index+opening[0].length,scan=/<\/?div\b[^>]*>/gi;scan.lastIndex=start;let depth=1;
    for(let m;(m=scan.exec(html));){depth+=m[0].startsWith('</')?-1:1;if(!depth)return html.slice(start,m.index);}
    throw new Error('Personio-HTML Detailsektion unvollständig');
  };
  if(!actual||actual.origin!==expected.origin||actual.pathname!==expected.pathname||title!==raw.title||!html.includes(`href="/job/${raw.id}/apply"`))throw new Error('Personio-HTML Detailidentität nicht bestätigt');
  const description=section(/<div\b[^>]*class="page_jobDescription__[^"]*"[^>]*>/g),place=plain(section(/<div\b[^>]*class="[^"]*JobAttributes_jobMetaItemLocation__[^"]*"[^>]*>/g));
  if(source.detail_template==='academy-native-personio'){
    const iun=source.board_identifier==='iun'&&expected.origin==='https://iun.jobs.personio.com';
    const academy=source.board_identifier==='ai-academy'&&expected.origin==='https://ai-academy.jobs.personio.com';
    const body=plain(description).replace(/\s+/g,' ').trim();
    const role=iun?body.match(/Diese spannenden Aufgaben erwarten dich: (.{40,}?) Das zeichnet dich aus: (.{30,}?) Wir bieten dir:/):
      body.match(/Das machst du bei uns (.{40,}?) Das bringst du mit (.{30,}?) Das bekommst du von uns/);
    const location=place.replace(/\s+/g,' ').trim(),visible=plain(html).replace(/\s+/g,' ');
    if(!role||!html.includes('</html>')||expected.pathname!=='/job/'+raw.id||
       !(iun&&location==='Ismaning, Mobile Arbeit'&&visible.includes('Ismaning, Mobile Arbeit Vollzeit Befristet Auf diese Stelle bewerben')||
         academy&&location==='Köln'&&/Praktikum/.test(title)&&visible.includes('Köln Vollzeit Praktikum/Werkstudium Auf diese Stelle bewerben')))
      throw new Error('Bildungsanbieter: Stellenprofil oder Ort nicht bestätigt');
    return {...raw,locations:[{city:iun?'Ismaning':'Köln',country:'DE'}],
      description:'Deine Aufgaben:\n'+role[1]+'\nDein Profil:\n'+role[2],
      employment_type:iun?'Vollzeit':'Praktikum',date_posted:null,valid_through:null,remote_type:null};
  }
  if(source.detail_template==='frankfurt-native-personio'){
    const gen=expected.origin==='https://gen-up.jobs.personio.de'&&source.board_identifier==='gen-up';
    const clear=expected.origin==='https://eclear.jobs.personio.de'&&source.board_identifier==='eclear';
    const body=plain(description).replace(/\s+/g,' ').trim();
    const role=gen?body.match(/Deine Aufgaben (.{40,}?)\s*⚙️? Das bringst du mit (.{40,}?)\s*✨ (?:Wohin du dich entwickeln kannst|Wie Führung bei uns funktioniert)/):
      body.match(/Deine Rolle (.{80,}?) Open Application/);
    // The airport metadata misspells Frankfurt. Require independent confirmation
    // in the actual position title, including the airport and part-time schedule.
    const location=place.replace(/\s+/g,' ').trim();
    if(expected.pathname!=='/job/'+raw.id||!role||!html.includes('</html>')||
       !(gen&&location==='Frankfurt am Main'&&plain(html).replace(/\s+/g,' ').includes('Frankfurt am Main Vollzeit Festanstellung')||
         clear&&plain(html).replace(/\s+/g,' ').includes('(Flughafen) Teilzeit Festanstellung')&&/^Frankfur?t am Main \(Flughafen\)$/.test(location)&&/in Frankfurt am Main\/ Flughafen .*Teilzeit/.test(title)))
      throw new Error('Frankfurt: Aufgaben oder Arbeitsort unbestätigt');
    return {...raw,locations:[{city:'Frankfurt am Main',country:'DE',region:'Hessen'}],
      description:'Deine Aufgaben:\n'+role[1]+(gen?'\nDein Profil:\n'+role[2]:''),
      employment_type:gen?'Vollzeit':'Teilzeit',date_posted:null,valid_through:null,remote_type:null};
  }
  if(source.detail_template==='wenko-native-personio'){
    const body=plain(description).replace(/\s+/g,' ').trim();
    const parts=body.match(/Ihr Profil (.{30,}?) Ihre Aufgaben (.{40,})$/);
    const type=plain(html).replace(/\s+/g,' ').match(/1000 Wenko Hilden (Teilzeit|Vollzeit) Festanstellung Auf diese Stelle bewerben/);
    if(source.company_id!=='wenko-wenselaar'||expected.origin!=='https://wenko-wenselaar.jobs.personio.de'||
       expected.pathname!=='/job/'+raw.id||place.trim()!=='1000 Wenko Hilden'||!parts||!type||
       /Über uns|Warum wir\?/i.test(parts[2]))throw new Error('WENKO: Aufgaben oder Arbeitsort unbestätigt');
    return {...raw,locations:[{city:'Hilden',country:'DE',region:'Nordrhein-Westfalen'}],
      description:'Deine Aufgaben:\n'+parts[2]+'\nDein Profil:\n'+parts[1],
      remote_type:null,employment_type:type[1],date_posted:null,valid_through:null};
  }
  if(source.detail_template==='orca-native-personio'){
    const parts=plain(description).replace(/\s+/g,' ').match(/Deine Aufgaben (.{40,}?) Dein Profil (.{30,}?) Warum wir\?/i);
    if(source.company_id!=='orca-group'||expected.origin!=='https://orca-group.jobs.personio.com'||
       expected.pathname!=='/job/'+raw.id||!parts||place.trim()!=='München oder Großraum Rosenheim'||
       !plain(html).replace(/\s+/g,' ').includes('Vollzeit Festanstellung Auf diese Stelle bewerben'))
      throw new Error('Orca: Arbeitsort, Umfang oder Aufgaben unklar');
    return {...raw,locations:[{city:'München',country:'DE',region:'Bayern'},{city:'Großraum Rosenheim',country:'DE',region:'Bayern'}],
      description:'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2],
      remote_type:null,employment_type:'Vollzeit',date_posted:null,valid_through:null};
  }
  if(source.detail_template==='apo-native-personio'){
    const body=plain(description).replace(/\s+/g,' ');
    const parts=body.match(/Deine Aufgaben bei uns (.{40,}?) Das bringst du mit (.{30,}?) Das bieten wir dir/i);
    if(source.company_id!=='apo'||expected.origin!=='https://apo.jobs.personio.de'||expected.pathname!=='/job/'+raw.id||
       !parts||!/^Markkleeberg, Hybrid(?:, Remote)?$/.test(place.replace(/\s+/g,' '))||
       !plain(html).replace(/\s+/g,' ').includes('Vollzeit Festanstellung Auf diese Stelle bewerben'))
      throw new Error('apo.com: Arbeitsort, Umfang oder Aufgaben unklar');
    const remote=place.includes('Remote')&&body.includes('Markkleeberg bei Leipzig, 0-100% Remote Work');
    return {...raw,locations:[{city:'Markkleeberg',country:'DE',region:'Sachsen'}],
      description:'Deine Aufgaben:\n'+parts[1]+'\nDein Profil:\n'+parts[2],
      remote_type:remote?'Remote':'Hybrid',employment_type:'Vollzeit',date_posted:null,valid_through:null};
  }
  if(!description.includes('Ihre Aufgaben')||!place)throw new Error('Personio-HTML Aufgaben/Standort fehlen');
  return {...raw,description,locations:[place],date_posted:null,valid_through:null,remote_type:null};
}
export function parsePersonioDetail(html,raw,source={}) {
  const blocks=[...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const records=blocks.flatMap(([,text])=>{const v=JSON.parse(text);return Array.isArray(v)?v:v['@graph']||[v];});
  const job=records.find(j=>j['@type']==='JobPosting');
  if(!job?.title||!job.description){
    if(['verified-native-personio','apo-native-personio','orca-native-personio','wenko-native-personio','frankfurt-native-personio','academy-native-personio'].includes(source.detail_template))return observedNativeDetail(html,raw,source);
    throw new Error('Personio-Detail ohne JobPosting-Inhalt');
  }
  if(plain(job.title)!==raw.title)throw new Error('Titelkonflikt Personio-Board/Detail');
  if(source.company_id==='lebenskraftpur'&&raw.id==='2575164'){
    // The second office has a conflicting state. Both entries, the visible
    // location and the imprint agree on 68753 Waghäusel. Resolve the state
    // once from the official municipal directory, without guessing a pin.
    const offices=[].concat(job.jobLocation).map(l=>l?.address);
    const role=plain(job.description).match(/Deine Aufgaben([\s\S]{40,}?)Dein Profil/);
    const visible=plain(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ')).replace(/\s+/g,' ');
    if(raw.url!=='https://lebenskraftpur.jobs.personio.com/job/2575164'||job.identifier?.value!=='2575164-439598'||
      job.hiringOrganization?.name!=='Lebenskraftpur GmbH'||!html.includes('href="/job/2575164/apply"')||
      !offices.length||!offices.every(a=>a?.addressLocality==='Waghäusel'&&a.postalCode==='68753'&&a.addressCountry==='DE')||
      !visible.includes('Hybrid, Waghäusel Vollzeit Festanstellung')||[].concat(job.employmentType).join()!=='FULL_TIME'||
      !role||!/SEA und Paid Social/i.test(role[1]))throw new Error('Lebenskraftpur: Standort oder Stelle prüfen');
    return {...raw,description:'Deine Aufgaben:\n'+role[1],locations:[{city:'Waghäusel',country:'DE'}],
      date_posted:job.datePosted||null,valid_through:job.validThrough||null,employment_type:'Vollzeit',remote_type:'Hybrid'};
  }
  if(['travelworks-html','clesana-html'].includes(source.detail_template)){
    const clesana=source.detail_template==='clesana-html';
    const board=clesana?'https://clesanaag.jobs.personio.com/':'https://travelworks.jobs.personio.de/';
    const employer=clesana?'Clesana':'TravelWorks';
    const canonical=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    const visible=plain(html.match(/<h1\b[^>]*class="[^"]*job-position-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
    if(source.board_url!==board||job.hiringOrganization?.name!==employer||raw.url!==board+'job/'+raw.id||
       !String(job.identifier?.value).startsWith(raw.id+'-')||canonical?.split('?')[0]!==raw.url||
       visible!==raw.title||!html.includes('href="/job/'+raw.id+'/apply"'))throw new Error(employer+': abweichende Detailidentität');
    if(clesana){
      const addresses=[job.jobLocation].flat().map(l=>l?.address);
      const role=plain(job.description).match(/Was es anzupacken gilt\.([\s\S]{40,}?)Das bringst du mit\.([\s\S]{30,}?)Das erwartet dich\./i);
      if(!role||!addresses.length||addresses.some(a=>!a?.addressLocality||!a.addressCountry))
        throw new Error('Clesana: Standort oder Abschnitte verändert');
      return {...raw,description:'Deine Aufgaben:\n'+role[1]+'\nDein Profil:\n'+role[2],
        locations:addresses.map(a=>({city:a.addressLocality,region:a.addressRegion,country:a.addressCountry})),
        date_posted:job.datePosted||null,valid_through:job.validThrough||null,
        employment_type:/Werkstudent/i.test(raw.title)?'Werkstudent':({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit'})[job.employmentType]||null};
    }
    const real=[job.jobLocation].flat().map(l=>l?.address).filter(a=>a?.addressCountry==='DE'&&
      a.addressLocality&&!/^(remote|home office)$/i.test(a.addressLocality));
    const body=plain(job.description),role=body.match(/Deine Aufgaben([\s\S]{30,}?)Dein Profil([\s\S]{30,}?)Was erwartet dich bei TravelWorks/i);
    if(!real.length||!role)throw new Error('TravelWorks: Arbeitgebervorlage oder Arbeitsort prüfen');
    // The remote placeholder address is artificial. Fully remote work is
    // conditional on experience, whereas the hybrid option is explicit.
    return {...raw,description:'Deine Aufgaben:\n'+role[1]+'\nDein Profil:\n'+role[2],
      locations:real.map(a=>({city:a.addressLocality,region:a.addressRegion,country:'DE'})),
      date_posted:job.datePosted||null,valid_through:job.validThrough||null,
      remote_type:body.includes('Hybrid-Option')?'Hybrid':null};
  }
  const locations=(Array.isArray(job.jobLocation)?job.jobLocation:[job.jobLocation]).filter(Boolean).map(l=>({label:l.address?.addressLocality,city:l.address?.addressLocality,region:l.address?.addressRegion,country:typeof l.address?.addressCountry==='string'?l.address.addressCountry:l.address?.addressCountry?.name}));
  const eligible=(Array.isArray(job.applicantLocationRequirements)?job.applicantLocationRequirements:[job.applicantLocationRequirements]).filter(Boolean).some(l=>/^(de|deu|germany|deutschland)$/i.test(l.name||''));
  return {...raw,title:plain(job.title),description:job.description,locations,remote_type:job.jobLocationType==='TELECOMMUTE'?'Remote':null,eligible_countries:eligible?['DE']:[],
    date_posted:job.datePosted||null,valid_through:job.validThrough||null,employment_type:({FULL_TIME:'Vollzeit',PART_TIME:'Teilzeit',INTERN:'Praktikum',CONTRACTOR:'Freelance'})[job.employmentType]||null};
}
