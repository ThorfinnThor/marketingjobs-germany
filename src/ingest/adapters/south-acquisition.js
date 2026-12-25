import {collect,expiry,posting,requireData,text} from './corporate.js';

// Small first-party lists with stable, individually reviewed job paths. Only
// follow a path if the CURRENT careers page still advertises that exact link.
const boards={
  welzhofer:{marker:/Aktuelle Stellenangebote.*Jobs bei Welzhofer/i,
    roles:[['crm','/jobs/e-commerce-crm-manager',/Kundenservice & CRM im E-Commerce/i]]},
  'huebner-lee':{marker:/Karriere bei H(?:&Uuml;|Ü)BNER-LEE/i,
    roles:[['digital','/digitales-marketing-management.html',/Digital Marketing Manager/i]]},
  dcyphr:{marker:/Offene Stellen.*dcyphr/i,
    roles:[['paid-acquisition','/stelle-growth-marketing.html',/Growth Marketing Manager .*Paid Acquisition/i]]},
  'sp-consulting':{marker:/Karriere.*Jonas Strambach/i,
    roles:[['fullstack','/karriere/fullstack-performance-marketer/',/Fullstack Performance Marketer/i]]},
  leviapay:{marker:/Karriere bei LEVIAPAY.*Stelle ansehen/i,
    roles:[['growth','/karriere/growth-marketing-manager',/Growth Marketing Manager/i]]},
  'beyond-products':{
    marker:/Offene Stellen.*Standort Ravensburg/i,
    roles:[['performance','/karriere/performance-marketing-manager',/Performance Marketing Manager/i]]
  },
  'feed-75c2585bb415e951':{ // Lang Consulting, reuse the existing feed employer identity
    marker:/Karriere bei Lang Consulting.*Freiburg im Breisgau/i,
    roles:[
      ['sea','/karriere/performance-marketer--in-vollzeit-m-w-d',/Performance Marketer/i],
      ['email','/karriere/e-mail-marketing-manager-in-vollzeit-m-w-d',/E-Mail Marketing Manager/i]
    ]
  },
  growsta:{marker:/Karriere bei Growsta.*Diese Rollen sind offen/i,
    roles:[['sea','/karriere/senior-sea-manager/',/Senior SEA Manager/i]]},
  wirduzen:{marker:/WIRDUZEN.*Gößweinstein/i,
    roles:[['performance','/karriere/performance-marketing/',/Performance Marketing Manager/i]]}
};

const visible=html=>text(html.replace(/<(script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' '));
function tasks(section){
  requireData(section?.length>20,'Aufgabenabschnitt fehlt');
  return 'Aufgaben: '+section;
}

// Only parse a serialized schema.org job object. No script execution and no
// inference of eligibility from the office or from the word "remote" alone.
function fullstack(html,board,t,job){
  const entries=[];
  for(const [,chunk] of html.matchAll(/<script>self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)){
    if(!chunk.includes('JobPosting'))continue;
    const data=JSON.parse(chunk)[1];
    if(typeof data==='string'&&data.startsWith('{"@context":"https://schema.org","@type":"JobPosting"'))entries.push(JSON.parse(data));
  }
  const [j]=entries;
  requireData(entries.length===1&&j.url==='https://jonas-strambach.de/karriere/fullstack-performance-marketer/'&&
    j.hiringOrganization?.name==='Jonas Strambach'&&j.title==='Fullstack Performance Marketer (m/w/d)'&&
    j.jobLocationType==='TELECOMMUTE'&&j.applicantLocationRequirements?.name==='DE'&&
    j.employmentType==='FULL_TIME'&&j.validThrough&&board.match(/Fullstack Performance Marketer.{0,220}Remote · DACH Vollzeit/)&&
    t.includes('Ort Remote · DACH Arbeitszeit Vollzeit')&&t.includes('Meta Ads UND Google Ads'),
    'S&P: Vollzeit, Land oder Stellenfrist überprüfen');
  return {...job,title:'Fullstack Performance Marketing – Meta Ads und Google Ads',
    date_posted:j.datePosted,valid_through:expiry(j.validThrough),locations:[{country:'DE'}],remote_type:'Remote',
    description:tasks(text(j.skills))};
}

function parse(row,html){
  const t=visible(html),heading=text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
  requireData(html.includes('</html>')&&row.titlePattern.test(heading),'Rolle auf Arbeitgeberseite geändert');
  if(/Stelle (?:ist |wurde )?(?:bereits )?(?:vergeben|besetzt)|nicht mehr ausgeschrieben|keine Bewerbungen mehr/i.test(t))return {closed:true};
  const job={id:row.id,url:row.url,employment_type:'Vollzeit'};
  if(row.company==='huebner-lee'){
    const section=t.match(/Digitales Marketing (SEO & SEM .+?) Marketing-Management & Team-Assistenz/)?.[1];
    requireData(row.board.includes('Aktuelle Stellenausschreibung: Digital Marketing Manager')&&
      /Vollzeit Standort: Holzg(?:&uuml;|ü)nz bei Memmingen Vollzeit/.test(t)&&
      html.includes('href="mailto:bewerbung@huebner-lee.de"')&&/Performance Marketing.*Google Ads.*Marketing Automation/.test(section),
      'HÜBNER-LEE: Bewerbung, Aufgaben oder Standort prüfen');
    return {...job,title:'Digital Marketing – Performance Marketing, E-Mail und Teamassistenz',
      locations:[{city:'Holzgünz',region:'Bayern',country:'DE'}],description:tasks(section)};
  }
  requireData((row.company==='welzhofer'?/Jetzt per E-Mail bewerben/:/Jetzt bewerben/i).test(t),'Bewerbungsoption fehlt');
  if(row.company==='sp-consulting')return fullstack(html,row.board,t,job);
  if(row.company==='beyond-products'){
    requireData(/Anstellung Vollzeit, unbefristet Standort Ravensburg\b/.test(t)&&/<form\b/i.test(html)&&
      /Performance Marketing Manager \(m\/w\/d\) Vertrieb Vollzeit/.test(row.board),'beyond products: Ort oder Arbeitszeit prüfen');
    const section=t.match(/Deine Aufgaben (.+?) Dein Profil/);
    requireData(/Google Ads|Amazon Ads/.test(section?.[1]),'beyond products: Kampagnen prüfen');
    return {...job,title:'Performance Marketing – E-Commerce-Kampagnen',locations:[{label:'Ravensburg'}],description:tasks(section[1])};
  }
  if(row.company==='feed-75c2585bb415e951'){
    const email=row.id==='email',section=t.match(/Deine Aufgabenbereiche: (.+?) Wir bieten:/)?.[1];
    requireData(t.includes('Freiburg im Breisgau, Deutschland '+heading+' Arbeitszeit: Vollzeit Jobbeschreibung')&&
      /href="\/bewerbungsformular"/.test(html)&&/Vollzeit/.test(heading)&&
      (email?/E-Mail-Marketing/.test(section):/\bSEA\b/.test(section)),'Lang: Standort, Zeit oder Aufgaben abweichend');
    return {...job,title:email?'E-Mail-Marketing – Kampagnenmanagement':'Performance Marketing – Suchmaschinenwerbung',
      locations:[{label:'Freiburg im Breisgau'}],description:tasks(section)};
  }
  const j=posting(html);
  requireData(j.url===row.url&&row.titlePattern.test(j.title),'Stellenidentität widersprüchlich');
  if(![].concat(j.employmentType).includes('FULL_TIME'))return {closed:true};
  Object.assign(job,{date_posted:j.datePosted,valid_through:expiry(j.validThrough)});
  if(row.company==='welzhofer'){
    const addr=j.jobLocation?.address;
    const section=t.match(/Kundenbindung: (Newsletter, WhatsApp und Kampagnen .+?) So arbeiten wir zusammen/)?.[1];
    requireData(j.hiringOrganization?.name==='Welzhofer GmbH'&&addr?.addressLocality==='Ziemetshausen'&&
      addr.postalCode==='86473'&&addr.addressCountry==='DE'&&j.directApply===true&&
      /86473 Schönebach \(Landkreis Günzburg\) · Vollzeit · Vor Ort mit 1 bis 2 Homeoffice-Tagen/.test(t)&&
      row.titlePattern.test(row.board)&&/Brevo.*Automatische E-Mails/.test(section)&&
      /^\d{4}-\d\d-\d\dT23:59$/.test(j.validThrough),'Welzhofer: Ort, Aufgaben oder Frist überprüfen');
    // Employer supplies 23:59 without an offset. Use the end of the German day.
    return {...job,title:'CRM und Kundenservice – Newsletter, WhatsApp und E-Commerce',
      locations:[{city:addr.addressLocality,region:'Bayern',country:'DE'}],remote_type:'Hybrid',
      valid_through:expiry(j.validThrough.slice(0,10)),description:tasks(section)};
  }
  if(row.company==='dcyphr'){
    const place=j.jobLocation?.address;
    requireData(j.hiringOrganization?.name==='dcyphr.® GmbH'&&place?.addressLocality==='Heidelberg'&&place.addressCountry==='DE'&&
      /Growth Marketing Manager . Paid Acquisition \(m\/w\/d\) Vollzeit Heidelberg, hybrid/.test(row.board)&&
      t.includes('Vollzeit Heidelberg, hybrid'),'dcyphr: Orts- und Arbeitszeitangaben prüfen');
    return {...job,title:'Growth Marketing – Paid Acquisition',locations:[{label:'Heidelberg'}],remote_type:'Hybrid',
      description:tasks(t.match(/Deine Mission (.+?) Das bringst Du mit/)?.[1])};
  }
  if(row.company==='leviapay'){
    const address=j.jobLocation?.address;
    requireData(j.hiringOrganization?.name==='LEVIAPAY'&&address?.addressCountry==='DE'&&address.addressLocality==='Stuttgart'&&
      j.jobLocationType==='TELECOMMUTE'&&row.board.includes('Growth Marketing Manager (m/w/d) Marketing Standort: Remote / Stuttgart Anstellung: Vollzeit')&&
      t.includes('Bereich Marketing Standort Remote / Stuttgart Anstellung Vollzeit')&&
      html.includes('href="mailto:kontakt@leviapay.com?subject=Bewerbung')&&/Paid- und Organic-Kampagnen/.test(j.description),
      'LEVIAPAY: Arbeitsort, Umfang oder Bewerbung nicht bestätigt');
    return {...job,title:'Growth Marketing – Akquise und Lifecycle',locations:[{label:'Stuttgart'}],remote_type:'Remote',
      description:tasks(text(j.description))};
  }
  if(row.company==='growsta'){
    requireData(j.hiringOrganization?.name==='Growsta'&&j.jobLocationType==='TELECOMMUTE'&&
      [].concat(j.applicantLocationRequirements).some(l=>l?.['@type']==='Country'&&l.name==='DE')&&
      t.includes('Anstellung Vollzeit Ort Remote (DACH)')&&/<form\b/i.test(html),'Growsta: Remote in Deutschland nicht verifiziert');
    return {...job,title:'Senior SEA Management – Google Ads und Meta Ads',remote_type:'Remote',
      eligible_countries:['DE'],locations:[{country:'DE'}],description:tasks(t.match(/Deine Mission (.+?) Das bringst du mit/)?.[1])};
  }
  requireData(row.company==='wirduzen'&&j.hiringOrganization?.name==='WIRDUZEN.DIGITAL GmbH'&&
    j.jobLocation?.address?.addressLocality==='Gößweinstein'&&j.jobLocation.address.addressCountry==='DE'&&
    row.board.includes('Performance Marketing Manager (w/m/d) Gößweinstein & remote Vollzeit')&&
    t.includes('Gößweinstein & remote Vollzeit Start'),'WIRDUZEN: Position oder Standort prüfen');
  return {...job,title:'Performance Marketing – Industriekunden',locations:[{label:'Gößweinstein',city:'Gößweinstein',country:'DE',region:'Bayern'}],
    description:tasks(text(j.description))};
}

// The public Everlast cards are rendered from JSON on the careers page.
// Check the card and the matching employer page. The registered address in
// Biberach and the optional Ulm office are not locations for this remote job.
async function everlast(s,client,body,robots){
  const cards=body.replaceAll('\\"','"');
  requireData(body.includes('</html>')&&/Karriere bei Everlast Consulting/.test(body)&&
    cards.includes('"location":"Remote"')&&cards.includes('"tags":['),'Everlast: Stellenliste unvollständig');
  const id='1506500',path='performance-marketer-v2',url=new URL('/'+path,s.board_url).href;
  const exists=cards.includes('"slug":"'+path+'"');
  if(!exists)requireData(!cards.includes('"title":"Performance Marketing Manager"'),'Everlast: Prüfpfad geändert');
  const active=cards.includes('"title":"Performance Marketing Manager","slug":"'+path+'","type":"Vollzeit","location":"Remote"');
  requireData(!exists||active,'Everlast: Zeit oder Ort geändert');
  return collect(s,client,robots,active?[{id,url}]:[],(_,html)=>{
    const detail=html.replaceAll('\\"','"');
    requireData(html.includes('</html>')&&/<title>Performance Marketing Manager \(m\/w\/d\) \| 100 % Remote \| Vollzeit<\/title>/i.test(html)&&
      detail.includes('"slug":"'+path+'","personioPositionIds":[1506500]')&&
      detail.includes('"tags":["Meta Ads","Google Ads","Performance"]')&&detail.includes('JETZT BEWERBEN'),
      'Everlast: Stellenkennung oder Bewerbungsweg geändert');
    return {id,url,title:'Performance Marketing – Meta Ads und Google Ads',
      employment_type:'Vollzeit',remote_type:'Remote',locations:[{label:'Remote'}]};
  },active?1:0,1);
}

// The role and application live inside the employer's current jobs list.
function mobyDigg(s,body){
  const blocks=[...body.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/gi)].map(m=>m[1]);
  const title='Senior B2B Performance Marketing Manager',t=visible(body);
  requireData(body.includes('</html>')&&blocks.length&&t.includes('Moby Digg'),'Moby Digg: Stellenliste unvollständig');
  const matches=blocks.filter(b=>visible(b).includes(title));
  if(!matches.length&&!t.includes(title))return {jobs:[],raw_count:blocks.length,status:'complete'};
  const role=visible(matches[0]||'');
  requireData(matches.length===1&&role.includes('Vollzeit (40 Std./Woche) · München')&&
    matches[0].includes('href="mailto:job@mobydigg.de"')&&role.includes('LinkedIn')&&role.includes('Meta-Ads'),
    'Moby Digg: konkrete Stelle oder Arbeitszeit nicht bestätigt');
  const job={id:'b2b',url:s.board_url,employment_type:'Vollzeit',locations:[{label:'München'}],
    title:'Senior Performance Marketing – B2B-Kampagnen',description:tasks(role.match(/Deine Aufgaben (.+?) Dein Profil/)?.[1])};
  return {jobs:[job],raw_count:blocks.length,status:'complete'};
}

export async function fetchSouthAcquisition(s,client,{body},robots){
  if(s.id==='moby-digg-direct')return mobyDigg(s,body);
  if(s.company_id==='everlast-consulting')return everlast(s,client,body,robots);
  const conf=Object.hasOwn(boards,s.company_id)&&boards[s.company_id];
  const board=visible(body);
  requireData(conf&&body.includes('</html>')&&conf.marker.test(board),'Karriereliste unvollständig');
  const links=new Set([...body.matchAll(/<a\b[^>]*\shref=["']([^"']+)["']/gi)].map(m=>new URL(m[1],s.board_url).href));
  // HÜBNER-LEE also links the detail from global navigation.
  if(s.company_id==='huebner-lee'&&!board.includes('Aktuelle Stellenausschreibung: Digital Marketing Manager'))
    links.clear();
  const rows=[];
  for(const [id,path,titlePattern] of conf.roles){
    const url=new URL(path,s.board_url).href;
    if(links.has(url))rows.push({id,url,titlePattern,company:s.company_id,board});
    else requireData(!titlePattern.test(board),'Stellenlink geändert');
  }
  return collect(s,client,robots,rows,parse,rows.length,2);
}
