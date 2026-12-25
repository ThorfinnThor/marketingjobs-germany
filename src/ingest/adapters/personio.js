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
    const parts=[...block.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/gi)].map(([,part])=>({name:plain(field(part,'name')),value:plain(field(part,'value'))}));
    let descriptions=parts.map(p=>`${p.name}:\n${p.value}`).join('\n');
    const sections=source.role_sections?.[id];
    if(sections){
      const one=name=>{const matches=parts.filter(p=>p.name===name);if(matches.length!==1||!matches[0].value)throw new Error('Personio: geprüfte Aufgaben-/Profilabschnitte verändert');return matches[0].value;};
      const tasks=one(sections.tasks);
      descriptions='Deine Aufgaben:\n'+tasks+(sections.profile===sections.tasks?'':'\nDein Profil:\n'+one(sections.profile));
    }
    const office=field(block,'office');
    const others=[...field(block,'additionalOffices').matchAll(/<office>([\s\S]*?)<\/office>/gi)].map(([,v])=>plain(v));
    const employment=field(block,'employmentType'),schedule=field(block,'schedule');
    const student=/werkstudent|working.?student/i.test(title),intern=/praktikum|internship|\bintern\b/i.test(title);
    const nonEmployee=source.focus_fulltime&&/freelanc|trainee|apprentice|student/i.test(employment);
    const mixedSchedule=/full/i.test(schedule)&&/part/i.test(schedule)||
      /full/i.test(schedule)&&/\bteilzeit\b/i.test(title)||/part/i.test(schedule)&&/\bvollzeit\b/i.test(title);
    const employment_type=student&&intern?null:student?'Werkstudent':/intern/i.test(employment)?'Praktikum':/working.?student|werkstudent/i.test(employment)?'Werkstudent':mixedSchedule?null:/part.?time/i.test(schedule)?'Teilzeit':/full.?time/i.test(schedule)?'Vollzeit':/freelanc/i.test(employment)?'Freelance':null;
    const roleOffices=[office,...others].filter(Boolean);
    // Employer-reviewed remote benefit must still occur in this posting.
    const remoteDE=sections?.remote_type==='Remote'&&roleOffices.includes('Germany')&&
      sections.remote_evidence&&parts.some(p=>p.value.includes(sections.remote_evidence));
    if(sections?.remote_type==='Hybrid'&&!roleOffices.some(p=>!/^(?:remote|home ?office)$/i.test(p)))throw new Error('Personio: Hybrid ohne konkreten Arbeitsort');
    const hybrid=sections?.remote_type==='Hybrid'&&sections.hybrid_evidence&&parts.some(p=>p.value.includes(sections.hybrid_evidence));
    return {id,title,locations:roleOffices.filter(p=>!(sections?.remote_type==='Hybrid'&&/^(?:remote|home ?office)$/i.test(p))).map(label=>({label})),description:descriptions,
      ...(source.position_aliases?.[id]?{position_id:source.position_aliases[id]}:{}),
      employment_type:nonEmployee?null:employment_type,remote_type:remoteDE?'Remote':sections?.remote_type==='Hybrid'?(hybrid?'Hybrid':null):(/\bremote\b/i.test(office)||/remote in (?:DE\b|germany|deutschland)/i.test(title)?'Remote':/hybrid/i.test(office)?'Hybrid':null),
      eligible_countries:remoteDE||/remote[^\n]{0,25}(?:germany|deutschland|\bDE\b)|(?:germany|deutschland)[\s,(-]*remote/i.test(office+'\n'+title)?['DE']:[],
      // createdAt is an ATS creation date, not necessarily the publication date.
      date_posted:field(block,'publishedAt')||null,
      valid_through:field(block,'validThrough')||null,
      url:`${source.board_url.replace(/\/$/,'')}/job/${encodeURIComponent(id)}`,
      language:source.language||null};
  });
}
