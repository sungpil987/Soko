/* 32 × 32 hand-painted pixel tiles. Every mark is an integer-sized rectangle. */
(function(root){
  'use strict';
  const T=32;
  const palettes=[
    ['#b89969','#b29464','#94784f','#d4b783','#806341','#604731','#8e6946','#ad8456','#d6ab71','#edc48a','#493c35'],
    ['#93a78b','#8da286','#768d72','#b0c3a0','#647b68','#40594e','#597466','#76937d','#9bb79a','#c4d4b0','#354b43'],
    ['#8ca5b5','#869fb0','#6b8598','#adc4ce','#596e85','#394c64','#526c83','#718aa0','#9db0c4','#c4d4dd','#2d3d52'],
    ['#a793b2','#a18cab','#877397','#c3afd0','#725f82','#4e415e','#6c5a7c','#897598','#b09abd','#d5c0d6','#3b3349'],
    ['#b38d72','#ad876f','#936e5c','#d0aa89','#805b50','#5b403e','#79534a','#996d5b','#c99379','#ebbb96','#493336'],
    ['#a3a386','#9d9e80','#82866c','#c0c19f','#6f775e','#48533f','#65704e','#828d68','#a4ac84','#c9c9a5','#374333'],
    ['#90afb0','#89a9ab','#718e96','#b1ccca','#5d7788','#394e64','#536d80','#7292a0','#9fbac1','#c5d9d4','#2d4053'],
    ['#b08e99','#aa8994','#926e82','#caaab2','#805e76','#573d52','#73516a','#946c83','#bd96a5','#dfb9bb','#443145']
  ].map(a=>Object.fromEntries(['floor','alt','seam','grain','rim','edge','wall','face','cap','shine','void'].map((k,i)=>[k,a[i]])));
  function rect(c,col,x,y,w,h){c.fillStyle=col;c.fillRect(x,y,w,h);}
  function rows(c,col,x,y,spans){
    for(let i=0;i<spans.length;i++){const w=spans[i];if(w)rect(c,col,x+(32-w)/2,y+i*2,w,2);}
  }
  function socket(c,x,y,p){
    // Recessed, octagonal brass floor socket.
    rows(c,'#59402d',x,y+4,[10,16,20,22,24,24,24,24,22,20,16,10]);
    rows(c,'#d69a4c',x,y+5,[8,14,18,20,22,22,22,22,20,18,14,8]);
    rows(c,'#f6cb76',x,y+7,[8,14,18,18,18,18,18,18,14,8]);
    rows(c,'#84603c',x,y+9,[8,12,14,14,14,14,12,8]);
    rows(c,p.rim,x,y+11,[6,10,10,10,10,6]);
    rect(c,'#ffe2a0',x+9,y+7,7,2);
    rect(c,'#e8b45c',x+14,y+14,4,2);rect(c,'#e8b45c',x+15,y+12,2,6);
    for(const [a,b] of [[5,14],[25,14],[14,5],[14,25]])rect(c,'#74482c',x+a,y+b,2,2);
  }
  function tileLayer(b,theme){
    const p=palettes[theme%palettes.length],cv=document.createElement('canvas');
    cv.width=b.w*T;cv.height=b.h*T;const c=cv.getContext('2d');
    function floor(x,y){return x>=0&&y>=0&&x<b.w&&y<b.h&&!!b.floor[y*b.w+x];}
    for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){
      const i=y*b.w+x,X=x*T,Y=y*T,seed=(x*73+y*41+x*y*19)>>>0;
      const R=(col,a,d,w,h)=>rect(c,col,X+a,Y+d,w,h);
      if(b.floor[i]){
        R(p.floor,0,0,32,32);
        // Worn square slabs with offset joints and fine mineral flecks.
        if(seed%3===0)R(p.alt,1,1,30,30);
        R(p.seam,0,30,32,2);R(p.seam,30,0,2,32);
        R(p.grain,1,1,28,1);R(p.grain,1,2,1,26);
        R(p.seam,3,3,1,1);R(p.grain,26,26,2,1);
        for(let k=0;k<5;k++){
          const a=3+((seed*13+k*17)%25),d=4+((seed*7+k*11)%24);
          R(k%3===0?p.seam:p.grain,a,d,k%2?2:1,1);
        }
        if(seed%4===0){R(p.seam,5,20,5,1);R(p.seam,9,21,2,2);R(p.grain,6,22,3,1);}
        if(!floor(x,y-1)){R(p.rim,0,0,32,3);R(p.seam,0,3,32,2);}
        if(!floor(x-1,y)){R(p.rim,0,0,3,32);R(p.seam,3,0,2,30);}
        if(b.goalSet.has(i))socket(c,X,Y,p);
      }else{
        R(p.void,0,0,32,32);
        // Leave deep spaces dark. Only exposed walls get masonry and trim.
        const near=floor(x-1,y)||floor(x+1,y)||floor(x,y-1)||floor(x,y+1)||
          floor(x-1,y-1)||floor(x+1,y-1)||floor(x-1,y+1)||floor(x+1,y+1);
        if(!near){if(seed%4===0)R(p.edge,7,8,2,2);continue;}
        R(p.edge,0,0,32,32);R(p.wall,1,1,30,30);
        R(p.cap,1,1,30,8);R(p.shine,2,1,27,2);R(p.face,2,6,27,2);
        R(p.edge,0,9,32,2);R(p.face,1,11,30,8);
        R(p.wall,1,17,30,2);R(p.edge,0,19,32,2);
        R(p.face,1,21,30,7);R(p.wall,1,27,30,3);R(p.edge,0,30,32,2);
        const j=y%2?10:21;
        R(p.edge,j,11,2,8);R(p.cap,j+2,12,1,5);
        R(p.edge,32-j,21,2,8);R(p.cap,33-j,22,1,4);
        R(p.cap,4,12,4,1);R(p.wall,5,15,2,1);
        if(seed%3===0){R(p.cap,23,23,3,1);R(p.wall,22,25,2,1);}
        // Square rivets and a warm brass reinforcement at intervals.
        if((x+2*y)%5===0){
          R(p.edge,4,3,4,4);R(p.shine,5,3,2,2);
          R(p.edge,24,3,4,4);R(p.shine,25,3,2,2);
        }
        if(floor(x,y+1)){R(p.edge,0,28,32,4);R(p.cap,2,27,28,2);}
        if(floor(x-1,y)){R(p.shine,0,3,2,24);R(p.edge,2,27,2,4);}
        if(floor(x+1,y)){R(p.edge,29,1,3,30);}
      }
    }
    return cv;
  }
  function ball(c,x,y,placed){
    x=Math.round(x);y=Math.round(y);
    const R=(col,a,b,w,h)=>rect(c,col,x+a,y+b,w,h);
    R('#514b3d',5,27,23,3);R('#665640',8,30,17,1);
    rows(c,'#142f49',x,y+3,[10,16,20,24,26,26,26,26,24,20,16,10]);
    rows(c,'#146188',x,y+5,[10,16,20,22,24,24,24,22,20,16]);
    rows(c,'#218db4',x,y+6,[8,14,18,20,22,22,20,18,14,8]);
    R('#35afd1',8,9,12,3);R('#55c9df',10,8,8,3);R('#99ebed',9,11,5,3);
    R('#e0fff1',11,9,4,2);R('#c1f8ef',8,14,3,2);
    R('#18789d',22,14,3,6);R('#14567c',19,21,5,3);R('#16496d',12,24,8,2);
    R('#58b8cf',13,20,5,2);R('#8bd7dc',15,19,4,1);
    if(placed){R('#ffe19a',23,5,3,2);R('#ffe19a',24,4,1,4);R('#f7c86e',5,23,2,2);}
  }
  function hero(c,x,y,dir,walk){
    x=Math.round(x);y=Math.round(y);
    const R=(col,a,b,w,h)=>rect(c,col,x+a,y+b,w,h);
    const ink='#302a36',dark='#693738',red='#c94737',lit='#fa7650',gold='#f3bc61',
      skin='#edaa70',pale='#ffd197',sShade='#b96d4d',den='#256b7c',denHi='#4195a0',boot='#49353a';
    R('#584736',6,28,21,3);R('#715739',9,30,15,1);
    const stride=walk?2:0;
    R(ink,8,22,7,6+stride);R(ink,18,22,7,6-stride);
    R(den,9,23,5,4+stride);R(denHi,10,23,2,3+stride);
    R(den,19,23,5,4-stride);
    R(boot,6,27+stride,9,3);R(boot,18,27-stride,9,3);
    R('#97705a',7,27+stride,5,1);R('#97705a',19,27-stride,5,1);
    R(ink,6,16,21,8);R(ink,4,17,4,6);R(ink,25,17,4,6);
    R(red,7,17,19,6);R(lit,6,18,4,4);R(dark,24,18,3,5);
    R(skin,5,22,4,3);R(sShade,24,22,4,3);
    R(den,11,17,4,7);R(den,19,17,4,7);R(den,13,21,8,4);
    R(denHi,14,22,6,2);R(gold,12,18,2,2);R(gold,20,18,2,2);
    R(ink,7,7,19,10);R(ink,5,10,3,5);R(ink,25,10,3,5);
    R(sShade,8,9,17,7);R(skin,9,9,15,7);R(pale,10,10,11,4);
    if(dir===0){
      R(dark,8,11,17,5);R(red,9,10,15,4);R(lit,11,11,8,1);
    }else if(dir===1||dir===3){
      const right=dir===1;
      R(dark,right?9:21,11,3,5);R(ink,right?21:10,11,2,3);
      R(pale,right?23:7,13,3,2);R(sShade,right?19:12,15,3,1);
    }else{
      R(ink,11,11,2,3);R(ink,20,11,2,3);R(sShade,15,15,4,1);
    }
    // Stepped cap silhouette, stitching and a directional brim.
    R(ink,9,3,15,2);R(ink,6,5,21,5);R(dark,7,7,19,3);
    R(red,8,5,17,4);R(red,10,4,13,3);R(lit,11,4,8,2);
    R(lit,9,6,4,2);R(gold,21,5,2,2);
    const bx=dir===3?4:dir===1?9:7, bw=dir===1||dir===3?20:19;
    R(ink,bx,9,bw,2);R(red,bx+1,9,bw-2,1);
    R('#e98152',bx+2,9,5,1);
  }
  function draw(c,b,s,layer,anim,hint,time,facing=2){
    c.imageSmoothingEnabled=false;c.drawImage(layer,0,0);
    const xy=i=>[i%b.w*T,Math.floor(i/b.w)*T];
    let px,py,face=anim?anim.dir:facing;
    if(anim){
      const a=xy(anim.from.p),z=xy(s.p),t=1-Math.pow(1-anim.t,2);
      px=a[0]+(z[0]-a[0])*t;py=a[1]+(z[1]-a[1])*t;
      const pushed=s.pushes>anim.from.pushes,dest=pushed?b.step(s.p,anim.dir):-1;
      for(const box of s.boxes)if(box!==dest){const [x,y]=xy(box);ball(c,x,y,b.goalSet.has(box));}
      if(pushed){const a=xy(s.p),z=xy(dest);ball(c,a[0]+(z[0]-a[0])*t,a[1]+(z[1]-a[1])*t,b.goalSet.has(dest)&&t>.85);}
    }else{
      [px,py]=xy(s.p);
      for(const box of s.boxes){const [x,y]=xy(box);ball(c,x,y,b.goalSet.has(box));}
    }
    if(hint>=0){
      const n=b.step(s.p,hint);
      if(n>=0){
        const [x,y]=xy(n),col=Math.floor(time/250)%2?'#ffcf6a':'#fff1b4';
        for(const [a,d,dx,dy] of [[2,2,1,1],[30,2,-1,1],[2,30,1,-1],[30,30,-1,-1]]){
          rect(c,col,x+a+(dx<0?-7:0),y+d+(dy<0?-2:0),7,2);
          rect(c,col,x+a+(dx<0?-2:0),y+d+(dy<0?-7:0),2,7);
        }
      }
    }
    hero(c,px,py,face,!!anim&&anim.t>.2&&anim.t<.8);
  }
  root.DepotArt={tileLayer,draw,T};
})(globalThis);
