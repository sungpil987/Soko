'use strict';
const assert=require('node:assert/strict');
const levels=require('../app/src/main/assets/levels.js');
const E=require('../app/src/main/assets/engine.js');
const G=require('../app/src/main/assets/endless.js');
const P=require('../app/src/main/assets/progress.js');
const seen=new Set();
let total=0,certified=0;
for(const n of [...Array.from({length:120},(_,i)=>levels.length+i),500,1000,10000,100000,10000000000]){
  const l=G.generate(n,levels),b=E.parse(l.rows);
  let s=E.copy(b.initial);
  for(const d of l.solution){const next=E.move(b,s,d);assert(next,'illegal solution at '+n);s=next;}
  assert(E.won(b,s),'unsolved '+n);
  assert(l.par>=l.lower,'invalid push bound '+n);
  assert.equal(l.par,s.pushes);assert(s.moves<=l.movePar);
  const key=l.rows.join('\n');assert(!seen.has(key),'duplicate '+n);seen.add(key);
  if(n%23===0)assert.deepEqual(G.generate(n,levels),l,'non-deterministic '+n);
  total+=s.moves;certified+=Number(l.certified);
}
const raw={version:2,current:400,unlockThrough:400,records:{399:{stars:3}},sessions:{},settings:{}};
assert.equal(P.restore(raw,levels,G.LIMIT).current,400);
assert.equal(P.unlocked(P.restore(raw,levels,G.LIMIT),G.LIMIT),400);
console.log('Verified '+seen.size+' endless puzzles, '+total+' legal solution moves, '+certified+' optimal push counts.');
