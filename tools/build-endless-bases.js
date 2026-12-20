'use strict';
// Rebuild only when the campaign changes. Each base includes a legal solution.
const fs=require('node:fs'),path=require('node:path');
const E=require('../app/src/main/assets/engine.js'),levels=require('../app/src/main/assets/levels.js');
const bases=[];
for(let i=100;i<levels.length;i++){
  const b=E.parse(levels[i].rows),search=new E.HintSearch(b,b.initial,30000,true);
  let r;do{r=search.step(500);}while(r.status==='searching');
  if(r.status!=='solved'||r.pushes!==levels[i].par)throw new Error('Cannot verify '+i);
  bases.push({index:i,solution:r.solution});
}
const dest=path.join(__dirname,'../app/src/main/assets/endless-bases.js');
fs.writeFileSync(dest,'/* Verified solutions for endless source puzzles. */\nglobalThis.DEPOT_ENDLESS_BASES='+JSON.stringify(bases)+';\nif(typeof module!=="undefined")module.exports=globalThis.DEPOT_ENDLESS_BASES;\n');
console.log('Verified '+bases.length+' base puzzles.');
