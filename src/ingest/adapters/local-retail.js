import{plain,decode,hash}from'../../lib/safe.js';
import{PartialError}from'../http.js';
import{shouldFetchMarketingDetail}from'../../lib/taxonomy.js';
import{reusableDetail}from'../detail-cache.js';
const fail=m=>{throw new PartialError(m);};
const visible=h=>h.replace(/<!--[\s\S]*?-->/g,'');
function link(v,s){if(!v)fail('Lokale Quelle: Link fehlt');const u=new URL(decode(v),s.board_url);if(u.protocol!=='https:'||u.username||u.password||!s.allowed_hosts.includes(u.hostname))fail('Lokale Quelle: fremder Link');return u.href;}
function unique(rows){if(new Set(rows.map(j=>j.id)).size!==rows.length)fail('Lokale Quelle: doppelte Identität');return rows;}
function between(t,a,b){const start=a.exec(t);if(!start)fail('Lokale Quelle: Abschnitt fehlt');const rest=t.slice(start.index+start[0].length),end=b.exec(rest);if(!end||end.index<20)fail('Lokale Quelle: unvollständiger Abschnitt');return rest.slice(0,end.index).trim();}
const base=(id,title,url,s)=>{if(!id||!plain(title))fail('Lokale Quelle: Stellenidentität fehlt');return{id,title:plain(title),url:link(url,s),description:'',date_posted:null};};
export function parseScheelList(html,s){
 if(!html.includes('</html>')||!plain(html).includes('OFFENE STELLEN')||!html.includes('BEWERBE DICH JETZT FÜR EINE DER OFFENEN POSITIONEN'))fail('Betten-Scheel: vollständige Liste fehlt');
 const part=html.slice(html.indexOf('BEWERBE DICH JETZT FÜR EINE DER OFFENEN POSITIONEN'),html.indexOf('DAS SIND DEINE BENEFITS BEI UNS'));
 const anchors=[...part.matchAll(/<a\b([^>]+)>\s*<span class="fusion-button-text">Job ansehen<\/span><\/a>/g)];if(!anchors.length||anchors.length!==(html.match(/>Job ansehen<\/span>/g)||[]).length)fail('Betten-Scheel: abgeschnittene Liste');
 return unique(anchors.map((m,i)=>{const preceding=part.slice(i?anchors[i-1].index+anchors[i-1][0].length:0,m.index),title=[...preceding.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].at(-1)?.[1],url=link(m[1].match(/href="([^"]+)"/)?.[1],s),id=new URL(url).pathname.match(/^\/([a-z0-9-]+)\/$/)?.[1];return base(id,title,url,s);}));
}
export function parseScheelDetail(html,r,s){
 const canonical=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1],title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'').replace(/\s*[–-]\s*Vollzeit in Geislingen$/,'');
 if(!html.includes('</html>')||link(canonical,s)!==r.url||title!==r.title||!plain(html).includes('Direkt zur Bewerbung'))fail('Betten-Scheel: aktuelle Detailidentität fehlt');
 const text=plain(html),tasks=between(text,/Deine Aufgaben/i,/Dein Profil/i),profile=between(text,/Dein Profil/i,/Wir bieten dir/i);
 if(!/Stellenort:\s*Überkinger Str\. 52, 73312 Geislingen/.test(text))fail('Betten-Scheel: konkreter Stellenort fehlt');
 // The careers page names Geislingen an der Steige; the role itself confirms
 // the matching73312 address. Delivery-area links do not establish workplaces.
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:'Geislingen an der Steige',city:'Geislingen an der Steige',region:'Baden-Württemberg',country:'DE'}],employment_type:/Vollzeit in Geislingen/.test(text)?'Vollzeit':null,valid_through:null};
}
export function parseFahrrad(html,s){
 if(!html.includes('</html>')||!html.includes('id="stellenanzeigenAccordion"')||!html.includes('property="og:url" content="'+s.board_url+'"'))fail('Fahrradprofis: vollständige native Liste fehlt');
 const cards=html.split('<div class="sa-item accordion-item">').slice(1);if(!cards.length||cards.length!==(html.match(/<h2 class="accordion-header" id="saHeading\d+">/g)||[]).length)fail('Fahrradprofis: unvollständige Stellenkarten');
 return unique(cards.map(card=>{const id=card.match(/<h2 class="accordion-header" id="(saHeading\d+)">/)?.[1],title=card.match(/<h5 class="mb-0">([\s\S]*?)<\/h5>/)?.[1],r=base(id,title,s.board_url+'#'+id,s);if(!card.includes('aria-labelledby="'+id+'"'))fail('Fahrradprofis: Abschnittsidentität fehlt');if(!shouldFetchMarketingDetail(r.title))return r;
  const heading=card.indexOf('<h2 class="accordion-header"'),badges=plain(card.slice(0,heading)),text=plain(card.slice(heading)),tasks=between(text,/DIE AUFGABEN/i,/DIE FREUDE AUF/i);
  if(!badges.includes('Ravensburg')||!text.includes('Die Fahrradprofis in Ravensburg suchen ab sofort'))fail('Fahrradprofis: konkreter Rollenstandort verändert');
  // Only this card's preceding badges describe its contract. The following
  // student card is part-time and is not this role's employment evidence.
  return{...r,section_id:id,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+between(text,/Die Fahrradprofis in Ravensburg suchen ab sofort/i,/DIE AUFGABEN/i),locations:[{label:'Ravensburg',city:'Ravensburg',country:'DE'}],employment_type:/Voll- oder Teilzeit/.test(badges)?'Vollzeit / Teilzeit':null,valid_through:null};
 }));
}
export function parseUnimessList(input,s){
 const html=visible(input);if(!html.includes('</html>')||!html.includes('id="StelleListe"'))fail('unimess: vollständige Liste fehlt');
 const part=html.slice(html.indexOf('id="StelleListe"')),cards=[...part.matchAll(/<a class="bg-light d-block p-4 p-md-5 mb-1" href="([^"]+-(\d+)\.html)">([\s\S]*?)<\/a>/g)];
 if(!cards.length||cards.length!==(part.match(/<div class="stelle">/g)||[]).length)fail('unimess: abgeschnittene Stellenkarten');
 return unique(cards.map(m=>base(m[2],m[3].match(/<h4[^>]*>([\s\S]*?)<\/h4>/)?.[1],m[1],s)));
}
export function parseUnimessDetail(input,r,s){
 const html=visible(input),title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||''),canonical=html.match(/<meta property="og:url" content="([^"]+)"/)?.[1];
 if(!html.includes('</html>')||title!==r.title||link(canonical,s)!==r.url||!new URL(r.url).pathname.endsWith('-'+r.id+'.html')||!html.includes('id="StelleDetail"')||!html.includes('href="index.php"'))fail('unimess: aktuelle sichtbare Detailidentität fehlt');
 const body=plain(html),teaser=html.match(/<h4[^>]*>(Wir suchen[\s\S]*?)<\/h4>/)?.[1];if(!/Voll-\/Teilzeit, in Ulm\./.test(plain(teaser||'')))fail('unimess: sichtbarer Rollenarbeitsort fehlt');
 const part=plain(html.slice(html.indexOf('id="StelleDetail"'))),tasks=between(part,/Ihre Aufgaben|Was dich bei uns erwartet/i,/Ihr Profil|Was du mitbringst/i),profile=between(part,/Ihr Profil|Was du mitbringst/i,/Das bieten wir/i);
 const j=[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).find(j=>j['@type']==='JobPosting');
 if(!j||plain(j.title)!==r.title)fail('unimess: widersprüchlicher strukturierter Titel');
 let date_posted=j.datePosted||null,valid_through=j.validThrough||null;
 if(date_posted&&valid_through&&Date.parse(valid_through)<Date.parse(date_posted)){
  const review=s.metadata_conflicts?.[r.id];if(!review?.reviewed_at||review.date_posted!==date_posted||review.valid_through!==valid_through||!review.reason)fail('unimess: ungeprüftes widersprüchliches Datumsintervall');
  // Exact inverted schema interval reviewed against the current visible
  // collection, role teaser and application instructions. Neither date is
  // asserted as an original publication/deadline; real coherent deadlines apply.
  date_posted=null;valid_through=null;
 }
 return{...r,description:'Deine Aufgaben:\n'+tasks+'\nDein Profil:\n'+profile,locations:[{label:'Ulm',city:'Ulm',country:'DE'}],date_posted,valid_through,employment_type:'Vollzeit / Teilzeit',remote_type:/Home Office \/ Remote-Arbeiten, an einzelnen Tagen in der Woche nach der Einarbeitung/.test(body)?'Hybrid':null};
}
export async function fetchLocalRetail(s,client,first,robots,previous,now){
 const type=s.detail_template,expected={'scheel-native':['betten-scheel','https://www.betten-scheel.de/karriere/'],'fahrrad-inline':['fahrradprofis','https://www.fahrradprofis.de/Karriere/'],'unimess-native':['unimess','https://www.unimess.de/karriere/index.php']}[type];
 if(!expected||s.company_id!==expected[0]||s.endpoint!==expected[1])fail('Ungeprüfte lokale Arbeitgebervorlage');
 const jobs=type==='scheel-native'?parseScheelList(first.body,s):type==='fahrrad-inline'?parseFahrrad(first.body,s):parseUnimessList(first.body,s),observed_ids=jobs.map(j=>j.id),reused_ids=[],detail_cache={};
 for(let i=0;i<jobs.length;i++){const r=jobs[i];if(r.description||!shouldFetchMarketingDetail(r.title)&&!(type==='unimess-native'&&/Projektmanager.*Projektassistenz/i.test(r.title)))continue;
  if(reusableDetail(previous,r,s.id,now)){reused_ids.push(r.id);detail_cache[r.id]=previous.detail_cache[r.id];continue;}
  await robots(s,r.url);let d;try{d=await client.get(r.url,{hosts:s.allowed_hosts});}catch(e){if(e.message==='HTTP 410'){r.closed=true;continue;}throw e;}
  jobs[i]=type==='scheel-native'?parseScheelDetail(d.body,r,s):parseUnimessDetail(d.body,r,s);detail_cache[r.id]={fingerprint:hash(r),verified_at:now};
 }
 return{status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(j.id)),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
}
