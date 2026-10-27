import {plain} from '../../lib/safe.js';
// Verified first-party Havas Media job widget. Only its currently listed roles.
export function parseHavasBoard(html) {
  if(!html.includes('id="offene-stellen"')||!html.includes('elementor-shortcode'))throw new Error('Havas-Stellenwidget nicht vollständig erkannt');
  const starts=[...html.matchAll(/<div class='havas-jobs'[^>]*>/g)];
  const jobs=starts.map((m,i)=>{
    const block=html.slice(m.index,starts[i+1]?.index??html.indexOf('<div class="elementor-shortcode"',m.index));
    const anchor=block.match(/<a href='([^']+)'[^>]*>([\s\S]*?)<\/a>/);
    const place=block.match(/<\/a><\/div><div>([^<]+)<\/div><\/div>/)?.[1];
    if(!anchor||!plain(anchor[2])||!place)throw new Error('Havas-Position ohne Pflichtangaben');
    const url=new URL(anchor[1]),id=url.pathname.match(/_(JR\d+)(?:-\d+)?$/)?.[1];
    if(url.hostname!=='wd3.myworkdaysite.com'||!/^\/recruiting\/havas\/(?:Group|Media)ExternalCareerSite\/job\//.test(url.pathname)||!id)throw new Error('Havas-Jobreferenz außerhalb des verifizierten Boards');
    const de=/,\s*DE$/.test(place);
    return {id,title:plain(anchor[2]),url:url.href,description:'',locations:[{label:plain(place),country:de?'DE':null}],date_posted:null};
  });
  if(!jobs.length||new Set(jobs.map(j=>j.id)).size!==jobs.length||starts.length!==(html.match(/https:\/\/wd3\.myworkdaysite\.com\/recruiting\/havas\/[^'"\s]+/g)||[]).length)throw new Error('Havas-Liste leer, doppelt oder unvollständig');
  return jobs;
}
