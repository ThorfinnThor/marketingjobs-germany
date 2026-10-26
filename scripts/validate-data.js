import { readJson } from '../src/lib/store.js';
import { validateData } from '../src/lib/validate.js';
const [jobs,sources,companies,state,review]=await Promise.all(['jobs','sources','companies','source-state','review'].map(n=>readJson(new URL(`../data/${n}.json`,import.meta.url))));
console.log(JSON.stringify(validateData({jobs,sources,companies,state,review})));
