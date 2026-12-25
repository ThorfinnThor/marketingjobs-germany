import {collect,expiry,posting,requireData,text} from './corporate.js';

// Small first-party lists with stable, individually reviewed job paths. Only
// follow a path if the CURRENT careers page still advertises that exact link.
const boards={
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

function parse(row,html){
  const t=visible(html),heading=text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
  requireData(html.includes('</html>')&&row.titlePattern.test(heading),'Rolle auf Arbeitgeberseite geändert');
  if(/Stelle (?:ist |wurde )?(?:bereits )?(?:vergeben|besetzt)|nicht mehr ausgeschrieben|keine Bewerbungen mehr/i.test(t))return {closed:true};
  requireData(/Jetzt bewerben/i.test(t),'Bewerbungsoption fehlt');
  const job={id:row.id,url:row.url,employment_type:'Vollzeit'};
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

export async function fetchSouthAcquisition(s,client,{body},robots){
  if(s.company_id==='everlast-consulting')return everlast(s,client,body,robots);
  const conf=Object.hasOwn(boards,s.company_id)&&boards[s.company_id];
  const board=visible(body);
  requireData(conf&&body.includes('</html>')&&conf.marker.test(board),'Karriereliste unvollständig');
  const links=new Set([...body.matchAll(/<a\b[^>]*\shref=["']([^"']+)["']/gi)].map(m=>new URL(m[1],s.board_url).href));
  const rows=[];
  for(const [id,path,titlePattern] of conf.roles){
    const url=new URL(path,s.board_url).href;
    if(links.has(url))rows.push({id,url,titlePattern,company:s.company_id,board});
    else requireData(!titlePattern.test(board),'Stellenlink geändert');
  }
  return collect(s,client,robots,rows,parse,rows.length,2);
}
