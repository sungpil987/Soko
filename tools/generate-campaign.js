'use strict';
// Deterministic campaign builder. Each board is made by reversing legal pushes,
// then checked with the same optimal-push solver used by the game.
const fs=require('node:fs'), path=require('node:path');
const E=require('../app/src/main/assets/engine.js');
const templates=require('./campaign-maps.json');
const DIRS=[[0,-1],[1,0],[0,1],[-1,0]];
let seed=0x71c0ffee;
function random(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;}
function pick(a){return a[Math.floor(random()*a.length)];}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function geometry(t,flip,transpose){
  let [w,h,pillars]=t;
  let grid=Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>
    x===0||y===0||x===w-1||y===h-1||pillars.some(([a,b])=>a===x&&b===y)?'#':' '));
  if(flip&1) grid=grid.map(row=>row.slice().reverse());
  if(flip&2) grid.reverse();
  if(transpose) grid=grid[0].map((_,x)=>grid.map(row=>row[x]));
  h=grid.length;w=grid[0].length;
  const floor=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(grid[y][x]!=='#')floor.push(y*w+x);
  const mask=new Set(floor);
  function step(i,d){let x=i%w+DIRS[d][0],y=Math.floor(i/w)+DIRS[d][1],n=y*w+x;
    return x>=0&&x<w&&y>=0&&y<h&&mask.has(n)?n:-1;}
  function reach(p,boxes){
    const blocked=new Set(boxes),seen=new Set([p]),q=[p];let min=p;
    for(let k=0;k<q.length;k++){let a=q[k];if(a<min)min=a;
      for(let d=0;d<4;d++){let n=step(a,d);if(n>=0&&!blocked.has(n)&&!seen.has(n)){seen.add(n);q.push(n);}}}
    return {seen,min};
  }
  function dist(g){
    const ds=new Int16Array(w*h);ds.fill(-1);ds[g]=0;const q=[g];
    for(let k=0;k<q.length;k++)for(let d=0;d<4;d++){
      let n=step(q[k],d),s=n<0?-1:step(n,d);
      if(s>=0&&ds[n]<0){ds[n]=ds[q[k]]+1;q.push(n);}
    }return ds;
  }
  function rows(p,boxes,goals){
    const b=new Set(boxes),g=new Set(goals);
    return grid.map((row,y)=>row.map((c,x)=>{
      let i=y*w+x;return c==='#'?'#':i===p?(g.has(i)?'+':'@'):b.has(i)?(g.has(i)?'*':'$'):g.has(i)?'.':' ';
    }).join(''));
  }
  return {w,h,floor,step,reach,dist,rows};
}
function chooseGoals(g,n){
  const eligible=g.floor.filter(i=>{const d=g.dist(i);let count=0;for(const v of d)if(v>=0)count++;return count>=7;});
  if(eligible.length<n)return null;
  const anchor=pick(eligible), goals=[anchor];
  while(goals.length<n){
    let choices=eligible.filter(i=>!goals.includes(i)&&goals.every(j=>{
      const md=Math.abs(i%g.w-j%g.w)+Math.abs(Math.floor(i/g.w)-Math.floor(j/g.w));
      return md>=1&&md<=5;
    }));
    if(!choices.length)return null;
    // Nearby sockets create ordering problems and shared narrow passages.
    choices.sort((a,b)=>a-b);
    const weights=choices.map(i=>1+goals.reduce((sum,j)=>sum+(Math.abs(i%g.w-j%g.w)+Math.abs(Math.floor(i/g.w)-Math.floor(j/g.w))<=2?3:0),0));
    let z=random()*weights.reduce((a,b)=>a+b,0),chosen=choices[0];
    for(let k=0;k<choices.length;k++){z-=weights[k];if(z<0){chosen=choices[k];break;}}
    goals.push(chosen);
  }
  return goals.sort((a,b)=>a-b);
}
function reverseWalk(g,goals,steps){
  const ds=goals.map(x=>g.dist(x)), goalSet=new Set(goals);
  let boxes=goals.slice(),p=pick(g.floor.filter(i=>!goalSet.has(i))),visited=new Set(),best=null,bestScore=-1;
  function distance(b){let sum=0;for(const x of b){let m=32767;for(const d of ds)if(d[x]>=0&&d[x]<m)m=d[x];sum+=m===32767?0:m;}return sum;}
  for(let t=0;t<steps;t++){
    const area=g.reach(p,boxes), key=boxes.join(',')+'|'+area.min;visited.add(key);
    let options=[];
    for(const b of boxes)for(let d=0;d<4;d++){
      const near=g.step(b,d),far=near<0?-1:g.step(near,d);
      if(near<0||far<0||!area.seen.has(near)||boxes.includes(far))continue;
      const nb=boxes.map(x=>x===b?near:x).sort((a,c)=>a-c);
      const next=g.reach(far,nb),nk=nb.join(',')+'|'+next.min;
      if(visited.has(nk))continue;
      let score=distance(nb);
      options.push({boxes:nb,p:far,score});
    }
    if(!options.length)break;
    const max=Math.max(...options.map(x=>x.score));
    // Bias toward long scrambles, with enough random exploration to escape loops.
    let weights=options.map(x=>Math.pow(2,Math.max(-5,x.score-max))*(random()<0.08?2:1));
    let z=random()*weights.reduce((a,b)=>a+b,0),choice=options[0];
    for(let k=0;k<options.length;k++){z-=weights[k];if(z<0){choice=options[k];break;}}
    boxes=choice.boxes;p=choice.p;
    const score=distance(boxes);
    if(score>bestScore&&boxes.filter(x=>!goalSet.has(x)).length>=goals.length-1){
      bestScore=score;best={p,boxes:boxes.slice(),score};
    }
    // Occasionally preserve a more recent arrangement of comparable distance.
    if(best&&score===bestScore&&random()<0.12)best={p,boxes:boxes.slice(),score};
  }
  return best;
}
function verify(rows,limit=30000){
  const b=E.parse(rows),s=new E.HintSearch(b,b.initial,limit);
  const h=s.heuristic(b.initial.boxes);let r;
  do{r=s.step(500);}while(r.status==='searching');
  return r.status==='solved'?{par:r.pushes,gap:r.pushes-h,nodes:s.expanded}:null;
}
function candidate(n,indices){
  const g=geometry(pick(indices.map(i=>templates[i])),Math.floor(random()*4),random()<0.35);
  if(g.reach(g.floor[0],[]).seen.size!==g.floor.length)return null;
  const goals=chooseGoals(g,n);if(!goals)return null;
  const s=reverseWalk(g,goals,60+Math.floor(random()*100));
  if(!s||s.score<8)return null;
  const rows=g.rows(s.p,s.boxes,goals),v=verify(rows);
  return v?{rows,...v,balls:n}:null;
}
if(require.main===module&&process.argv.includes('--sample')){
  const start=Date.now(),counts={};
  for(let i=0;i<40;i++){
    const n=4+Math.floor(i/14),v=candidate(n,[10,11,12,13,14,15,16,17,18,19,20,21]);
    if(v)console.log(i,JSON.stringify({n,par:v.par,gap:v.gap,nodes:v.nodes}));
    else counts.failed=(counts.failed||0)+1;
  }
  console.log('seconds',Math.round((Date.now()-start)/1000),counts);
}
module.exports={geometry,candidate,verify};

// Higher scores combine optimal pushes, number of balls and ordering complexity.
// The full solver result is kept in the build data for auditing.
function difficulty(v){
  return v.par+3*(v.balls-1)+4*v.gap+1.5*Math.log2(v.nodes+1);
}
function canonical(rows){
  let g=rows.map(r=>[...r]);
  const variants=[];
  for(let turn=0;turn<4;turn++){
    variants.push(g.map(r=>r.join('')).join('\n'));
    variants.push(g.map(r=>r.slice().reverse().join('')).join('\n'));
    g=g[0].map((_,x)=>g.map(r=>r[x]).reverse());
  }
  return variants.sort()[0];
}
function buildExtension(){
  const used=new Set(require('./legacy-levels.json').map(x=>canonical(x.rows)));
  let all=[];
  for(const [balls,want,attempts] of [[3,16,550],[4,28,850],[5,28,1050],[6,24,1400]]){
    const pool=[];
    for(let i=0;i<attempts;i++){
      const v=candidate(balls,[10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29]);
      if(!v||v.par<balls*3+2||v.nodes>8000)continue;
      const key=canonical(v.rows);
      if(used.has(key))continue;
      used.add(key);pool.push(v);
    }
    pool.sort((a,b)=>difficulty(a)-difficulty(b));
    if(pool.length<want)throw new Error('Too few candidates for '+balls);
    // Stratified sampling keeps a range of challenges in each ball count.
    const lo=Math.floor(pool.length*.12),hi=Math.floor(pool.length*.97)-1;
    for(let k=0;k<want;k++)all.push(pool[Math.round(lo+(hi-lo)*k/(want-1))]);
    console.log('Selected '+want+' / '+pool.length+' with '+balls+' balls');
  }
  fs.writeFileSync(path.join(__dirname,'campaign-extension.json'),JSON.stringify(all,null,1)+'\n');
}
function assemble(){
  const legacy=require('./legacy-levels.json'), extension=require('./campaign-extension.json');
  const original=legacy.map((v,i)=>({rows:v.rows,...verify(v.rows),balls:E.parse(v.rows).goals.length,legacyIndex:i}));
  const intro=original.slice(0,4);
  const rest=original.slice(4).concat(extension).sort((a,b)=>difficulty(a)-difficulty(b));
  const out=intro.concat(rest).map(v=>{
    const r={rows:v.rows,par:v.par};
    if(v.legacyIndex!==undefined)r.legacyIndex=v.legacyIndex;
    return r;
  });
  const dest=path.join(__dirname,'../app/src/main/assets/levels.js');
  fs.writeFileSync(dest,'/* Solver-verified campaign. */\nglobalThis.SOKO_LEVELS = '+JSON.stringify(out)+';\nif (typeof module !== "undefined") module.exports = globalThis.SOKO_LEVELS;\n');
  console.log('Wrote '+out.length+' campaign stages');
}
if(require.main===module&&process.argv.includes('--generate')){buildExtension();assemble();}
else if(require.main===module&&process.argv.includes('--assemble'))assemble();
