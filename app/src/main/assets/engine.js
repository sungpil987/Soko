/* Pure Sokoban rules. All positions are row-major cell indices. */
(function (root) {
  'use strict';
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  function parse(rows) {
    const w = rows[0].length, h = rows.length;
    if (rows.some(r => r.length !== w)) throw new Error('Uneven board');
    const floor = new Uint8Array(w * h), goals = [], boxes = [];
    let p = -1;
    [...rows.join('')].forEach((c, i) => {
      if (c !== '#') floor[i] = 1;
      if ('.*+'.includes(c)) goals.push(i);
      if ('$*'.includes(c)) boxes.push(i);
      if ('@+'.includes(c)) p = i;
    });
    if (p < 0 || !boxes.length || boxes.length !== goals.length) throw new Error('Invalid board');
    function step(i, d) {
      const x = i % w + DX[d], y = Math.floor(i / w) + DY[d];
      return x >= 0 && x < w && y >= 0 && y < h && floor[y*w+x] ? y*w+x : -1;
    }
    const distances = goals.map(g => {
      const dist = new Int16Array(w*h); dist.fill(-1); dist[g] = 0;
      const q = [g];
      for (let k=0; k<q.length; k++) for (let d=0; d<4; d++) {
        const n = step(q[k], d), support = n < 0 ? -1 : step(n, d);
        if (n >= 0 && support >= 0 && dist[n] < 0) {
          dist[n] = dist[q[k]] + 1; q.push(n);
        }
      }
      return dist;
    });
    return {w,h,floor,goals,goalSet:new Set(goals),step,distances,
      initial:{p,boxes:boxes.sort((a,b)=>a-b),moves:0,pushes:0}};
  }
  function copy(s) { return {p:s.p, boxes:s.boxes.slice(), moves:s.moves, pushes:s.pushes}; }
  function won(b, s) { return s.boxes.every(x => b.goalSet.has(x)); }
  function move(b, s, d) {
    if (!Number.isInteger(d) || d < 0 || d > 3 || won(b,s)) return null;
    const n = b.step(s.p,d);
    if (n < 0) return null;
    const index = s.boxes.indexOf(n), boxes = s.boxes.slice();
    if (index >= 0) {
      const dest = b.step(n,d);
      if (dest < 0 || boxes.includes(dest)) return null;
      boxes[index] = dest; boxes.sort((a,c)=>a-c);
    }
    return {p:n, boxes, moves:s.moves+1, pushes:s.pushes+(index>=0?1:0)};
  }
  // Flood fill also records the first direction for each reachable square.
  function reach(b, p, boxes) {
    const blocked = new Set(boxes), first = new Int8Array(b.w*b.h); first.fill(-2);
    const q = [p]; first[p] = -1; let min = p;
    for (let k=0; k<q.length; k++) {
      const cur=q[k]; if (cur<min) min=cur;
      for (let d=0; d<4; d++) {
        const n=b.step(cur,d);
        if (n>=0 && first[n]===-2 && !blocked.has(n)) {
          first[n]=cur===p?d:first[cur]; q.push(n);
        }
      }
    }
    return {first,min};
  }
  function walkPath(b, s, dest) {
    if (dest===s.p) return [];
    const blocked=new Set(s.boxes), prev=new Int32Array(b.w*b.h); prev.fill(-2);
    const dir=new Int8Array(b.w*b.h), q=[s.p]; prev[s.p]=-1;
    for (let k=0; k<q.length; k++) {
      const p=q[k];
      for (let d=0; d<4; d++) {
        const n=b.step(p,d);
        if (n<0 || blocked.has(n) || prev[n]!==-2) continue;
        prev[n]=p; dir[n]=d; q.push(n);
        if (n===dest) {
          const path=[]; let cur=n;
          while (prev[cur]!==-1) { path.push(dir[cur]); cur=prev[cur]; }
          return path.reverse();
        }
      }
    }
    return null;
  }
  // A filled 2×2 block containing an unplaced ball can never be moved.
  function frozenSquare(b,boxes,at){
    const x=at%b.w,y=Math.floor(at/b.w),occupied=new Set(boxes);
    for(let oy=-1;oy<=0;oy++) for(let ox=-1;ox<=0;ox++){
      let full=true, bad=false;
      for(let dy=0;dy<2;dy++) for(let dx=0;dx<2;dx++){
        const xx=x+ox+dx, yy=y+oy+dy, i=yy*b.w+xx;
        if(xx<0||xx>=b.w||yy<0||yy>=b.h||!b.floor[i]) continue;
        if(!occupied.has(i)) full=false;
        else if(!b.goalSet.has(i)) bad=true;
      }
      if(full&&bad) return true;
    }
    return false;
  }
  class Heap {
    constructor() { this.a=[]; }
    better(a,b) { return a.f<b.f || (a.f===b.f && a.g>b.g); }
    push(v) {
      const a=this.a; let i=a.length; a.push(v);
      while(i>0) { const p=(i-1)>>1; if(!this.better(v,a[p])) break; a[i]=a[p]; i=p; }
      a[i]=v;
    }
    pop() {
      const a=this.a, top=a[0], end=a.pop();
      if(a.length) {
        let i=0;
        while(true) {
          let j=i*2+1; if(j>=a.length) break;
          if(j+1<a.length && this.better(a[j+1],a[j])) j++;
          if(!this.better(a[j],end)) break;
          a[i]=a[j]; i=j;
        }
        a[i]=end;
      }
      return top;
    }
    get length() { return this.a.length; }
  }
  // A* on pushes, with minimum matching of boxes to static reverse-push distances.
  class HintSearch {
    constructor(b,s,limit=20000,trace=false) {
      this.trace=trace; this.start=copy(s); this.b=b; this.limit=limit; this.expanded=0;
      this.heap=new Heap(); this.seen=new Map(); this.cache=new Map();
      const boxes=s.boxes.slice().sort((a,c)=>a-c), area=reach(b,s.p,boxes);
      const key=boxes.join(',')+'|'+area.min, h=this.heuristic(boxes);
      this.seen.set(key,0);
      this.heap.push({p:s.p,boxes,g:0,f:h,first:-1,key});
    }
    heuristic(boxes) {
      const key=boxes.join(',');
      if(this.cache.has(key)) return this.cache.get(key);
      const ds=this.b.distances, n=boxes.length, size=1<<n;
      // Minimum assignment in O(n * 2^n), including boards with six balls.
      const dp=new Float64Array(size); dp.fill(Infinity); dp[0]=0;
      for(let mask=0;mask<size-1;mask++){
        if(!Number.isFinite(dp[mask])) continue;
        let i=0, bits=mask;
        while(bits){bits&=bits-1;i++;}
        for(let j=0;j<n;j++){
          const v=ds[j][boxes[i]], bit=1<<j;
          if(!(mask&bit)&&v>=0&&dp[mask]+v<dp[mask|bit]) dp[mask|bit]=dp[mask]+v;
        }
      }
      const best=dp[size-1];
      this.cache.set(key,best); return best;
    }
    step(budget=100) {
      const b=this.b;
      while(this.heap.length && budget-->0 && this.expanded<this.limit) {
        const n=this.heap.pop();
        if(this.seen.get(n.key)!==n.g) continue;
        if(n.boxes.every(x=>b.goalSet.has(x))){
          const result={status:'solved',dir:n.first,pushes:n.g};
          if(this.trace){
            const pushes=[];let node=n;
            while(node.parent){pushes.push({at:node.p,dir:node.dir});node=node.parent;}
            pushes.reverse();
            let state=copy(this.start),path=[];
            for(const push of pushes){
              const support=b.step(push.at,(push.dir+2)%4),walk=walkPath(b,state,support);
              if(!walk)throw new Error('Invalid traced path');
              for(const d of walk.concat(push.dir)){
                const next=move(b,state,d);
                if(!next)throw new Error('Invalid traced move');
                path.push(d);state=next;
              }
            }
            result.solution=path;
          }
          return result;
        }
        this.expanded++;
        const area=reach(b,n.p,n.boxes);
        for(let i=0;i<n.boxes.length;i++) for(let d=0;d<4;d++) {
          const box=n.boxes[i], dest=b.step(box,d), support=b.step(box,(d+2)%4);
          if(dest<0 || n.boxes.includes(dest) || support<0 || area.first[support]===-2) continue;
          const boxes=n.boxes.slice(); boxes[i]=dest; boxes.sort((a,c)=>a-c);
          if(frozenSquare(b,boxes,dest)) continue;
          const h=this.heuristic(boxes); if(!Number.isFinite(h)) continue;
          const nextArea=reach(b,box,boxes), key=boxes.join(',')+'|'+nextArea.min, g=n.g+1;
          if(this.seen.has(key) && this.seen.get(key)<=g) continue;
          this.seen.set(key,g);
          const first=n.first>=0?n.first:(support===n.p?d:area.first[support]);
          const child={p:box,boxes,g,f:g+h,first,key};
          if(this.trace){child.parent=n;child.dir=d;}
          this.heap.push(child);
        }
      }
      if(!this.heap.length) return {status:'impossible'};
      if(this.expanded>=this.limit) return {status:'limit'};
      return {status:'searching'};
    }
  }
  root.SokoEngine={parse,copy,move,won,reach,walkPath,HintSearch};
  if(typeof module!=='undefined' && module.exports) module.exports=root.SokoEngine;
})(globalThis);
