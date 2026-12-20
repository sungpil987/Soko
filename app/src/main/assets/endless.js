/* Seeded endless puzzles. Reverse legal pushes from verified campaign solutions. */
(function(root){
  'use strict';
  const E=typeof module!=='undefined'&&module.exports?require('./engine.js'):root.SokoEngine;
  const bases=typeof module!=='undefined'&&module.exports?require('./endless-bases.js'):root.DEPOT_ENDLESS_BASES;
  const LIMIT=Number.MAX_SAFE_INTEGER,VERSION=1;
  function mix(v){
    v^=v>>>16;v=Math.imul(v,0x7feb352d);v^=v>>>15;
    v=Math.imul(v,0x846ca68b);return (v^(v>>>16))>>>0;
  }
  function rng(seed){
    let s=seed>>>0||0x9e3779b9;
    return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};
  }
  function transform(rows,turn,mirror){
    let g=rows.map(r=>Array.from(r));
    if(mirror)g=g.map(r=>r.slice().reverse());
    for(let t=0;t<turn;t++)g=g[0].map((_,x)=>g.map(r=>r[x]).reverse());
    return g.map(r=>r.join(''));
  }
  function transformDir(d,turn,mirror){return ((mirror?(4-d)%4:d)+turn)%4;}
  function flood(b,p,boxes){
    const blocked=new Uint8Array(b.w*b.h),dist=new Int16Array(b.w*b.h),prev=new Int16Array(b.w*b.h);
    dist.fill(-1);prev.fill(-1);for(const i of boxes)blocked[i]=1;
    const q=[p];dist[p]=0;
    for(let k=0;k<q.length;k++)for(let d=0;d<4;d++){
      const n=b.step(q[k],d);
      if(n>=0&&!blocked[n]&&dist[n]<0){dist[n]=dist[q[k]]+1;prev[n]=q[k];q.push(n);}
    }
    return {dist,prev};
  }
  function candidate(base,levels,random){
    const turn=Math.floor(random()*4),mirror=random()<.5;
    const rows=transform(levels[base.index].rows,turn,mirror),b=E.parse(rows);
    const basePath=base.solution.map(d=>transformDir(d,turn,mirror));
    const used=new Uint8Array(b.w*b.h),ops=[];
    const mark=s=>{used[s.p]=1;for(const box of s.boxes)used[box]=1;};
    let replay=E.copy(b.initial);mark(replay);
    for(const d of basePath){
      replay=E.move(b,replay,d);if(!replay)throw new Error('Invalid base solution');mark(replay);
    }
    if(!E.won(b,replay))throw new Error('Unsolved base');
    let p=b.initial.p,boxes=b.initial.boxes.slice();
    const seen=new Set([boxes.join(',')]),steps=3+Math.floor(random()*16);
    const metric=new E.HintSearch(b,b.initial,1),floor=levels[base.index].par;
    for(let t=0;t<steps;t++){
      const area=flood(b,p,boxes),options=[];
      for(const box of boxes)for(let d=0;d<4;d++){
        const near=b.step(box,d),far=near<0?-1:b.step(near,d);
        if(near<0||far<0||area.dist[near]<0||area.dist[far]<0||boxes.includes(far))continue;
        const next=boxes.map(x=>x===box?near:x).sort((a,c)=>a-c);
        if(seen.has(next.join(',')))continue;
        const lower=metric.heuristic(next);
        if(!Number.isFinite(lower)||lower<floor-1)continue;
        options.push({near,far,dir:d,next,score:random()*5-Math.abs(lower-floor)*.5-area.dist[near]*.025});
      }
      if(!options.length)break;
      options.sort((a,c)=>c.score-a.score);
      const choice=options[Math.floor(random()*Math.min(3,options.length))];
      const walk=[];let at=choice.near;
      while(at!==p&&at>=0){
        used[at]=1;const prev=area.prev[at];
        for(let d=0;d<4;d++)if(b.step(prev,d)===at){walk.push(d);break;}
        at=prev;
      }
      used[p]=used[choice.far]=1;for(const box of boxes)used[box]=1;
      ops.push({dir:choice.dir,walk:walk.reverse()});
      p=choice.far;boxes=choice.next;seen.add(boxes.join(','));
      for(const box of boxes)used[box]=1;
    }
    // Vary the starting position within the same reachable area.
    const area=flood(b,p,boxes),starts=[];
    for(let i=0;i<area.dist.length;i++)if(area.dist[i]>=2&&!b.goalSet.has(i))starts.push(i);
    const startWalk=[];
    if(starts.length){
      const nextStart=starts[Math.floor(random()*starts.length)];let at=nextStart;
      while(at!==p){
        used[at]=1;const prev=area.prev[at];
        for(let d=0;d<4;d++)if(b.step(prev,d)===at){startWalk.push((d+2)%4);break;}
        at=prev;
      }
      p=nextStart;
    }
    const grid=Array.from({length:b.h},(_,y)=>Array.from({length:b.w},(_,x)=>b.floor[y*b.w+x]?' ':'#'));
    // Walls may only be added outside the verified solution and reverse walks.
    const spare=[];
    for(let i=0;i<b.floor.length;i++)if(b.floor[i]&&!used[i]&&!b.goalSet.has(i))spare.push(i);
    for(let t=0;t<2&&spare.length;t++){
      const i=spare.splice(Math.floor(random()*spare.length),1)[0],y=Math.floor(i/b.w),x=i%b.w;
      grid[y][x]='#';
      const visited=new Set([p]),q=[p];
      for(let k=0;k<q.length;k++)for(let d=0;d<4;d++){
        const n=b.step(q[k],d);
        if(n>=0&&grid[Math.floor(n/b.w)][n%b.w]!=='#'&&!visited.has(n)){visited.add(n);q.push(n);}
      }
      if(visited.size!==grid.flat().filter(c=>c!=='#').length)grid[y][x]=' ';
    }
    // Open interior partitions that touch existing floor on two sides. This
    // changes the layout without invalidating the verified forward route.
    const openings=[];
    for(let y=1;y<b.h-1;y++)for(let x=1;x<b.w-1;x++){
      if(b.floor[y*b.w+x])continue;
      const adjacent=Number(!!b.floor[(y-1)*b.w+x])+Number(!!b.floor[(y+1)*b.w+x])+
        Number(!!b.floor[y*b.w+x-1])+Number(!!b.floor[y*b.w+x+1]);
      if(adjacent>=2)openings.push([x,y]);
    }
    const carved=[];
    const openCount=1+Math.floor(random()*3);
    for(let t=0;t<openCount&&openings.length;t++){
      const [x,y]=openings.splice(Math.floor(random()*openings.length),1)[0];grid[y][x]=' ';carved.push([x,y]);
    }
    const boxSet=new Set(boxes);
    for(let i=0;i<b.w*b.h;i++)if(grid[Math.floor(i/b.w)][i%b.w]!=='#'){
      grid[Math.floor(i/b.w)][i%b.w]=i===p?(b.goalSet.has(i)?'+':'@'):boxSet.has(i)?
        (b.goalSet.has(i)?'*':'$'):b.goalSet.has(i)?'.':' ';
    }
    let out=grid.map(r=>r.join('')),board=E.parse(out);
    let check=new E.HintSearch(board,board.initial,1);
    if(check.heuristic(board.initial.boxes)<floor-3){
      for(const [x,y] of carved)grid[y][x]='#';
      out=grid.map(r=>r.join(''));board=E.parse(out);
    }
    const route=startWalk.slice();
    for(const op of ops.slice().reverse()){
      route.push((op.dir+2)%4);
      for(const d of op.walk.slice().reverse())route.push((d+2)%4);
    }
    route.push(...basePath);
    replay=E.copy(board.initial);const solution=[];
    for(const d of route){
      if(E.won(board,replay))break;
      const next=E.move(board,replay,d);
      if(!next)throw new Error('Invalid reverse solution');
      solution.push(d);replay=next;
    }
    if(!E.won(board,replay))throw new Error('Unsolved reverse solution');
    const solver=new E.HintSearch(board,board.initial,700,true);
    const lower=solver.heuristic(board.initial.boxes);
    let result;do{result=solver.step(100);}while(result.status==='searching');
    const certified=result.status==='solved';
    return {rows:out,par:certified?result.pushes:replay.pushes,certified,
      lower,solution:certified?result.solution:solution,endless:true};
  }
  function generate(index,levels){
    if(!Number.isSafeInteger(index)||index<levels.length||index>=LIMIT)throw new Error('Invalid endless stage');
    const round=index-levels.length,random=rng(mix(Math.imul(index+1,0x45d9f3b)^Math.imul(Math.floor(index/4294967296),0x27d4eb2d)^0x6a09e667^VERSION));
    const target=Math.min(48,42+Math.floor(round/18));
    const pool=bases.filter(v=>levels[v.index].par>=target-2);
    let best=null,bestScore=-Infinity;
    for(let trial=0;trial<4;trial++){
      const base=pool[Math.floor(random()*pool.length)],v=candidate(base,levels,random);
      // Prefer a certified puzzle near the target. An uncertified puzzle still
      // has a replayed solution and uses that solution as its move target.
      const estimate=v.certified?v.par:v.lower;
      const score=-Math.abs(estimate-target)+(v.certified?1.5:0)+random()*.3;
      if(score>bestScore){best=v;bestScore=score;}
      if(v.certified&&Math.abs(v.par-target)<=1)break;
    }
    const allowance=Math.ceil(best.par*(6-Math.min(1.5,round/180))+8);
    return {...best,movePar:Math.max(12,allowance,best.solution.length)};
  }
  root.DepotEndless={generate,LIMIT,VERSION};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.DepotEndless;
})(globalThis);
