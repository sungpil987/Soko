'use strict';
const assert=require('node:assert/strict');
const E=require('../app/src/main/assets/engine.js');
const levels=require('../app/src/main/assets/levels.js');
assert.equal(levels.length,48);
const fixture=E.parse(['#####','#@$.#','#   #','#####']);
assert.equal(E.move(fixture,fixture.initial,0),null);
const win=E.move(fixture,fixture.initial,1);
assert.equal(win.pushes,1);assert.equal(win.moves,1);assert.equal(E.won(fixture,win),true);
assert.equal(E.move(fixture,win,3),null);
const multi=E.parse(['#######','#@$$..#','#     #','#######']);
assert.equal(E.move(multi,multi.initial,1),null);
assert.deepEqual(E.walkPath(fixture,fixture.initial,2*fixture.w+2),[2,1]);
assert.equal(E.walkPath(fixture,fixture.initial,2),null);
let expanded=0;
for(let i=0;i<levels.length;i++){
  const {rows,par}=levels[i], b=E.parse(rows);
  assert(rows.every(r=>r.length===b.w));
  assert.equal(E.won(b,b.initial),false);
  assert(par>0);
  const search=new E.HintSearch(b,b.initial,30000);
  let result;
  do {result=search.step(500);} while(result.status==='searching');
  assert.equal(result.status,'solved','stage '+(i+1));
  assert.equal(result.pushes,par,'par for stage '+(i+1));
  assert(result.dir>=0&&E.move(b,b.initial,result.dir),'valid hint for '+(i+1));
  expanded+=search.expanded;
}
console.log('Passed '+levels.length+' solvable stages; '+expanded+' search nodes.');
