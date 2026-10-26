export function parseAshby(payload) {
  if(!Array.isArray(payload.jobs)||payload.moreDataAvailable===true) throw new Error('Unvollständiges Ashby-Board');
  return payload.jobs.filter(j=>j.isListed!==false).map(j=>{
    const id=j.id||new URL(j.jobUrl).pathname.split('/').filter(Boolean).at(-1);
    if(!id||!j.title||!j.jobUrl) throw new Error('Ashby-Position ohne Pflichtangaben');
    const places=[{location:j.location,address:j.address?.postalAddress},...(j.secondaryLocations||[])];
    return {id,title:j.title,description:j.descriptionPlain||j.descriptionHtml||'',
      locations:places.map(p=>{const address=p.address?.postalAddress||p.address;return {label:p.location,city:address?.addressLocality,region:address?.addressRegion,country:address?.addressCountry};}),
      remote_type:j.workplaceType==='Hybrid'?'Hybrid':j.workplaceType==='Remote'||j.isRemote===true?'Remote':j.workplaceType==='OnSite'?'Vor Ort':null,
      eligible_countries:[],employment_type:({FullTime:'Vollzeit',PartTime:'Teilzeit',Intern:'Praktikum',Contract:'Befristet'})[j.employmentType]||null,
      date_posted:j.publishedAt||null,url:j.jobUrl,apply_url:j.applyUrl||j.jobUrl};
  });
}
