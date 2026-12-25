import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { performance } from 'node:perf_hooks';
import {gunzipSync,brotliDecompressSync,inflateSync} from 'node:zlib';

export class PartialError extends Error { constructor(message) { super(message); this.name='PartialError'; } }
export function unavailableRobots(error,source) {
  if(error.message==='HTTP 404')return true;
  // RFC 9309 §2.3.1.3: a 4xx robots resource can be unavailable even where the
  // documented public posting API is accessible. Never ignore a 401 on a feed.
  return error.message==='HTTP 401' && source.ats==='ashby'
    && new URL(source.endpoint).hostname==='api.ashbyhq.com'
    && source.public_api_documentation==='https://developers.ashbyhq.com/docs/public-job-posting-api';
}
export function publicAddress(address) {
  if (isIP(address)===4) {
    const [a,b]=address.split('.').map(Number);
    return !(a===0||a===10||a===127||a>=224||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&[0,168].includes(b))||(a===100&&b>=64&&b<=127)||(a===198&&[18,19,51].includes(b))||(a===203&&b===0));
  }
  // Permit ordinary global unicast only; reject mapped IPv4, loopback, ULA, link-local, multicast.
  return isIP(address)===6 && /^[23][0-9a-f]{3}:/i.test(address) && !/^2001:(?:db8|0:|10:|20:)/i.test(address);
}
export function allowedUrl(value,hosts) {
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||!hosts.includes(u.hostname)||isIP(u.hostname)) throw new Error('URL/Host nicht freigegeben');
  return u;
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export class HttpClient {
  constructor({maxRequests=300,maxMs=480000,spacing=1000,hostSpacing={},timeout=15000,resolve=lookup,transport=networkRequest,sleep=pause}={}) {
    Object.assign(this,{maxRequests,maxMs,spacing,hostSpacing,timeout,resolve,transport,sleep});
    this.started=performance.now(); this.requests=0; this.active=0; this.hosts=new Set(); this.lastStart=new Map();
  }
  remaining() { return this.maxMs-(performance.now()-this.started); }
  check() { if(this.requests>=this.maxRequests||this.remaining()<=0) throw new PartialError('Request-/Laufzeitbudget erreicht'); }
  async post(value,payload,options={}) {
    return this.get(value,{...options,method:'POST',body:JSON.stringify(payload),headers:{'content-type':'application/json;charset=utf-8',...options.headers}});
  }
  async get(value,{hosts,headers={},redirects=0,retry=0,method='GET',body=null,binary=false}={}) {
    if(!['GET','POST'].includes(method)||body!==null&&(typeof body!=='string'||Buffer.byteLength(body)>65536))throw new Error('Nicht unterstützte Anfrage');
    this.check();
    const u=allowedUrl(value,hosts);
    while(this.active>=3||this.hosts.has(u.hostname)) { this.check(); await this.sleep(20); }
    this.hosts.add(u.hostname); this.active++;
    let response;
    try {
      const wait=Math.max(this.spacing,this.hostSpacing[u.hostname]||0)-(performance.now()-(this.lastStart.get(u.hostname)??-Infinity));
      if(wait>0) await this.sleep(Math.min(wait,this.remaining()));
      this.check(); this.requests++; this.lastStart.set(u.hostname,performance.now());
      const requestStarted=performance.now();
      const records=await Promise.race([this.resolve(u.hostname,{all:true}),new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('DNS timeout')),Math.min(this.timeout,this.remaining()));t.unref?.();})]);
      if(!records.length||records.some(r=>!publicAddress(r.address))) throw new Error('Private/reservierte DNS-Adresse blockiert');
      const timeout=Math.min(this.timeout-(performance.now()-requestStarted),this.remaining());
      if(timeout<=0)throw new Error('Request timeout');
      const accept=binary?'application/pdf':headers.accept==='text/html'
        ?'text/html,application/xhtml+xml;q=0.9':'application/json,application/xml,text/plain;q=0.8';
      response=await this.transport(u,records,{...headers,'user-agent':'MarketingJobAtlas/1.0 (+source-linked metadata index)',accept},timeout,{method,body,binary});
    } catch(error) {
      if(error instanceof PartialError) throw error;
      if(retry<2&&/timeout|ECONNRESET|EAI_AGAIN|ENOTFOUND|socket hang up/i.test(error.message)) {
        response={status:503,headers:{},body:''};
      } else throw error;
    } finally { this.active--; this.hosts.delete(u.hostname); }
    if([301,302,303,307,308].includes(response.status)) {
      if(method!=='GET')throw new Error('POST-Weiterleitung nicht freigegeben');
      if(redirects>=4) throw new Error('Zu viele Redirects');
      return this.get(new URL(response.headers.location,u).href,{hosts,headers,redirects:redirects+1,retry,binary});
    }
    if([408,429,500,502,503,504].includes(response.status)&&retry<2) {
      const after=response.headers['retry-after'];
      const ms=after ? (/^\d+$/.test(after)?Number(after)*1000:Math.max(0,Date.parse(after)-Date.now())) : (retry+1)*1000;
      if(!Number.isFinite(ms)||ms>this.remaining()) throw new PartialError('Retry-After überschreitet Laufzeitbudget');
      await this.sleep(Math.max(ms,1000));
      return this.get(value,{hosts,headers,redirects,retry:retry+1,method,body,binary});
    }
    if(response.status!==304&&(response.status<200||response.status>=300)) throw new Error(`HTTP ${response.status}`);
    return response;
  }
  metrics() { return {requests:this.requests,duration_ms:Math.round(performance.now()-this.started),max_requests:this.maxRequests,max_duration_ms:this.maxMs}; }
}
export function decodeResponseBody(buffer,encoding='identity',binary=false){
  const limit=8*1024*1024;
  if(buffer.length>limit)throw new PartialError('Antwort größer als 8 MiB');
  encoding=String(encoding).trim().toLowerCase();
  const decoders={gzip:gunzipSync,br:brotliDecompressSync,deflate:inflateSync};
  if(encoding&&encoding!=='identity'&&!Object.hasOwn(decoders,encoding))throw new PartialError('Nicht unterstützte Antwortkompression');
  const decoder=Object.hasOwn(decoders,encoding)?decoders[encoding]:null;
  try{const bytes=decoder?decoder(buffer,{maxOutputLength:limit}):buffer;return binary?bytes:bytes.toString('utf8');}
  catch{throw new PartialError('Ungültige oder zu große komprimierte Antwort');}
}
function networkRequest(url,records,headers,timeout,{method='GET',body=null,binary=false}={}) {
  return new Promise((resolve,reject)=>{
    // Pin the validated DNS results to this connection to prevent DNS rebinding.
    const lookup=(_hostname,options,callback)=> options?.all ? callback(null,records) : callback(null,records[0].address,records[0].family);
    const request=https.request(url,{method,headers,lookup,agent:false,timeout,maxHeaderSize:64*1024},response=>{
      const chunks=[]; let size=0;
      response.on('data',chunk=>{size+=chunk.length;if(size>8*1024*1024) response.destroy(new PartialError('Antwort größer als 8 MiB'));else chunks.push(chunk);});
      response.on('end',()=>{try{resolve({status:response.statusCode,headers:response.headers,body:decodeResponseBody(Buffer.concat(chunks),response.headers['content-encoding'],binary)});}catch(error){reject(error);}});
      response.on('error',reject);
    });
    const deadline=setTimeout(()=>request.destroy(new Error('Request timeout')),Math.max(1,timeout));
    request.on('timeout',()=>request.destroy(new Error('Request timeout')));
    request.on('error',reject); request.on('close',()=>clearTimeout(deadline));
    request.end(body);
  });
}

export function robotsAllowed(text,path,agent='marketingjobatlas') {
  const groups=[];let agents=[],rules=[],hasRules=false;
  const finish=()=>{if(agents.length)groups.push({agents,rules});agents=[];rules=[];hasRules=false;};
  for(const line of text.split(/\r?\n/)) {
    const match=line.replace(/#.*/,'').trim().match(/^([^:]+):\s*(.*)$/);if(!match)continue;
    const [,directive,value]=match;
    if(directive.toLowerCase()==='user-agent') {if(hasRules)finish();agents.push(value.toLowerCase());}
    if(['allow','disallow'].includes(directive.toLowerCase())&&agents.length) {hasRules=true;if(value)rules.push({allow:directive.toLowerCase()==='allow',path:value});}
  }
  finish();
  const specific=groups.filter(g=>g.agents.some(a=>a!=='*'&&agent.includes(a)));
  const selected=specific.length?specific:groups.filter(g=>g.agents.includes('*'));
  const hits=selected.flatMap(g=>g.rules).filter(r=>{
    const pattern=r.path.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\\\$$/,'$');
    return new RegExp(`^${pattern}`).test(path);
  }).sort((a,b)=>b.path.length-a.path.length||Number(b.allow)-Number(a.allow));
  return hits[0]?.allow??true;
}
