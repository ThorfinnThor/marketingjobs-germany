export function parseAshby(payload,source={}) {
  if(!Array.isArray(payload.jobs)||payload.moreDataAvailable===true) throw new Error('Unvollständiges Ashby-Board');
  return payload.jobs.filter(j=>j.isListed!==false).map(j=>{
    const id=j.id||new URL(j.jobUrl).pathname.split('/').filter(Boolean).at(-1);
    if(!id||!j.title||!j.jobUrl) throw new Error('Ashby-Position ohne Pflichtangaben');
    const places=[{location:j.location,address:j.address?.postalAddress},...(j.secondaryLocations||[])];
    let description=j.descriptionPlain||j.descriptionHtml||'';
    const sections=source.role_sections?.[id];
    if(sections){
      const start=description.indexOf(sections.tasks),profile=description.indexOf(sections.profile,start),end=description.indexOf(sections.end,profile);
      if(start<0||profile<=start||end<=profile)throw new Error('Ashby: geprüfte Aufgaben-/Profilabschnitte verändert');
      description=`Your tasks:\n${description.slice(start+sections.tasks.length,profile)}\nYour qualifications:\n${description.slice(profile+sections.profile.length,end)}`;
    }
    const student=/werkstudent|working[ -]?student/i.test(j.title);
    const internship=/praktikum|internship|\bintern\b/i.test(j.title);
    const type=({FullTime:'Vollzeit',PartTime:'Teilzeit',Intern:'Praktikum',Contract:'Befristet'})[j.employmentType]||null;
    return {id,title:j.title,description,
      ...(source.position_aliases?.[id]?{position_id:source.position_aliases[id]}:{}),
      ...(sections?.language?{language:sections.language}:{}),
      locations:places.map(p=>{const address=p.address?.postalAddress||p.address;return {label:p.location,city:address?.addressLocality,region:address?.addressRegion,country:address?.addressCountry};}),
      remote_type:sections?.remote_type|| (j.workplaceType==='Hybrid'?'Hybrid':j.workplaceType==='Remote'||j.isRemote===true?'Remote':j.workplaceType==='OnSite'?'Vor Ort':null),
      eligible_countries:[],employment_type:student?(internship?null:'Werkstudent'):type,
      date_posted:j.publishedAt||null,url:j.jobUrl,apply_url:j.applyUrl||j.jobUrl};
  });
}
