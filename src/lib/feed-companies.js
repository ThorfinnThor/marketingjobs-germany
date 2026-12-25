import {hash,keyText,plain,slugify} from './safe.js';

export const companyKey=name=>keyText(plain(name)).replace(/\b(?:gmbh|mbh|ug|haftungsbeschrankt|ag|se|inc|ltd|llc|limited|co|kg)\b/g,'').replace(/[^a-z0-9]/g,'');
export function feedCompany(name,companies,source){
  const clean=plain(name),key=companyKey(clean);
  if(!clean||!key)throw new Error('Feed ohne Arbeitgeberidentität');
  const exact=companies.filter(c=>keyText(c.name)===keyText(clean));
  if(exact.length===1)return exact[0];
  const aliases=companies.filter(c=>c.feed_aliases?.some(alias=>keyText(alias)===keyText(clean)));
  if(aliases.length===1)return aliases[0];
  const matches=companies.filter(c=>companyKey(c.name)===key);
  if(matches.length===1)return matches[0];
  // No guessed employer sector, website or ownership metadata.
  const id=`feed-${hash(keyText(clean)).slice(0,16)}`;
  return companies.find(c=>c.id===id)||{id,name:clean,slug:`${slugify(clean)||'arbeitgeber'}-${hash(id).slice(0,6)}`,employer_type:null,website:null,careers_url:null,discovered_via:source.id};
}
