/* Hand-drawn, low-resolution tiles and sprites. Rendered at 24 pixels per tile. */
(function(root){
  'use strict';
  const T=24;
  const palettes=[
    {floor:'#d9b981',alt:'#d5b47d',seam:'#bb975f',fleck:'#edcf99',wall:'#425961',top:'#738890',edge:'#293c44',light:'#95a6a5',brick:'#526971',socket:'#ab5739',ring:'#f7d58b'},
    {floor:'#adc2a5',alt:'#a8bda0',seam:'#89a18a',fleck:'#c7d8bc',wall:'#3e5d58',top:'#6c8a78',edge:'#293e3d',light:'#91aa94',brick:'#506e62',socket:'#9b5737',ring:'#f5d08a'},
    {floor:'#a1b6c8',alt:'#9aafc3',seam:'#8097ae',fleck:'#c0d3df',wall:'#435870',top:'#70849c',edge:'#2b3d52',light:'#93a5ba',brick:'#536981',socket:'#9c523b',ring:'#f4cf8a'},
    {floor:'#bbaac5',alt:'#b4a1bf',seam:'#9b87a7',fleck:'#d7c5dd',wall:'#594e68',top:'#81738f',edge:'#3b314b',light:'#a596ad',brick:'#695d77',socket:'#94523d',ring:'#f6d18c'},
    {floor:'#c5a589',alt:'#bfa087',seam:'#a38370',fleck:'#dfbea0',wall:'#624c49',top:'#92706a',edge:'#402f35',light:'#ad8980',brick:'#745752',socket:'#843f36',ring:'#f6d18c'},
    {floor:'#b5b59a',alt:'#adad93',seam:'#929378',fleck:'#d3d2b4',wall:'#525d48',top:'#7e8967',edge:'#343e35',light:'#a0a784',brick:'#657155',socket:'#905039',ring:'#f6d18c'},
    {floor:'#a7c4c7',alt:'#9ebdc1',seam:'#819fa8',fleck:'#c6dedb',wall:'#3b5667',top:'#668498',edge:'#263c51',light:'#91adba',brick:'#4c6a7d',socket:'#99553a',ring:'#f6d18c'},
    {floor:'#c7a7ad',alt:'#bf9fa8',seam:'#a38395',fleck:'#e0c2c5',wall:'#604755',top:'#8b6878',edge:'#3d303f',light:'#ac8996',brick:'#745564',socket:'#864539',ring:'#f6d18c'}
  ];
  function rect(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function tileLayer(board,theme){
    const p=palettes[theme], canvas=document.createElement('canvas');
    canvas.width=board.w*T; canvas.height=board.h*T;
    const c=canvas.getContext('2d');
    for(let y=0;y<board.h;y++) for(let x=0;x<board.w;x++){
      const i=y*board.w+x, X=x*T, Y=y*T, seed=(x*31+y*47+x*y*7)%97;
      if(board.floor[i]){
        rect(c,seed%3===0?p.alt:p.floor,X,Y,T,T);
        rect(c,p.seam,X,Y+23,24,1); rect(c,p.seam,X+23,Y,1,24);
        rect(c,p.fleck,X+2,Y+2,2,1);
        if(seed%2===0) {rect(c,p.fleck,X+15+(seed%4),Y+15,2,1);rect(c,p.seam,X+16,Y+17,1,1);}
        if(seed%5===0) {rect(c,p.seam,X+5,Y+17,3,1);rect(c,p.fleck,X+7,Y+18,2,1);}
        // A one-pixel inset shadow grounds each wall against the floor.
        if(y>0&&!board.floor[i-board.w]) {rect(c,p.seam,X,Y,24,2);rect(c,p.seam,X,Y+2,24,1);}
        if(x>0&&!board.floor[i-1]) rect(c,p.seam,X,Y,2,24);
        if(board.goalSet.has(i)) socket(c,X,Y,p);
      }else{
        rect(c,p.edge,X,Y,T,T);
        rect(c,p.wall,X+1,Y+1,22,22);
        rect(c,p.top,X+1,Y+1,22,5);
        rect(c,p.light,X+2,Y+1,19,1);
        rect(c,p.edge,X+1,Y+6,22,2);
        rect(c,p.brick,X+2,Y+8,20,6);
        rect(c,p.edge,X+1,Y+15,22,1);
        const joint=(y%2===0?9:16);
        rect(c,p.edge,X+joint,Y+8,2,7);
        rect(c,p.top,X+joint+2,Y+9,1,4);
        rect(c,p.brick,X+2,Y+17,20,4);
        rect(c,p.edge,X+(y%2===0?17:7),Y+17,1,5);
        if(seed%3===0) rect(c,p.light,X+4,Y+10,2,1);
        // Strong rim on the exposed sides.
        if(x>0&&board.floor[i-1]) {rect(c,p.light,X,Y+2,2,18);rect(c,p.edge,X,Y+20,2,3);}
        if(x<board.w-1&&board.floor[i+1]) rect(c,p.edge,X+22,Y,2,24);
        if(y<board.h-1&&board.floor[i+board.w]){
          rect(c,p.edge,X,Y+21,24,3);rect(c,p.top,X+2,Y+20,20,1);
        }
      }
    }
    return canvas;
  }
  function socket(c,x,y,p){
    // Stepped brass socket with a recessed center.
    const spans=[8,12,16,18,18,16,12,8];
    for(let k=0;k<8;k++){
      const w=spans[k];rect(c,p.socket,x+(24-w)/2,y+4+k*2,w,2);
    }
    rect(c,p.ring,x+7,y+6,10,2);rect(c,p.ring,x+5,y+8,2,7);
    rect(c,p.ring,x+7,y+16,10,2);
    rect(c,p.seam,x+8,y+9,8,6);
    rect(c,p.ring,x+11,y+10,2,4);rect(c,p.ring,x+10,y+11,4,2);
  }
  function ball(c,x,y){
    x=Math.round(x);y=Math.round(y);
    rect(c,'#79664e',x+5,y+20,14,2);rect(c,'#8d795d',x+7,y+21,11,1);
    const widths=[8,12,16,18,18,18,16,12,8];
    for(let k=0;k<widths.length;k++){
      const w=widths[k]; rect(c,'#173e59',x+(24-w)/2,y+3+k*2,w,2);
    }
    const inner=[8,12,14,14,14,12,8];
    for(let k=0;k<inner.length;k++){
      const w=inner[k];rect(c,k<2?'#59c9ea':k<5?'#269bc9':'#2477a7',x+(24-w)/2,y+5+k*2,w,2);
    }
    rect(c,'#a2edf2',x+8,y+7,5,2);rect(c,'#d0f8ee',x+7,y+9,3,2);
    rect(c,'#53bde0',x+6,y+11,2,3);
    rect(c,'#185d8b',x+16,y+13,3,3);rect(c,'#15567e',x+10,y+18,6,2);
    rect(c,'#72d4e6',x+11,y+14,3,1);
  }
  function hero(c,x,y,dir,walking){
    x=Math.round(x);y=Math.round(y);
    const r=(col,a,b,w,h)=>rect(c,col,x+a,y+b,w,h);
    const ink='#342e3a', red='#d8473c', light='#fa7060', shade='#9e3034',
      skin='#f5bd82', skinShade='#d49160', teal='#337c88', blue='#4ca0a5', boot='#504344';
    r('#766447',5,21,14,2);
    // Boots and legs alternate during a step.
    const stride=walking?1:0;
    r(ink,6,17,5,4+stride);r(ink,13,17,5,4-stride);
    r(boot,5,19+stride,6,3);r(boot,13,19-stride,6,3);
    r('#92705c',6,19+stride,3,1);r('#92705c',14,19-stride,3,1);
    // Coat, sleeves, hands and overalls.
    r(ink,5,12,14,7);r(ink,3,13,3,5);r(ink,18,13,3,5);
    r(red,5,13,14,5);r(light,4,14,3,3);r(shade,18,14,2,3);
    r(skin,4,17,3,2);r(skinShade,18,17,3,2);
    r(teal,8,13,3,5);r(teal,14,13,3,5);r(blue,9,15,7,4);
    r('#efb95e',9,14,2,2);r('#efb95e',14,14,2,2);
    // Face and ears.
    r(ink,5,5,14,8);r(ink,4,8,2,4);r(ink,18,8,2,4);
    r(skinShade,6,7,12,6);r(skin,7,7,10,5);
    if(dir===0){
      r(shade,6,8,12,4);r(red,7,8,9,2);r('#713c37',8,12,8,1);
    }else{
      const eyeX=dir===1?15:dir===3?7:9;
      r(ink,eyeX,9,2,2);
      if(dir===2) r(ink,14,9,2,2);
      r(skinShade,11,12,4,1);
    }
    // Red cap with a stepped brim.
    r(ink,6,2,12,2);r(ink,4,4,16,4);
    r(shade,5,5,14,3);r(red,6,4,12,3);r(red,8,3,8,2);
    r(light,8,3,5,1);r(light,6,5,3,1);
    if(dir!==0) {r(ink,dir===3?3:5,7,dir===2?15:17,2);r(red,dir===3?4:6,7,dir===2?13:15,1);}
  }
  function draw(ctx,board,state,layer,anim,hint,time,facing=2){
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(layer,0,0);
    const xy=i=>[i%board.w*T,Math.floor(i/board.w)*T];
    let px,py,face=anim?anim.dir:facing;
    if(anim){
      const a=xy(anim.from.p),b=xy(state.p),t=1-Math.pow(1-anim.t,2);
      px=a[0]+(b[0]-a[0])*t;py=a[1]+(b[1]-a[1])*t;
      const pushed=state.pushes>anim.from.pushes;
      const dest=pushed?board.step(state.p,anim.dir):-1;
      for(const box of state.boxes) if(box!==dest){const [x,y]=xy(box);ball(ctx,x,y);}
      if(pushed){
        const a=xy(state.p),b=xy(dest);
        ball(ctx,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);
      }
    }else{
      [px,py]=xy(state.p);
      for(const box of state.boxes){const [x,y]=xy(box);ball(ctx,x,y);}
    }
    if(hint>=0){
      const next=board.step(state.p,hint);
      if(next>=0){
        const [x,y]=xy(next),bright=(Math.floor(time/250)%2===0);
        ctx.fillStyle=bright?'#ffecaa':'#ffcc60';
        ctx.fillRect(x+2,y+2,5,2);ctx.fillRect(x+2,y+2,2,5);
        ctx.fillRect(x+17,y+2,5,2);ctx.fillRect(x+20,y+2,2,5);
        ctx.fillRect(x+2,y+20,5,2);ctx.fillRect(x+2,y+17,2,5);
        ctx.fillRect(x+17,y+20,5,2);ctx.fillRect(x+20,y+17,2,5);
      }
    }
    hero(ctx,px,py,face,!!anim && anim.t>.2 && anim.t<.8);
  }
  root.DepotArt={tileLayer,draw,T};
})(globalThis);
