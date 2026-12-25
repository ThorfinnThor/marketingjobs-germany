// Shared, evidence-based vocabulary for ingestion, the search UI and aliases.
// Query aliases improve discovery; they never add skills to a job.
export const skillGroups = ['Werbung & Kanäle','Analyse & Optimierung','CRM & Werkzeuge','Strategie & Zusammenarbeit'];
export const skillCatalog = [
  ['Newsletter',0,/\bnewsletters?\b|newsletter(?:versand|erstellung|kampagn|marketing|planung)/i,[]],
  ['Reels',0,/\b(?:instagram[ -])?reels\b/i,['Instagram Reels']],
  ['Videoschnitt',2,/\bvideoschnitt\b|video[ -]editing|video- und schnittprogrammen|(?:film|video)[ -]und[ -]schnitt/i,['Video Editing']],
  ['Adobe Creative Cloud',2,/\badobe (?:cc|creative cloud)\b/i,['Adobe CC']],
  ['Photoshop',2,/\b(?:adobe )?photoshop\b/i,['Adobe Photoshop']],
  ['InDesign',2,/\b(?:adobe )?indesign\b/i,['Adobe InDesign']],
  ['Illustrator',2,/\bAdobe Illustrator\b|\b(?:Photoshop|InDesign),? (?:und |& )?Illustrator\b/i,['Adobe Illustrator']],
  ['Google Ads',0,/\bgoogle[ -]ads\b|\b(?:google )?adwords\b/i,['AdWords','Google AdWords']],
  ['Microsoft Ads',0,/microsoft (?:ads|advertising)|bing ads/i,['Bing Ads','Microsoft Advertising']],
  ['Meta Ads',0,/meta ads|facebook ads|meta advertising|meta[- ]werbeanzeigenmanager|facebook[- ]werbeanzeigen/i,['Facebook Ads','Meta Advertising']],
  ['TikTok Ads',0,/tiktok[ -]ads|tiktok advertising/i,['TikTok Advertising']],
  ['LinkedIn Ads',0,/linkedin ads|linkedin advertising|linkedin[- ]werbeanzeigen|linkedin-\s*\/\s*facebook[- ]werbeanzeigen/i,['LinkedIn Advertising']],
  ['Amazon Ads',0,/amazon (?:ads|advertising|ppc)|sponsored (?:products|brands)/i,['Amazon PPC','Amazon Advertising']],
  ['SEA / Paid Search',0,/\bSEA\b|paid search|search engine advertising|suchmaschinenwerbung/i,['SEA','Paid Search','Suchmaschinenwerbung']],
  ['Paid Social',0,/paid social|social media advertising|social[ -]ads/i,['Social Ads']],
  ['SEO',0,/\bSEO\b|search engine optimi[sz]ation|suchmaschinenoptimierung/i,['Suchmaschinenoptimierung','Search Engine Optimization']],
  ['Programmatic Advertising',0,/programmatic (?:advertising|buying|campaigns?)|programmatische werbung|\bDV360\b|display\s*&\s*video 360/i,['Programmatic','DV360']],
  ['Affiliate Marketing',0,/affiliate[ -]?marketing|affiliate[ -]?(?:kampagn|campaign|program|partner)/i,['Affiliate']],
  ['E-Mail-Marketing',0,/e[ -]?mail[ -]?marketing|email campaigns|e[ -]?mail[ -]?kampagnen/i,['Email Marketing','E-Mail Marketing']],
  ['GA4',1,/\bGA4\b|google analytics 4/i,['Google Analytics 4']],
  ['Google Analytics',1,/google analytics(?!\s*4)|\bGA360\b/i,['GA360']],
  ['GTM',1,/\bGTM\b|google tag manager/i,['Google Tag Manager']],
  ['Looker Studio',1,/looker studio|google data studio/i,['Google Data Studio']],
  ['SQL',1,/\bSQL\b/i,[]],
  ['Excel',1,/\b(?:microsoft )?excel\b/i,['Microsoft Excel']],
  ['Power BI',1,/\bpower\s*bi\b/i,['PowerBI']],
  ['Tableau',1,/\btableau\b/i,[]],
  ['A/B-Testing',1,/a\s*\/\s*b[ -]?(?:test|testing)|split[ -]?test/i,['A/B Testing','AB Testing','Split Testing','Split Tests']],
  ['Conversion-Optimierung',1,/conversion[ -]?(?:rate[ -]?)?optimi(?:[sz]|er)|\bCRO\b/i,['CRO','Conversion Rate Optimization','Conversion Optimierung']],
  ['Attribution',1,/\battribution\b|attributionsmodell/i,['Attributionsmodell']],
  ['CAC',1,/\bCAC\b|customer acquisition cost/i,['Customer Acquisition Cost']],
  ['ROAS',1,/\bROAS\b|return on ad spend/i,['Return on Ad Spend']],
  ['LTV',1,/\bLTV\b|(?:customer )?lifetime value/i,['Lifetime Value','Customer Lifetime Value']],
  ['Funnel-Analyse',1,/funnel[ -]?(?:analys|analysis|analy[sz]e|optim)|analys\w*\s+(?:\w+\s+){0,3}funnels?/i,['Funnel Analysis','Funnel Analyse']],
  ['Reporting',1,/\breporting\b|reports erstellen|create (?:performance )?reports|berichtswesen/i,['Berichtswesen']],
  ['Tracking',1,/\b(?:conversion[ -]?)?tracking\b|trackingsetup|tracking[ -]setup/i,['Conversion Tracking']],
  ['HubSpot',2,/\bhubspot\b/i,[]],
  ['Salesforce',2,/\bsalesforce\b/i,[]],
  ['Braze',2,/\bbraze\b/i,[]],
  ['Klaviyo',2,/\bklaviyo\b/i,[]],
  ['Mailchimp',2,/\bmailchimp\b/i,[]],
  ['ActiveCampaign',2,/\bactivecampaign\b/i,[]],
  ['Shopify',2,/\bshopify\b/i,[]],
  ['WordPress',2,/\bwordpress\b/i,[]],
  ['Semrush',2,/\bsemrush\b/i,[]],
  ['Ahrefs',2,/\bahrefs\b/i,[]],
  ['SISTRIX',2,/\bsistrix\b/i,[]],
  ['CRM',2,/\bCRM\b|customer relationship management/i,['Customer Relationship Management']],
  ['Marketing Automation',2,/marketing[ -]?automation|marketingautomatisierung/i,['Marketingautomatisierung']],
  ['Budgetsteuerung',3,/budget(?:planung|steuerung|verantwortung|optimierung)|budget[ -]?(?:management|allocation|planning|optimization)|(?:manage|verwaltest|steuerst)\w*\s+(?:\w+\s+){0,3}budgets?/i,['Budget Management','Budgetplanung']],
  ['Kampagnenmanagement',3,/kampagnen(?:management|steuerung|planung|optimierung)|campaign[ -]?(?:management|planning|optimization)|(?:manage|steuern|steuerst)\w*\s+(?:\w+\s+){0,3}(?:campaigns|kampagnen)/i,['Campaign Management','Kampagnensteuerung']],
  ['Marketingstrategie',3,/marketing[ -]?strateg(?:y|ies|ie)|go[ -]to[ -]market[ -]?strateg/i,['Marketing Strategy','Go to Market Strategy']],
  ['Leadgenerierung',3,/lead[ -]?(?:generation|generierung|generieren)|generat\w*\s+(?:qualified )?leads/i,['Lead Generation']],
  ['Zielgruppensegmentierung',3,/(?:audience|customer)[ -]?segmentation|zielgruppen(?:segmentierung|analyse)|kundensegmentierung/i,['Audience Segmentation','Customer Segmentation']],
  ['Projektmanagement',3,/\bprojektmanagement\b|project management/i,['Project Management']],
  ['Stakeholder Management',3,/stakeholder[ -]?management|manage\w*\s+(?:internal |external )?stakeholders/i,[]],
  ['Teamführung',3,/teamführung|führungserfahrung|personalverantwortung|team leadership|people management|(?:lead|führst)\s+(?:a |ein |das )?(?:marketing[ -]?)?team/i,['Team Leadership','People Management']]
].map(([label,group,pattern,aliases])=>({label,group:skillGroups[group],pattern,aliases}));

export const fold = value => String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLowerCase();
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// Longest phrases first prevents "Google Analytics" consuming "Google Analytics 4".
const queryAliases=skillCatalog.flatMap(skill=>[skill.label,...skill.aliases].map(alias=>({skill:skill.label,alias:fold(alias)}))).sort((a,b)=>b.alias.length-a.alias.length);
export function queryUnits(query) {
  let rest=fold(query);const skills=new Set();
  for(const {skill,alias} of queryAliases){
    const pattern=new RegExp(`(^|[^a-z0-9])${escaped(alias)}(?=$|[^a-z0-9])`,'g');
    rest=rest.replace(pattern,(_,prefix)=>{skills.add(skill);return prefix+' ';});
  }
  return {skills:[...skills],terms:rest.trim().split(/\s+/).filter(Boolean)};
}
