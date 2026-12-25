import {fetchDfa,fetchHensoldt} from './donau-marketing.js';
import {fetchMahle} from './mahle.js';
import {fetchSouthAgency,langenauJobs,alpJobs,karlsruheJobs} from './south-agencies.js';
import {fetchHws} from './hws.js';
import {fetchMercedes} from './mercedes.js';
import {fetchSouthernGroup} from './southern-groups.js';
import {fetchUlmAcquisition} from './ulm-acquisition.js';
import {fetchSouthAcquisition} from './south-acquisition.js';
import {groupWatch} from './group-watch.js';
import {fetchIndustrial} from './industrial-groups.js';
import {fetchFashion} from './fashion-groups.js';
import {fetchAutomotive} from './automotive.js';
import {fetchBosch} from './bosch.js';
import {fetchMediaJobs} from './media-jobs.js';
import {fetchEyes} from './eyes-more.js';
import {fetchInnovationsregion} from './innovationsregion.js';
import {fetchTchibo} from './tchibo.js';
import {fetchRewe} from './rewe.js';
import {fetchSixt} from './sixt.js';
import {fetchMill,fetchVentis} from './donau-careers.js';
import {fetchEsta,fetchIller,fetchAplantis} from './iller-careers.js';
import { parsePersonio } from './personio.js';
import {fetchWatch} from './employer-watch.js';
import { parseAshby } from './ashby.js';
import { parseGreenhouse } from './greenhouse.js';
import { parsePersonioBoard,parsePersonioDetail } from './personio-html.js';
import { parseSmarketerBoard,parseSmarketerDetail } from './smarketer.js';
import { shouldFetchMarketingDetail } from '../../lib/taxonomy.js';
import { parseSoftgardenBoard,parseSoftgardenDetail } from './softgarden.js';
import { parseRecruitee,publicRecruiteeLinks } from './recruitee.js';
import { parseHavasBoard } from './havas.js';
import { fetchArbeitnow } from './arbeitnow.js';
import { fetchVodafone } from './vodafone.js';
import {fetchHirschen} from './hirschen.js';
import {parseUnitedBoard,parseUnitedDetail} from './united-internet.js';
import {hash} from '../../lib/safe.js';
import {reusableDetail} from '../detail-cache.js';
import {fetchNative} from './south-native.js';
import {fetchJobicy} from './jobicy.js';
import {fetchMarketingSearch} from './retail-media-de.js';
import {fetchYubhub} from './yubhub.js';
import {fetchBite} from './bite.js';
import {fetchLocalBite} from './donau-bite.js';
import {fetchRegional} from './regional-native.js';
import {fetchSouthern} from './southern-expansion.js';
import {fetchRexx,rexxBoards} from './rexx-collections.js';
import {fetchRehm} from './rehm.js';
import {fetchUlm,ulmBoards} from './ulm-employers.js';
import {fetchAgency,agencyBoards} from './agency-jobs.js';
import {fetchFischer} from './fischerappelt.js';
import {fetchSouthern as fetchSouthernCareers,southernBoards} from './southern-careers.js';
import {collections,fetchCollection} from './employer-collections.js';
import {fetchEmployer} from './employer-native.js';
import {fetchTrade} from './trade-industry.js';
import {fetchCommerce} from './regional-commerce.js';
import {fetchFalch} from './falch.js';
import {fetchRoma} from './roma.js';
import {fetchLocalRetail} from './local-retail.js';

export async function fetchBoard(source,client,previous={},checkRobots=async()=>{},now=new Date().toISOString()) {
  // This exact employer search is a documented read-only POST. Its corporate
  // provenance is checked on onboarding; don't fetch the home page every day.
  if(source.ats==='regional-commerce'&&source.detail_template==='decathlon-public')return fetchCommerce(source,client,null,checkRobots,previous,now);
  const headers={};
  if(source.ats==='native-approved'&&source.detail_template==='bosch-postings')return fetchBosch(source,client,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='aplantis-positions')return fetchAplantis(source,client,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='schapfenmuehle-posting')return fetchMill(source,client);
  const completeFeed=source.ats==='native-approved'&&['bergzeit-feed','rapunzel-feed','axians-feed','gruma-feed','pfeiffer-feed'].includes(source.detail_template);
  const detailBoard=!completeFeed&&['personio-html','smarketer-html','softgarden','united-internet-html','native-approved','regional-native','bite-public','employer-native','trade-industry','regional-commerce'].includes(source.ats);
  if(!detailBoard&&previous.complete_snapshot && previous.etag) headers['if-none-match']=previous.etag;
  else if(!detailBoard&&previous.complete_snapshot && previous.last_modified) headers['if-modified-since']=previous.last_modified;
  const response=await client.get(source.endpoint,{hosts:source.allowed_hosts,headers});
  if(source.ats==='native-approved'&&source.detail_template==='mercedes-de')return fetchMercedes(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='group-sitemap')return fetchSouthernGroup(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='ulm-acquisition')return fetchUlmAcquisition(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='south-acquisition')return fetchSouthAcquisition(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='group-watch')return groupWatch(source,response.body);
  if(source.ats==='native-approved'&&source.detail_template==='industrial-groups')return fetchIndustrial(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='fashion-groups')return fetchFashion(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&['porsche-de','daimler-truck-de'].includes(source.detail_template))return fetchAutomotive(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='retail-media-de')return fetchMarketingSearch(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='mahle-de')return fetchMahle(source,client,response,checkRobots);
  if(source.ats==='yubhub-api')return fetchYubhub(source,client,response,checkRobots,now,previous.observed_ids);
  if(source.ats==='bite-public'&&source.detail_template==='esta-positions')return fetchEsta(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&['iller-positions','swabia-watch'].includes(source.detail_template))return fetchIller(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='dfa-jobs')return fetchDfa(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='hensoldt-de')return fetchHensoldt(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='agency-south')return fetchSouthAgency(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='hws-careers')return fetchHws(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='media-jobs')return fetchMediaJobs(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='eyes-more')return fetchEyes(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='innovationsregion')return fetchInnovationsregion(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&['langenau-inline','alp-inline','karlsruhe-inline'].includes(source.detail_template)){
    const parse={'alp-inline':alpJobs,'langenau-inline':langenauJobs,'karlsruhe-inline':karlsruheJobs}[source.detail_template];
    const jobs=parse(response.body,source);
    return {status:'complete',jobs,raw_count:jobs.length};
  }
  if(source.ats==='native-approved'&&source.detail_template==='tchibo-list')return fetchTchibo(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='rewe-marketing')return fetchRewe(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='sixt-marketing')return fetchSixt(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&source.detail_template==='ventis-list')return fetchVentis(source,client,response,checkRobots);
  if(source.ats==='native-approved'&&Object.hasOwn(southernBoards,source.detail_template))
    return fetchSouthernCareers(source,client,response,checkRobots,previous,now);
  if(source.ats==='native-approved'&&source.detail_template==='fischerappelt-group')
    return fetchFischer(source,client,response,checkRobots,previous,now);
  if(source.ats==='native-approved'&&Object.hasOwn(agencyBoards,source.detail_template))
    return fetchAgency(source,client,response,checkRobots,previous,now);
  if(source.ats==='native-approved'&&Object.hasOwn(ulmBoards,source.detail_template))
    return fetchUlm(source,client,response,checkRobots,previous,now);
  if(source.ats==='bite-public'&&source.detail_template==='donau-widget')
    return fetchLocalBite(source,client,response,checkRobots,previous,now);
  if(source.ats==='bite-public'&&source.company_id==='rehm')
    return fetchRehm(source,client,response,checkRobots,previous,now);
  if(source.ats==='native-approved'&&Object.hasOwn(rexxBoards,source.detail_template))
    return fetchRexx(source,client,response,checkRobots,previous,now);
  if(source.ats==='native-approved'&&Object.hasOwn(collections,source.detail_template))
    return fetchCollection(source,client,response,checkRobots,previous,now);
  if(source.ats==='bite-public')return source.company_id==='roma'?fetchRoma(source,client,response,checkRobots,previous,now):fetchBite(source,client,response,checkRobots);
  if(source.ats==='employer-native')return fetchEmployer(source,client,response,checkRobots,previous,now);
  if(source.ats==='regional-commerce')return ['scheel-native','fahrrad-inline','unimess-native'].includes(source.detail_template)?fetchLocalRetail(source,client,response,checkRobots,previous,now):source.detail_template==='falch-native'?fetchFalch(source,client,response,checkRobots,previous,now):fetchCommerce(source,client,response,checkRobots,previous,now);
  if(source.ats==='trade-industry')return fetchTrade(source,client,response,checkRobots,previous,now);
  if(source.ats==='regional-native')return fetchRegional(source,client,response,checkRobots,previous,now);
  if(source.ats==='native-approved')return ['wiedenmann-watch','centrotherm-watch','suedpack-watch'].includes(source.detail_template)?fetchWatch(source,client,response,checkRobots,previous,now):completeFeed||['lodenfrey-native','teamviewer-native'].includes(source.detail_template)?fetchSouthern(source,client,response,checkRobots,previous,now):fetchNative(source,client,response,checkRobots,previous,now);
  if(source.ats==='jobicy-api')return fetchJobicy(source,client,response,checkRobots,previous);
  if(source.ats==='arbeitnow-api')return fetchArbeitnow(source,client,response,checkRobots);
  if(source.ats==='vodafone-public')return fetchVodafone(source,client,response,checkRobots,previous,now);
  if(source.ats==='hirschen-public')return fetchHirschen(source,client,response,checkRobots,previous,now);
  if(response.status===304) {
    if(!previous.complete_snapshot)throw new Error('304 ohne vollständigen Snapshot');
    return {status:'not_modified',jobs:[],etag:previous.etag,last_modified:previous.last_modified};
  }
  if(detailBoard) {
    const jobs=({ 'personio-html':parsePersonioBoard,'smarketer-html':parseSmarketerBoard,softgarden:parseSoftgardenBoard,'united-internet-html':parseUnitedBoard }[source.ats])(response.body,source);
    const reused_ids=[],detail_cache={},observed_ids=jobs.map(j=>String(j.id));
    for(let i=0;i<jobs.length;i++) {
      if(!shouldFetchMarketingDetail(jobs[i].title))continue;
      const id=String(jobs[i].id),fingerprint=hash(jobs[i]);
      if(reusableDetail(previous,jobs[i],source.id,now)){reused_ids.push(id);detail_cache[id]=previous.detail_cache[id];continue;}
      await checkRobots(source,jobs[i].url);
      let detail;
      try{detail=await client.get(jobs[i].url,{hosts:source.allowed_hosts});}catch(error){if(error.message==='HTTP 410'){jobs[i].closed=true;continue;}throw error;}
      jobs[i]=({'personio-html':parsePersonioDetail,'smarketer-html':parseSmarketerDetail,softgarden:parseSoftgardenDetail,'united-internet-html':parseUnitedDetail}[source.ats])(detail.body,jobs[i],source);
      detail_cache[id]={fingerprint,verified_at:now};
    }
    return {status:'complete',jobs:jobs.filter(j=>!reused_ids.includes(String(j.id))),observed_ids,reused_ids,detail_cache,raw_count:jobs.length,etag:null,last_modified:null};
  }
  const parser={personio:parsePersonio,ashby:parseAshby,greenhouse:parseGreenhouse,recruitee:parseRecruitee,'havas-html':parseHavasBoard}[source.ats];
  if(!parser) throw new Error(`Nicht aktivierter Adapter: ${source.ats}`);
  if(source.ats==='recruitee'&&source.detail_template==='recruitee-public-links'){
    await checkRobots(source,source.board_url);
    const board=await client.get(source.board_url,{hosts:source.allowed_hosts});
    const jobs=publicRecruiteeLinks(response.body,board.body,source);
    return {status:'complete',jobs,raw_count:jobs.length};
  }
  const payload=['personio','havas-html','recruitee'].includes(source.ats)?response.body:JSON.parse(response.body);
  const jobs=parser(payload,source);
  if(new Set(jobs.map(j=>String(j.id))).size!==jobs.length)throw new Error('Doppelte Quell-IDs im Board');
  return {status:'complete',jobs,etag:response.headers.etag||null,last_modified:response.headers['last-modified']||null};
}
