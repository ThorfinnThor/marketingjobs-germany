import { plain, keyText } from './safe.js';
import { skillCatalog } from './skills.js';

export const categories = [
  ['performance-marketing','Performance Marketing', /performance[ -]?marketing|customer acquisition\s*(?:&|and)\s*performance/i, true],
  ['growth-marketing','Growth Marketing', /growth[ -]?(marketing|marketer)|\bgrowth\s*&\s*AI Marketing\b|wachstumsmarketing/i, true],
  ['paid-search','Paid Search / SEA / PPC', /paid search|\bSEA\b|\bPPC\b|google ads|microsoft (?:ads|advertising)|bing ads|search engine advertising|suchmaschinenwerbung/i, true],
  ['paid-social','Paid Social', /paid social|social media ads|social media advertising manager|meta ads|facebook ads|tiktok ads/i, true],
  ['paid-media','Paid Media / Media Buying', /paid media|\bpaid marketing\b|media buy(?:ing|er)|retail media|marketplace advertising|amazon advertising|paid advertising|programmatic (?:advertising|campaign|trading|manager|consultant)/i, true],
  ['user-acquisition','User Acquisition', /user acquisition/i, true],
  ['crm-lifecycle','CRM / Lifecycle / Retention', /\bCRM\b|lifecycle|retention marketing/i, false],
  ['email-automation','E-Mail / Marketing Automation', /e[ -]?mail(?:\s*&\s*push)?[ -]?marketing|marketing(?: operations\s*[&/]\s*|[ -])automation/i, false],
  ['cro-experimentation','CRO / Experimentation', /conversion[ -]?(?:rate[ -]?)?optimi(?:[sz]|er)|\bCRO\b|marketing experimentation/i, false],
  ['demand-generation','Demand Generation', /demand gen(?:eration)?/i, false],
  ['analytics-tracking','Marketing Analytics / Tracking', /marketing (?:data )?analy(?:tics|st)|marketing[ -]?tracking|marketing.{0,18}data\s*[&/]\s*analytics|web[ -]?analy(?:tics|st)/i, false],
  ['seo-organic','SEO / Organic Growth', /\bSEO\b|organic growth|suchmaschinenoptimierung/i, false],
  ['affiliate-partnerships','Affiliate / Partnership Marketing', /affiliate|partnerships? marketing|partnerships?\s*[&/]\s*influencer marketing/i, false],
  ['digital-marketing','Digital / Product Marketing', /(?:online|digital|product|produkt)[ -]?(?:marketing|marketer)|e[ -]?commerce[ -]marketing/i, false],
  ['brand-marketing','Brand / Markenmarketing', /brand[ -]?(?:marketing|manager|management|strateg|communication|partnerships?)|marken(?:marketing|manager|management|strategie)/i, false, true],
  ['content-marketing','Content Marketing', /content[ -]?(?:marketing|manager|management|strateg|creator|erstellung|optimierung)|content writer/i, false, true],
  ['social-media-marketing','Social Media / Community Marketing', /social[ -]?media|social[ -]?strategy|social[ -]?marketing|social[ -]?commerce|community[ -]?marketing/i, false, true],
  ['influencer-marketing','Influencer / Creator Marketing', /influencer[ -]?(?:marketing|manager|management|expert)|influencer\s*(?:und|&)\s*creator[ -]?management|creator[ -]?marketing/i, false, true],
  ['media-campaign-strategy','Mediaplanung / Kampagnenstrategie', /media(?:[ -]| & client )?(?:plann|consult|strateg|management|manager|investment)|mediaplan|mediastrateg|kampagnenmanage|campaign (?:manage|operations)/i, false, true],
  ['marketing-management','Marketing Management / Strategie', /\bmarketing\b|\bCMO\b|chief marketing officer/i, false, true]
].map(([id,label,pattern,core,broader=false]) => ({id,label,pattern,core,broader}));

export function roleTasks(description) {
  const text = plain(description);
  const start = /(?:your (?:responsibilities|tasks?\b|mission|role)|what you(?:'|’)ll do|what you will do|the role|deine? (?:aufgaben?|rolle|mission|job\b)|in dieser rolle wirst du|in this role,? you will|ihre aufgaben|in folgenden Aufgabenbereichen:|das erwartet dich|aufgaben\s*:|was dich (?:bei uns )?erwartet|was zu tun ist|was erwartet dich bei uns|was du bei uns machst|wo du mit anpacken)/i.exec(text);
  const heading = start||/(?:^|\n)\s*(?:Aufgaben|(?:Key )?Responsibilities|(?:Dein )?Aufgabenbereich|Deine Tätigkeiten|Das sind deine Aufgaben|So sieht dein Aufgabenbereich aus|Was du machst|Was du bewegst|Was du tust)\s*:?\s*(?=\n|$)/i.exec(text);
  if(!heading)return '';
  const rest = text.slice(heading.index + heading[0].length);
  const end = /(?:about us|über uns|was wir bieten|what we offer|dein profil|darum (?:du|wir)|was benötigst du|what you need|was wir von dir erwarten|das erwarten wir von dir|was du mitbringen solltest|was solltest du mitbringen|was du mitbringst|das bringst du mit|what you bring|what you(?:'|’)ll bring|about you|your profile|your qualifications|\n\s*qualifications\s*:?(?=\s*\n)|benefits|about the company)/i.exec(rest);
  return rest.slice(0, end?.index ?? 6500).split(/\n\s*Voraussetzungen\s*:?\s*(?=\n|$)/i)[0];
}

export function classify(title, description = '') {
  const t = plain(title), tasks = roleTasks(description), reasons = [];
  // CRM in an ERP implementation title can mean software configuration.
  if(/\bCRM\b/i.test(t)&&/\b(?:SAP|S\/4HANA)\b/i.test(t)&&/consultant|berater/i.test(t)&&
      !/campaign|kampagn|marketing|lifecycle|retention/i.test(t))
    return {decision:'review',category:null,confidence:0.3,reasons:['SAP-Beratung mit CRM-Bezug, Marketingverantwortung unklar'],version:'marketing-de-en-v5'};
  if(/\bCMO\b/i.test(t)&&/contract manufactur|auftragsfertig/i.test(t))return {decision:'reject',category:null,confidence:0.99,reasons:['CMO bezeichnet hier Contract Manufacturing, keine Marketingrolle'],version:'marketing-de-en-v5'};
  if(/initiativbewerbung|speculative application|open application|talent\s*(?:pool|community)|future (?:talent|opportunities)/i.test(t))return {decision:'reject',category:null,confidence:0.99,reasons:['Talentpool/Initiativbewerbung ohne konkrete offene Stelle'],version:'marketing-de-en-v5'};
  const excluded = /\b(?:software|backend|frontend|full[ -]?stack|performance|growth)\s+(?:engineer|developer)|\b(?:sales|vertrieb(?:smitarbeiter(?:in)?|sberater(?:in)?|ler(?:in)?)?|recruit(?:er|ing)|talent acquisition|public relations|event manager|people.{0,5}culture|HR.{0,5}office)\b/i;
  const strong = categories.filter(c => c.core && c.pattern.test(t));
  // Mixed sales titles need direct ownership of multiple marketing channels.
  const mixedGrowth=/growth marketing, social media & sales/i.test(t)&&/leadgenerierung/i.test(tasks)&&
    /online.kampagnen/i.test(tasks)&&/instagram/i.test(tasks)&&/mailings/i.test(tasks)&&/\bCRM\b/i.test(tasks);
  const marketingSupportLead=/sales support\s*&\s*marketingkommunikation/i.test(t)&&/lead nurtur/i.test(tasks)&&/eigenverantwortlich/i.test(tasks)&&/CRM/i.test(tasks)&&/erfolgsmessung.*kampagnen/i.test(tasks);
  const campaignProject=/projektmanager\s*\/\s*projektassistenz/i.test(t)&&/Betreuung von SEO\s*\/\s*SEA Kampagnen/i.test(tasks)&&/Betreuung\s*\/\s*Beratung von Social-Media-Themen/i.test(tasks);
  if (excluded.test(t)&&!marketingSupportLead&&!mixedGrowth || /\b(?:engineer|developer|entwickler|product manager|decision scientist|data scientist|business development|new business|account executive|customer success|finance|financial|accounting|procurement|sourcing|FP&A|commercial media|IT inhouse|ERP|system administrator)\b/i.test(t)) return { decision:'reject', category:null, confidence:0.99, reasons:['Ausgeschlossene Rollenfamilie im Titel'], version:'marketing-de-en-v5' };
  const titleHits = categories.filter(c => c.pattern.test(t) && (c.id!=='crm-lifecycle'||/\bCRM\b|(?:customer|user|marketing|email) lifecycle|lifecycle marketing|retention marketing/i.test(t)));
  if(/\bhead of content\b/i.test(t)&&/Content-Strategie für alle unsere Brands/i.test(tasks)&&
      /Performance aller Kanäle/i.test(tasks)&&/Reichweite, Engagement und Anfragen/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='content-marketing'));
  if(/\bcontent\s*&\s*pr\b/i.test(t)&&/social media/i.test(tasks)&&/newsletter/i.test(tasks)&&/website/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='content-marketing'));
  if(/\bVP Growth\b/i.test(t)&&/performance marketing/i.test(tasks)&&/affiliate/i.test(tasks)&&/\bCRM\b/i.test(tasks)&&/lifecycle/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='growth-marketing'));
  if(/\bgrowth community lead\b/i.test(t)&&/design nurture programs/i.test(tasks)&&/qualified leads/i.test(tasks)&&/attribution/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='demand-generation'));
  if(/e-commerce content expert/i.test(t)&&/amazon brand store/i.test(tasks)&&/a\/b-tests/i.test(tasks)&&/KPIs/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='cro-experimentation'));
  if(/A\/B-Tests im Webshop/i.test(t)&&/A\/B Testing/i.test(tasks)&&/E-Commerce/i.test(tasks)&&/Auswertung/i.test(tasks)&&/Landingpages/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='cro-experimentation'));
  if(/content (?:creative|lead)\b/i.test(t)&&/social media/i.test(tasks)&&/kampagnen|campaigns/i.test(tasks)&&/Instagram|YouTube/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='content-marketing'));
  const editorialPerformance=/Redaktionspl[aä]n/i.test(tasks)&&/Auswertung der Performance/i.test(tasks)&&/social media/i.test(tasks);
  if(/\bdigital growth\b/i.test(t)&&/\bSEA\b/i.test(tasks)&&/paid social/i.test(tasks)&&/acquisition channels/i.test(tasks)&&/budget/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='growth-marketing'));
  if(/\bbrand lead\b/i.test(t)&&/brand and launch plans/i.test(tasks)&&/budget/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='brand-marketing'));
  if(/\bstudent marketeer\b/i.test(t)&&/\bcampus\b/i.test(tasks)&&/\bbrand\b/i.test(tasks)&&/campus plan|marketing (?:strategies|plans)/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='brand-marketing'));
  if(/\badobe journey optimizer lead\b/i.test(t)&&/customer engagement/i.test(tasks)&&/personali[sz]ation/i.test(tasks)&&/omnichannel/i.test(tasks)&&/customer journey/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='crm-lifecycle'));
  if(/\bsocial content producer\b/i.test(t)&&/social.media/i.test(tasks)&&/performance.agentur/i.test(tasks)&&
      /\bCTR\b/i.test(tasks)&&/conversion/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='content-marketing'));
  if(/\bcontent creation\b/i.test(t)&&(editorialPerformance||/\bbrands?\b/i.test(tasks)&&/social|tiktok|instagram/i.test(tasks)))
    titleHits.push(categories.find(c=>c.id==='content-marketing'));
  if(/\bpartnership management\b/i.test(t)&&/brand knowledge & activation/i.test(t)&&
     /sponsoring/i.test(tasks)&&/markenkampagnen/i.test(tasks)&&/aktivierung/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='brand-marketing'));
  const taskHits = categories.filter(c => c.pattern.test(tasks) && (c.id!=='crm-lifecycle'||/\bCRM\b|(?:customer|user|marketing|email) lifecycle|lifecycle marketing|retention marketing/i.test(tasks)));
  // A channel owner may be titled Growth Strategist without the word marketing.
  if(/\bgrowth strategist\b/i.test(t)&&/acquisition channels/i.test(tasks)&&/\bROAS\b/i.test(tasks)&&/budgets?/i.test(tasks))
    taskHits.unshift(categories.find(c=>c.id==='user-acquisition'));
  const commerce=/\be[ -]?commerce\b/i.test(t)&&/\b(?:manager|specialist|lead|head)\b/i.test(t);
  if(/^Praxissemester im Bereich E-Commerce$/i.test(t)&&/\bSEO\b/i.test(tasks)&&
      /Content-Marketing[ -]Kampagnen/i.test(tasks)&&/Social Media/i.test(tasks))
    titleHits.unshift(categories.find(c=>c.id==='content-marketing'));
  if(commerce&&/\bA\s*\/\s*B[ -]*Tests?\b/i.test(tasks)&&/\bCR\b|conversion[ -]?rate/i.test(tasks)&&!taskHits.some(c=>c.id==='cro-experimentation'))taskHits.push(categories.find(c=>c.id==='cro-experimentation'));
  const commerceMarketing=commerce&&taskHits.some(c=>['seo-organic','cro-experimentation','email-automation','analytics-tracking','paid-search','paid-social','performance-marketing'].includes(c.id));
  const creative=/graphic designer|grafikdesign|creative designer|art director|video editor|videograf|performance designer|creative strategist|performance creative|content creator/i.test(t);
  if(/praktikum.*marketing.*grafikdesign/i.test(t)&&/zielgruppenorientiert.*Akquise/i.test(tasks)&&
     /Newsletter/i.test(tasks)&&/Onlinekampagnen/i.test(tasks)&&/Social-Media-Aktivitäten/i.test(tasks))
    titleHits.unshift(categories.find(c=>c.id==='content-marketing'));
  const coreTask=taskHits.some(c=>c.core);
  const broaderTitle=titleHits.some(c=>c.broader&&c.id!=='marketing-management');
  const adProduction=/operatives marketing/i.test(t)&&/Gestaltung.{0,65}Anzeigen/i.test(tasks)&&/Werbemittel/i.test(tasks);
  const digitalAssets=/marketing/i.test(t)&&/(?:[Pp]rüf|[Kk]orrigier|[Kk]oordinier).{0,55}Werbemittel/i.test(tasks)&&/(?:digital|Sponsoringaktivit)/i.test(tasks);
  const socialPublishing=/social[ -]media/i.test(t)&&/instagram|tiktok|youtube/i.test(tasks)&&/poste(?:n|st)|veröffentli|publish/i.test(tasks)&&/community|kennzahlen|\bKPIs?\b/i.test(tasks);
  const launchContent=/content specialist/i.test(t)&&/product launches/i.test(tasks)&&/own channels/i.test(tasks)&&/linkedin|youtube/i.test(tasks);
  if(launchContent)titleHits.push(categories.find(c=>c.id==='content-marketing'));
  const testedAds=/content creator/i.test(t)&&/ad creatives/i.test(tasks)&&/meta ads/i.test(tasks)&&/varianten/i.test(tasks)&&/testen/i.test(tasks);
  const socialProduction=/content creator/i.test(t)&&/social[ -]media/i.test(t)&&/\breels\b/i.test(tasks)&&/\bstories\b/i.test(tasks)&&/konzipier/i.test(tasks)&&/schneiden/i.test(tasks)&&/kanal/i.test(tasks);
  const marketingTask=socialProduction||testedAds||adProduction||digitalAssets||socialPublishing||launchContent||/marketing|kampagn|campaign|\bSEO\b|social.media|brand|marken|Gesicht unserer Marke|zielgruppen|lead.gener|newsletter|landing.?page|mediaplan|mediastrateg|werbewirk/i.test(tasks);
  if(/\bsocial strategist\b/i.test(t)&&/facebook|instagram|tiktok/i.test(tasks)&&/brand voice|social media/i.test(tasks))
    titleHits.push(categories.find(c=>c.id==='social-media-marketing'));
  if(creative&&(!coreTask||!/creatives?|werbemittel|werbeanzeigen|\bads\b|kampagn|campaign|a\s*\/\s*b/i.test(tasks))&&!(broaderTitle&&marketingTask))return {decision:'reject',category:null,confidence:0.95,reasons:['Kreativrolle ohne belegte Marketing-Aufgabe'],version:'marketing-de-en-v5'};
  const taskProvenConsulting=/client service|consultant.*(?:strategy|transformation|insights)/i.test(t)&&/marketing.?transformation|marketing.?strateg|mediastrateg|mediaplan|werbekampagn|marketing.{0,30}studien/i.test(tasks);
  const taskProvenPaidProject=/\bpaid\s*&\s*(?:projektmanager|project manager)\b/i.test(t)&&/performance.kampagn|paid[ -](?:social|media)|werbekampagn/i.test(tasks);
  if(taskProvenPaidProject&&!taskHits.some(c=>c.core))taskHits.unshift(categories.find(c=>c.id==='paid-media'));
  const taskProvenDigitalAnalyst=/\bdigital analyst\b/i.test(t)&&/e[ -]?commerce/i.test(t)&&/customer journey|conversion|a\s*\/\s*b[ -]?tests/i.test(tasks)&&/marketing|retail media|web[ -]?analy/i.test(tasks);
  const taskProvenLoyalty=/\bloyalty\b/i.test(t)&&/aktivier|loyalisier|segmentier|customer journey|personalisier|\bCRM\b/i.test(tasks);
  if(taskProvenLoyalty&&!taskHits.some(c=>c.id==='crm-lifecycle'))taskHits.push(categories.find(c=>c.id==='crm-lifecycle'));
  const marketingTitle = creative&&coreTask||taskProvenConsulting||taskProvenPaidProject||taskProvenDigitalAnalyst||taskProvenLoyalty||marketingTask&&/social.*(?:project manager|strategy|planning)/i.test(t)||/marketing|marketer|\bSEA\b|\bSEO\b|\bPPC\b|paid (?:social|media|search)|media buy|(?:digital )?media (?:plann|consult|strateg|manager|investment)|mediaplan|user acquisition|demand gen|\bCRM\b|lifecycle|conversion rate|social media|(?:performance|growth) (?:manager|lead|director|strateg)|(?:head|director) (?:of )?(?:performance|growth)/i.test(t);
  let match = marketingSupportLead||campaignProject?categories.find(c=>c.id==='marketing-management'):titleHits.find(c => c.core) || titleHits[0];
  if (match) reasons.push(campaignProject?'Aufgaben: eigene SEO/SEA-Kampagnenbetreuung in gemischter Projektrolle':`Titel: ${match.label}`);
  if (!match && (marketingTitle||commerceMarketing) && taskHits.length) { match = taskHits[0]; reasons.push(`Aufgabenabschnitt: ${match.label}`); }
  if(!match&&marketingTitle&&/kampagn|campaign|funnel|budget|conversion/i.test(tasks)) {
    const channel=/google ads|microsoft (?:ads|advertising)|bing ads/i.test(tasks)?'paid-search':/meta ads|facebook ads|tiktok ads/i.test(tasks)?'paid-social':null;
    if(channel){match=categories.find(c=>c.id===channel);reasons.push(`Konkrete Kampagnenaufgabe: ${match.label}`);}
  }
  if (!match) return { decision:taskHits.length ? 'review':'reject', category:null, confidence:taskHits.length ? 0.45:0.1, reasons:['Kein belastbarer Marketing-Rollenbezug im Titel'], version:'marketing-de-en-v5' };
  const general = match.id === 'digital-marketing';
  if(match.broader){
    const clear=/brand[ -]?marketing|content[ -]?marketing|social[ -]?media[ -]?(?:marketing|manager|management|director|strateg)|(?:director|head|lead) (?:of )?social media|influencer[ -]?(?:marketing|manager|expert)|community[ -]?marketing|chief marketing officer|\bCMO\b|marketing[ -]?(?:manager|lead|director|specialist|spezialist)|(?:head|director) of marketing/i.test(t);
    if(!clear&&!marketingTask)return {decision:'review',category:match.id,confidence:0.6,reasons:[...reasons,'Weitere Marketingrolle: konkrete Marketing-Aufgabe noch prüfen'],version:'marketing-de-en-v5'};
  }
  if (general && !/kampagn|campaign|ads\b|werbeanzeigen|funnel|conversion|lead gener|marketing[ -]strateg|go.to.market|positionierung|positioning|(?:customer|user) acquisition|suchmaschinenmarketing|suchmaschinenoptimierung|\bSEO\b|\bSEM\b|keywordanalyse|webanalyse|web[ -]?analytics\b/i.test(tasks)) return {decision:'review', category:match.id, confidence:0.6, reasons:[...reasons,'Allgemeines Marketing: konkrete Aufgabe noch prüfen'],version:'marketing-de-en-v5'};
  if (/communications|kommunikation/i.test(t) && !match.broader && !strong.length && !taskHits.some(c=>c.core)) return {decision:'reject',category:null,confidence:0.95,reasons:['Kommunikationsrolle ohne belegte Marketing-Aufgabe'],version:'marketing-de-en-v5'};
  return {decision:'publish', category:match.id, confidence:strong.length ? 0.97 : titleHits.length ? 0.9 : 0.83, reasons, version:'marketing-de-en-v5'};
}

export function extractSkills(title, description) {
  const text=plain(description),start=/(?:dein profil|deine qualifikationen|was wir von dir erwarten|das erwarten wir von dir|was du mitbringen solltest|was solltest du mitbringen|was du mitbringst|das bringst du mit|your (?:profile|qualifications|skills)|what you bring|what you(?:'|’)ll bring|about you)/i.exec(text);
  const rest=start?text.slice(start.index+start[0].length):'';
  const end=/(?:about us|über uns|was wir bieten|what we offer|benefits|about the company)/i.exec(rest);
  const evidenceText = `${plain(title)}\n${roleTasks(description)}\n${rest.slice(0,end?.index??4500)}`;
  return skillCatalog.flatMap(({label:tag,pattern}) => {
    // GTM also means go-to-market. A GTM lead/strategy is not evidence of
    // Google Tag Manager; explicit tool names elsewhere still qualify.
    const scoped=tag==='GTM'?evidenceText.replace(/\bGTM(?:\s+|-)(?:lead|leader|strategy|strategies|strategie|strategien|entscheidungen|decisions|team|motion|plan|function)\b/gi,'').replace(/\bgo[ -]to[ -]market\s*\(GTM\)/gi,''):evidenceText;
    const hit = pattern.exec(scoped); return hit ? [{tag,evidence:hit[0]}] : [];
  });
}
export function shouldFetchMarketingDetail(title) {
  if(/^Praktikant(?:in)? Content Creation\b/i.test(title))return true;
  if(/sales support\s*&\s*marketingkommunikation/i.test(title))return true;
  const result=classify(title);
  if(result.decision!=='reject')return true;
  if(result.reasons.some(r=>/Ausgeschlossene|Talentpool/.test(r)))return false;
  return /marketing|marketer|\bCRM\b|\bloyalty\b|social media|social commerce|content\s*&\s*pr\b|content[ -]?(?:erstellung|optimierung)|digital analyst.*e[ -]?commerce|e[ -]?commerce.*(?:manager|specialist)|paid (?:social|media|search)|paid\s*&\s*(?:projektmanager|project manager)|performance (?:creative|designer|strateg)|creative strategist|(?:digital )?media (?:plann|consult|strateg|manager|investment)|mediaplan|campaign manage|kampagnenmanage|media & client|social.*(?:project manager|strategy|planning)|client service|consultant.*(?:strategy|transformation|insights)|conversion|growth (?:manager|lead)/i.test(title);
}
export function seniority(title) {
  const t = keyText(title);
  if(/\bjunior\b/.test(t)&&/\bsenior\b/.test(t))return null;
  if (/werkstudent|working student|studentische/.test(t)) return 'Werkstudent';
  if (/praktik|praxissemester|internship|\bintern\b/.test(t)) return 'Praktikum';
  if (/trainee/.test(t)) return 'Trainee';
  if (/junior|\bjr\b/.test(t)) return 'Junior';
  if (/head of|director|vice president|\bvp\b|leitung/.test(t)) return 'Leitung';
  if (/senior|\bsr\b/.test(t)) return 'Senior';
  if (/\blead\b/.test(t)) return 'Lead';
  return null;
}
