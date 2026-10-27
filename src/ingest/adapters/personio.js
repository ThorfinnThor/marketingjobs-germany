import { decode, plain } from '../../lib/safe.js';
import { XMLValidator } from 'fast-xml-parser';

// Adapted from the reference Personio parser; network policy and dates corrected.
const field=(block,tag)=>decode(block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`,'i'))?.[1]||'').trim();
export function parsePersonio(xml,source) {
  if(XMLValidator.validate(xml)!==true)throw new Error('Fehlerhaftes Personio-XML');
  if(/<!DOCTYPE|<!ENTITY/i.test(xml)||!/<workzag-jobs(?:\s[^>]*)?>/i.test(xml)||!/<\/workzag-jobs>\s*$/i.test(xml)) throw new Error('Ungültiger/unvollständiger Personio-Feed');
  const blocks=[...xml.matchAll(/<position>([\s\S]*?)<\/position>/gi)];
  if(blocks.length!==(xml.match(/<position>/gi)||[]).length) throw new Error('Unvollständige Personio-Positionen');
  return blocks.map(([,block])=>{
    const id=field(block,'id'),title=plain(field(block,'name'));
    if(!id||!title) throw new Error('Personio-Position ohne ID/Titel');
    const descriptions=[...block.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/gi)].map(([,part])=>`${plain(field(part,'name'))}:\n${plain(field(part,'value'))}`).join('\n');
    const office=field(block,'office');
    const others=[...field(block,'additionalOffices').matchAll(/<office>([\s\S]*?)<\/office>/gi)].map(([,v])=>plain(v));
    const employment=field(block,'employmentType'),schedule=field(block,'schedule');
    const employment_type=/intern/i.test(employment)?'Praktikum':/working.?student|werkstudent/i.test(employment)?'Werkstudent':/part.?time/i.test(schedule)?'Teilzeit':/full.?time/i.test(schedule)?'Vollzeit':/freelanc/i.test(employment)?'Freelance':null;
    return {id,title,locations:[office,...others].filter(Boolean).map(label=>({label})),description:descriptions,
      ...(source.position_aliases?.[id]?{position_id:source.position_aliases[id]}:{}),
      employment_type,remote_type:/\bremote\b/i.test(office)||/remote in (?:DE\b|germany|deutschland)/i.test(title)?'Remote':/hybrid/i.test(office)?'Hybrid':null,
      eligible_countries:/remote[^\n]{0,25}(?:germany|deutschland|\bDE\b)|(?:germany|deutschland)[\s,(-]*remote/i.test(office+'\n'+title)?['DE']:[],
      // createdAt is an ATS creation date, not necessarily the publication date.
      date_posted:field(block,'publishedAt')||null,
      valid_through:field(block,'validThrough')||null,
      url:`${source.board_url.replace(/\/$/,'')}/job/${encodeURIComponent(id)}`,
      language:source.language||null};
  });
}
