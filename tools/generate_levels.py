"""Deterministic, offline level builder. Reverse pushes guarantee solvability.
A* verifies every shipped board and records its minimum push count.
Run: python3 tools/generate_levels.py
"""
import heapq
import itertools
import json
import random
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Interior pillars are given as (x, y), with a one-cell outer wall.
TEMPLATES = [
 (7, 6, []),
 (8, 7, [(3,3),(4,3)]),
 (8, 7, [(2,2),(5,4)]),
 (9, 7, [(4,2),(4,3),(4,4)]),
 (9, 8, [(3,3),(3,4),(5,3),(5,4)]),
 (9, 8, [(2,3),(3,3),(5,4),(6,4)]),
 (9, 8, [(4,2),(3,4),(5,4),(4,5)]),
 (9, 8, [(2,2),(2,3),(5,4),(6,4)]),
 (10, 8, [(3,2),(3,3),(6,4),(6,5)]),
 (10, 8, [(2,4),(3,4),(6,3),(7,3)]),
 (10, 9, [(3,2),(4,2),(5,2),(6,2),(3,6),(4,6),(5,6),(6,6)]),
 (10, 9, [(3,3),(4,3),(5,3),(6,3),(3,5),(6,5)]),
 (10, 9, [(2,2),(3,2),(6,2),(7,2),(4,4),(5,4),(2,6),(7,6)]),
 (10, 9, [(2,3),(3,3),(6,3),(7,3),(3,5),(6,5)]),
 (10, 9, [(3,2),(6,2),(3,4),(6,4),(3,6),(6,6)]),
 (11, 9, [(3,2),(4,2),(6,2),(7,2),(3,5),(4,5),(6,5),(7,5)]),
 (11, 9, [(2,3),(3,3),(5,3),(7,3),(8,3),(5,5),(4,6),(6,6)]),
 (11, 10, [(3,2),(7,2),(3,3),(7,3),(5,4),(5,5),(3,6),(7,6)]),
 (11, 10, [(2,3),(3,3),(4,3),(6,5),(7,5),(8,5),(3,7),(7,2)]),
 (11, 10, [(3,2),(4,2),(6,2),(7,2),(3,5),(4,5),(6,5),(7,5),(5,7)]),
 (11, 10, [(2,2),(3,2),(5,3),(5,4),(7,2),(8,2),(2,6),(3,6),(7,6),(8,6)]),
 (11, 10, [(3,3),(4,3),(7,3),(2,5),(3,5),(6,5),(7,5),(5,7)]),
]
DIRS = [(0,-1),(1,0),(0,1),(-1,0)]

def board(w,h, pillars):
    walls = {y*w+x for y in range(h) for x in range(w)
             if x in (0,w-1) or y in (0,h-1) or (x,y) in pillars}
    floor = set(range(w*h)) - walls
    def step(i,d):
        x,y=i%w+DIRS[d][0],i//w+DIRS[d][1]
        return y*w+x if 0<=x<w and 0<=y<h and y*w+x in floor else -1
    return floor, step

def reachable(p, boxes, step):
    seen={p}; todo=[p]
    for q in todo:
        for d in range(4):
            n=step(q,d)
            if n!=-1 and n not in boxes and n not in seen:
                seen.add(n); todo.append(n)
    return seen

def goal_dist(goal, step):
    dist={goal:0}; todo=[goal]
    for q in todo:
        for d in range(4):
            n=step(q,d)
            support=step(n,d) if n!=-1 else -1
            if n!=-1 and support!=-1 and n not in dist:
                dist[n]=dist[q]+1; todo.append(n)
    return dist

def solve(p, boxes, goals, step, cap=18000):
    ds=[goal_dist(g,step) for g in goals]
    perms=list(itertools.permutations(range(len(goals))))
    cache={}
    def heuristic(b):
        if b not in cache:
            cache[b]=min(sum(ds[j].get(b[i],9999) for i,j in enumerate(perm)) for perm in perms)
        return cache[b]
    b=tuple(sorted(boxes))
    start=(b,min(reachable(p,set(b),step)))
    q=[(heuristic(b),0,0,p,b)]
    seen={start:0}; serial=0; expanded=0
    while q and expanded<cap:
        _,cost,_,p,b=heapq.heappop(q)
        bs=set(b)
        area=reachable(p,bs,step)
        key=(b,min(area))
        if cost!=seen.get(key): continue
        if bs==set(goals): return cost
        expanded+=1
        for box in b:
            for d in range(4):
                dest=step(box,d); support=step(box,(d+2)%4)
                if dest==-1 or dest in bs or support not in area: continue
                if not any(dest in dist for dist in ds): continue
                nb=tuple(sorted((bs-{box})|{dest}))
                h=heuristic(nb)
                if h>=9999: continue
                nk=(nb,min(reachable(box,set(nb),step)))
                nc=cost+1
                if nc>=seen.get(nk,10**9): continue
                seen[nk]=nc; serial+=1
                heapq.heappush(q,(nc+h,nc,serial,box,nb))
    return None

def scramble(goals, floor, step, rng, count):
    boxes=set(goals)
    p=rng.choice(sorted(floor-boxes))
    # Walk freely to a position from which a reverse push is legal.
    visited={(tuple(sorted(boxes)),p)}
    for _ in range(count):
        area=reachable(p,boxes,step); choices=[]
        for b in sorted(boxes):
            for d in range(4):
                near=step(b,d)
                far=step(near,d) if near!=-1 else -1
                if near not in area or far==-1 or far in boxes: continue
                nb=(boxes-{b})|{near}
                key=(tuple(sorted(nb)),far)
                if key in visited: continue
                # Favor moving balls away from their goal while retaining variety.
                score=(len(nb-set(goals))-len(boxes-set(goals)))*1.5
                weight=max(0.2, 1.8+score)
                choices.append((weight,nb,far,key))
        if not choices: break
        _,boxes,p,key=rng.choices(choices,weights=[x[0] for x in choices],k=1)[0]
        visited.add(key)
    return p,boxes

def encode(w,h,floor,p,boxes,goals):
    out=[]
    for y in range(h):
        row=''
        for x in range(w):
            i=y*w+x
            row += ('#' if i not in floor else
                    '+' if i==p and i in goals else '@' if i==p else
                    '*' if i in boxes and i in goals else '$' if i in boxes else
                    '.' if i in goals else ' ')
        out.append(row)
    return out

INTRO = [
 ["#######","#     #","#@ $ .#","#     #","#######"],
 ["#######","#  .  #","#  $  #","# @   #","#     #","#######"],
 ["########","#   .  #","#   $  #","# @    #","#  $ . #","#      #","########"],
 ["########","# .    #","# $ ## #","#   $ .#","#  @   #","#      #","########"],
]

def parse(rows):
    w=len(rows[0]); h=len(rows)
    assert all(len(r)==w for r in rows), rows
    floor={i for i,c in enumerate(''.join(rows)) if c!='#'}
    pillars=[(x,y) for y,row in enumerate(rows) for x,c in enumerate(row) if c=='#' and 0<x<w-1 and 0<y<h-1]
    _,step=board(w,h,pillars)
    s=''.join(rows)
    p=next(i for i,c in enumerate(s) if c in '@+')
    boxes={i for i,c in enumerate(s) if c in '$*'}
    goals={i for i,c in enumerate(s) if c in '.*+'}
    return w,h,floor,step,p,boxes,goals

def main():
    levels=[]
    for rows in INTRO:
        w,h,floor,step,p,boxes,goals=parse(rows)
        opt=solve(p,boxes,goals,step)
        assert opt is not None and opt>0
        levels.append({'rows':rows,'par':opt})
    used=set(''.join(x['rows']) for x in levels)
    for n in range(4,48):
        rng=random.Random(71100+n*181)
        chapter=n//12
        count=2 if n<24 else 3 if n<40 else 4
        if n==4: count=2
        choices=([0,1,2,3,4,5,6,7] if chapter==0 else
                 [3,4,5,6,7,8,9,10,11,12,13,14] if chapter==1 else
                 [8,9,10,11,12,13,14,15,16,17,18] if chapter==2 else
                 list(range(15,len(TEMPLATES))))
        best=None
        # Choose a verified solution near the desired difficulty.
        target=(3+n//3 if n<12 else 6+(n-12)//2 if n<24 else 10+(n-24)//2 if n<36 else 13+(n-36)//2)
        for attempt in range(60):
            w,h,pillars=TEMPLATES[rng.choice(choices)]
            floor,step=board(w,h,pillars)
            if len(reachable(min(floor),set(),step))!=len(floor): continue
            candidates=[c for c in sorted(floor) if len(goal_dist(c,step))>=5]
            if len(candidates)<count: continue
            goals=set()
            for c in rng.sample(candidates,len(candidates)):
                if all(abs(c%w-g%w)+abs(c//w-g//w)>=2 for g in goals):
                    goals.add(c)
                    if len(goals)==count: break
            if len(goals)!=count: continue
            p,boxes=scramble(goals,floor,step,rng,8+target*2+rng.randrange(12))
            if boxes==goals or len(boxes-goals)<min(2,count): continue
            rows=encode(w,h,floor,p,boxes,goals)
            if ''.join(rows) in used: continue
            opt=solve(p,boxes,goals,step,cap=9000 if count>=3 else 3500)
            if opt is None or opt<2: continue
            rank=abs(opt-target)
            if best is None or rank<best[0]: best=(rank,rows,opt)
            if rank<=2: break
        if best is None: raise RuntimeError(f'No verified level {n+1}')
        _,rows,opt=best
        used.add(''.join(rows))
        levels.append({'rows':rows,'par':opt})
        print(f'{n+1:02d}: {len(rows[0])}x{len(rows)} {count} balls, {opt} pushes',flush=True)
    # Curated reverse-generated boards with additional box-order constraints.
    levels[36:] = json.loads((ROOT/'tools/challenge-levels.json').read_text())
    out=ROOT/'app/src/main/assets/levels.js'
    out.write_text('/* Original, solver-verified levels. */\n'
                   'globalThis.SOKO_LEVELS = '+json.dumps(levels,ensure_ascii=False,separators=(',',':'))+';\n'
                   'if (typeof module !== "undefined") module.exports = globalThis.SOKO_LEVELS;\n')
    print(f'Wrote {len(levels)} levels to {out}')

if __name__=='__main__': main()
