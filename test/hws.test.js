import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchBoard} from '../src/ingest/adapters/index.js';
import {normalizeJob} from '../src/lib/normalize.js';

const root='https://www.hws.de/karriere';
const source={company_id:'hws-holding',id:'hws-holding-direct',ats:'native-approved',detail_template:'hws-careers',
              endpoint:root,board_url:root,allowed_hosts:['www.hws.de'],discovery_only:true};
const hash='&amp;cHash='+'a'.repeat(32);
const nav=n=>'/karriere?tx_nspersonio_pi1%5Bcontroller%5D=Jobs&amp;tx_nspersonio_pi1%5BcurrentPage%5D='+n+hash;
const card=(i,title)=>'<a class="ns-personio-job-teaser" href="/karriere/stellenangebot?tx_nspersonio_pi2%5Baction%5D=detail&amp;tx_nspersonio_pi2%5Bcontroller%5D=Jobs&amp;tx_nspersonio_pi2%5Bjob%5D='+i+hash+'"><div class="ns-personio-job__meta"><h3>'+title+'</h3></div></a>';
const page=(n,items)=>'<title>HWS&nbsp;///&nbsp;Karriere</title>'+items+
 '<div class="ns-personio-pagination"><ul><a class="ns-page-link active paginate pagination-link" href="'+nav(n)+'">'+n+'</a>'+
 (n===1?'<a href="'+nav(2)+'">2</a><li class="page-nav"><a class="ns-page-link paginate pagination-link" href="'+nav(2)+'">weiter</a></li>':'')+'</ul></div></html>';
const first=page(1,Array.from({length:10},(_,i)=>card(i+1,'Steuerberatung Ulm')).join(''));
const last=page(2,card(11,'CRM Marketing Manager Stuttgart'));
const fetch=(a,b)=>fetchBoard(source,{get:async u=>{
 if(u===root)return {body:a};
 assert.equal(u,'https://www.hws.de'+nav(2).replaceAll('&amp;','&'));
 return {body:b};
}});
test('HWS follows actual next links, reviews potential marketing roles and never infers job location',async()=>{
 const result=await fetch(first,last);
 assert.equal(result.raw_count,11);
 assert.equal(result.jobs.length,1);
 assert.deepEqual(result.jobs[0].locations,[]);
 assert.equal(normalizeJob(result.jobs[0],source).classification.decision,'review');
});
test('HWS rejects hidden continuation, invalid pagination, changed job links and duplicate rows',async()=>{
 for(const a of [first.replace('page-nav','changed'),first.replace(nav(2)+'">weiter','https://example.com/">weiter'),
   first.replace('ns-personio-job__meta','changed'),first.replace('cHash','unknown')])await assert.rejects(fetch(a,last));
 for(const b of [first,last.replace('=11&','=1&'),last.replace('</html>',''),last.replace('>2</a>','>3</a>')])
   await assert.rejects(fetch(first,b));
});
