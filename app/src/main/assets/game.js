(function(){
  'use strict';
  const E=globalThis.SokoEngine, levels=globalThis.SOKO_LEVELS, art=globalThis.DepotArt;
  const $=id=>document.getElementById(id), pad=n=>String(n).padStart(2,'0');
  const chapters=['골목 창고','비밀 정비소','부두 창고','야간 물류센터'];
  const directions=['위','오른쪽','아래','왼쪽'];
  const canvas=$('board'), ctx=canvas.getContext('2d');
  const overlay=$('overlay'), content=$('sheetContent');
  const icon=(name,cls='icon')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const star=(on=true)=>'<svg class="icon '+(on?'':'empty')+'" aria-hidden="true"><use href="#i-star"/></svg>';
  const defaults=()=>({version:1,current:0,records:{},sessions:{},settings:{sound:true,vibration:false,motion:true}});
  let data=defaults(), board, state, history=[], layer, anim=null, pending=null, route=[];
  let hintDir=-1, hintUntil=0, hintJob=0, modal='', frame=0, toastTimer=0, audio=null, facing=2;
  const device=typeof window.DepotDevice!=='undefined'?window.DepotDevice:null;
  function load(){
    try{
      const raw=device?device.load():localStorage.getItem('push-depot-v1');
      if(!raw) return;
      const v=JSON.parse(raw);
      if(v.version!==1 || !v.records || !v.sessions) return;
      data={...defaults(),...v,settings:{...defaults().settings,...v.settings}};
      if(!Number.isInteger(data.current)||data.current<0||data.current>=levels.length) data.current=0;
    }catch(e){data=defaults();}
  }
  function pack(s){return [s.p,s.boxes,s.moves,s.pushes];}
  function unpack(a){return {p:a[0],boxes:a[1].slice(),moves:a[2],pushes:a[3]};}
  function valid(a){
    return Array.isArray(a)&&a.length===4&&Number.isInteger(a[0])&&board.floor[a[0]]===1&&
      Array.isArray(a[1])&&a[1].length===board.goals.length&&new Set(a[1]).size===a[1].length&&
      a[1].every(i=>Number.isInteger(i)&&board.floor[i]===1)&&!a[1].includes(a[0])&&
      Number.isSafeInteger(a[2])&&a[2]>=0&&Number.isSafeInteger(a[3])&&a[3]>=0&&a[3]<=a[2];
  }
  function save(){
    try{
      const raw=JSON.stringify(data);
      if(device) device.save(raw); else localStorage.setItem('push-depot-v1',raw);
    }catch(e){ /* Storage can be unavailable in private browser previews. */ }
  }
  function saveSession(){
    data.sessions[data.current]={s:pack(state),h:history.slice(-160).map(pack),at:Date.now()};
    const keys=Object.keys(data.sessions).sort((a,b)=>data.sessions[b].at-data.sessions[a].at);
    for(const k of keys.slice(8)) if(+k!==data.current) delete data.sessions[k];
    save();
  }
  function unlocked(){
    let n=0; while(n<levels.length-1 && data.records[n]) n++;
    return n;
  }
  function clearTransient(){
    anim=null; pending=null; route=[]; hintDir=-1; hintUntil=0; hintJob++;
  }
  function openLevel(n){
    if(n<0||n>=levels.length||n>unlocked()) return;
    clearTransient(); data.current=n; board=E.parse(levels[n].rows);
    const saved=data.sessions[n];
    state=E.copy(board.initial); history=[];
    if(saved&&valid(saved.s)){
      state=unpack(saved.s);
      if(Array.isArray(saved.h)) history=saved.h.filter(valid).slice(-160).map(unpack);
    }
    facing=2;
    canvas.width=board.w*art.T; canvas.height=board.h*art.T;
    canvas.style.setProperty('--ratio',board.w/board.h);
    layer=art.tileLayer(board,Math.floor(n/12));
    closeSheet(); update(); saveSession(); paint();
    if(E.won(board,state)) showWin();
  }
  function update(){
    const n=data.current, ch=Math.floor(n/12);
    $('chapterChip').textContent='CHAPTER '+pad(ch+1);
    $('chapterName').textContent=chapters[ch];
    $('chapterProgress').textContent=Array.from({length:12},(_,i)=>!!data.records[ch*12+i]).filter(Boolean).length+' / 12';
    $('levelNo').textContent=pad(n+1);
    $('moves').textContent=state.moves;
    $('pushes').textContent=state.pushes;
    $('boardFrame').dataset.theme=String(ch);
    const count=state.boxes.filter(b=>board.goalSet.has(b)).length;
    $('placed').textContent=count+' / '+board.goals.length;
    $('socketDots').innerHTML=Array.from({length:board.goals.length},(_,i)=>'<span class="socket-dot '+(i<count?'filled':'')+'"></span>').join('');
    $('undoBtn').disabled=!history.length;
    $('resetBtn').disabled=state.moves===0;
    $('hintBtn').disabled=E.won(board,state);
    if(hintDir<0) $('tipText').textContent=E.won(board,state)?'스테이지 완료! 다음 도전을 준비하세요.':
      n===0?'구슬을 밀어 둥근 목표에 놓아 보세요.':
      n===1?'구슬은 한 번에 하나만 밀 수 있어요.':
      n===2?'구슬은 당길 수 없으니 밀기 전에 살펴보세요.':
      '방향키를 길게 누르거나 판을 밀어 이동하세요.';
  }
  function paint(t=performance.now()){
    if(!board||!layer) return;
    let a=null;
    if(anim){
      const progress=Math.min(1,(t-anim.start)/anim.duration);
      if(progress>=1){
        anim=null;
        if(E.won(board,state)){
          pending=null;route=[];paint(t);showWin();return;
        }
      }else a={from:anim.from,dir:anim.dir,t:Math.max(0,progress)};
    }
    if(hintDir>=0&&t>hintUntil){hintDir=-1;$('tipText').textContent='방향키나 스와이프로 구슬을 밀어 보세요.';}
    art.draw(ctx,board,state,layer,a,hintDir,t,facing);
    if(anim||hintDir>=0){if(!frame) frame=requestAnimationFrame(tick);}
    else if(!modal){
      const d=pending!==null?pending:(route.length?route.shift():null);
      pending=null;
      if(d!==null) setTimeout(()=>{if(!modal&&!anim) attempt(d,false);},20);
    }
  }
  function tick(t){frame=0;paint(t);}
  function redraw(){if(!frame) frame=requestAnimationFrame(tick);}
  function toast(msg){
    $('toast').textContent=msg; $('toast').classList.add('show');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2300);
  }
  function sound(kind){
    if(!data.settings.sound) return;
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC) return;
      audio=audio||new AC();
      if(audio.state==='suspended') audio.resume().catch(()=>{});
      const notes=kind==='win'?[523,659,784]:kind==='push'?[330,440]:kind==='undo'?[350,260]:kind==='blocked'?[120]:[260];
      notes.forEach((hz,i)=>{
        const t=audio.currentTime+i*.065, osc=audio.createOscillator(), gain=audio.createGain();
        osc.type='square';osc.frequency.value=hz;
        gain.gain.setValueAtTime(.001,t);
        gain.gain.exponentialRampToValueAtTime(kind==='blocked'?.012:.023,t+.008);
        gain.gain.exponentialRampToValueAtTime(.001,t+.06);
        osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.065);
      });
    }catch(e){}
  }
  function pulse(){if(data.settings.vibration&&device){try{device.pulse();}catch(e){}}}
  function stars(s,n){
    const par=levels[n].par;
    return s.pushes<=par+2 && s.moves<=Math.max(12,par*5+8)?3:s.pushes<=par+6?2:1;
  }
  function record(){
    const n=data.current, value={stars:stars(state,n),moves:state.moves,pushes:state.pushes};
    const old=data.records[n];
    if(!old || value.stars>old.stars ||
       (value.stars===old.stars&&(value.pushes<old.pushes || (value.pushes===old.pushes&&value.moves<old.moves)))){
      data.records[n]=value;
    }
  }
  function attempt(d,manual=true){
    if(modal) return;
    if(manual){
      route=[];hintJob++;
      if(hintDir>=0){hintDir=-1;hintUntil=0;update();}
    }
    if(E.won(board,state)){showWin();return;}
    if(anim){pending=d;return;}
    const next=E.move(board,state,d);
    if(!next){pending=null;route=[];if(manual) sound('blocked');return;}
    const from=E.copy(state);
    history.push(from); if(history.length>160) history.shift();
    state=next;facing=d;
    const pushed=state.pushes>from.pushes, win=E.won(board,state);
    if(win){record();pending=null;route=[];}
    saveSession();update();sound(win?'win':pushed?'push':'move');if(pushed||win) pulse();
    if(data.settings.motion){
      anim={from,dir:d,start:performance.now(),duration:110};redraw();
    }else{
      paint(); if(win) showWin();
    }
  }
  function undo(){
    if(!history.length) return;
    clearTransient(); closeSheet(); state=history.pop(); saveSession();update();paint();sound('undo');
  }
  function showSheet(kind,kicker,title,html,closable=true){
    const hadHint=hintDir>=0;
    clearTransient(); modal=kind;
    if(hadHint) update();
    $('sheetKicker').textContent=kicker;$('sheetTitle').textContent=title;content.innerHTML=html;
    $('closeBtn').hidden=!closable;overlay.hidden=false;overlay.querySelector('.sheet').scrollTop=0;
    $('closeBtn').focus({preventScroll:true});paint();
  }
  function closeSheet(){modal='';overlay.hidden=true;}
  function showWin(){
    if(!E.won(board,state)||modal==='win') return;
    const rating=stars(state,data.current), last=data.current===levels.length-1;
    showSheet('win','STAGE CLEAR',pad(data.current+1)+' 스테이지 완료',
      '<div class="win-stars">'+[1,2,3].map(i=>star(i<=rating)).join('')+'</div>'+
      '<p>이동 '+state.moves+'회 · 밀기 '+state.pushes+'회</p>'+
      '<p class="muted">최소 밀기 '+levels[data.current].par+'회</p>'+
      '<div class="action-row"><button class="action" data-action="stages">목록</button>'+
      '<button class="action" data-action="replay">다시하기</button>'+
      (last?'':'<button class="action primary" data-action="next">다음 스테이지</button>')+'</div>');
  }
  function showStages(){
    let html='<p class="muted">완료한 스테이지의 별과 기록이 저장돼요.</p>';
    for(let ch=0;ch<chapters.length;ch++){
      html+='<div class="chapter-section"><h3>'+pad(ch+1)+' · '+chapters[ch]+'</h3><div class="stage-grid">';
      for(let n=ch*12;n<(ch+1)*12;n++){
        const r=data.records[n], locked=n>unlocked();
        html+='<button class="stage-cell '+(n===data.current?'current':'')+'" data-action="stage" data-index="'+n+'" '+(locked?'disabled':'')+' aria-label="스테이지 '+(n+1)+(locked?' 잠김':'')+'">'+pad(n+1)+
          (locked?icon('lock','icon lock'):r?'<span class="mini-stars">'+Array.from({length:r.stars},()=>star()).join('')+'</span>':'<span class="muted">열림</span>')+'</button>';
      }
      html+='</div></div>';
    }
    showSheet('stages','STAGE SELECT','스테이지 선택',html);
  }
  function showSettings(){
    const opt=(key,label)=>'<button class="option" role="switch" aria-checked="'+!!data.settings[key]+'" data-action="toggle" data-key="'+key+'"><span>'+label+'</span><span class="switch"></span></button>';
    showSheet('settings','OPTIONS','설정',
      opt('sound','효과음')+opt('vibration','진동')+opt('motion','이동 애니메이션')+
      '<div class="action-row"><button class="action" data-action="help">게임 방법</button><button class="action primary" data-action="close">완료</button></div>');
  }
  function showHelp(){
    showSheet('help','HOW TO PLAY','게임 방법',
      '<ol class="help-list"><li>빨간 모자를 쓴 일꾼을 움직여 파란 구슬을 밀어 주세요.</li>'+
      '<li>모든 구슬을 금색 목표에 올리면 완료돼요.</li>'+
      '<li>구슬은 한 번에 하나씩 밀 수 있고 당길 수 없어요.</li>'+
      '<li>되돌리기로 실수를 취소하고, 힌트로 다음 이동 방향을 확인하세요.</li></ol>'+
      '<p class="muted">방향키, 판 스와이프, 빈칸 터치를 지원해요. 키보드에서는 방향키와 Z(되돌리기)를 사용할 수 있어요.</p>'+
      '<div class="action-row"><button class="action primary" data-action="close">확인</button></div>');
  }
  function confirmReset(){
    if(!state.moves){return;}
    showSheet('reset','RESTART','처음부터 다시할까요?',
      '<p>현재 스테이지의 이동 기록과 되돌리기 기록이 초기화돼요. 완료 기록은 남아요.</p>'+
      '<div class="action-row"><button class="action" data-action="close">취소</button><button class="action primary" data-action="replay">다시하기</button></div>');
  }
  function replay(){
    clearTransient(); state=E.copy(board.initial);history=[];facing=2;
    closeSheet();saveSession();update();paint();
  }
  function hint(){
    if(modal||E.won(board,state)) return;
    route=[];pending=null;hintDir=-1;
    const token=++hintJob, search=new E.HintSearch(board,state,20000), started=performance.now();
    $('tipText').textContent='다음 이동을 찾고 있어요…';
    function work(){
      if(token!==hintJob||modal) return;
      const result=search.step(60);
      if(result.status==='searching'&&performance.now()-started<5000){setTimeout(work,0);return;}
      if(result.status==='solved'&&result.dir>=0){
        hintDir=result.dir;hintUntil=performance.now()+4500;
        $('tipText').textContent='힌트 · '+directions[hintDir]+'쪽으로 이동하세요.';
        toast(directions[hintDir]+'쪽으로 이동');redraw();
      }else{
        $('tipText').textContent='되돌리기 또는 다시하기로 다른 길을 시도해 보세요.';
        toast(result.status==='impossible'?'현재 위치에서 해결 경로를 찾지 못했어요.':'힌트 탐색 한도에 도달했어요.');
      }
    }
    setTimeout(work,0);
  }
  $('undoBtn').addEventListener('click',undo);
  $('resetBtn').addEventListener('click',confirmReset);
  $('hintBtn').addEventListener('click',hint);
  $('stagesBtn').addEventListener('click',showStages);
  $('settingsBtn').addEventListener('click',showSettings);
  $('closeBtn').addEventListener('click',()=>{closeSheet();paint();});
  overlay.addEventListener('click',e=>{if(e.target===overlay){closeSheet();paint();}});
  content.addEventListener('click',e=>{
    const b=e.target.closest('button[data-action]');if(!b||b.disabled) return;
    switch(b.dataset.action){
      case 'close':closeSheet();paint();break;
      case 'stages':showStages();break;
      case 'help':showHelp();break;
      case 'stage':openLevel(Number(b.dataset.index));break;
      case 'next':openLevel(data.current+1);break;
      case 'replay':replay();break;
      case 'toggle':
        if(Object.prototype.hasOwnProperty.call(data.settings,b.dataset.key)){
          data.settings[b.dataset.key]=!data.settings[b.dataset.key];save();showSettings();
        }
        break;
    }
  });
  let holdDelay=0,holdLoop=0,held=null;
  function release(){
    clearTimeout(holdDelay);clearInterval(holdLoop);
    if(held) held.classList.remove('held');held=null;
  }
  document.querySelectorAll('.pad').forEach(b=>{
    b.addEventListener('pointerdown',e=>{
      if(e.button!==0) return;
      e.preventDefault();release();held=b;b.classList.add('held');
      try{b.setPointerCapture(e.pointerId);}catch(err){}
      const d=Number(b.dataset.dir);attempt(d);
      holdDelay=setTimeout(()=>{holdLoop=setInterval(()=>attempt(d),145);},330);
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(name,release);
    b.addEventListener('click',e=>{if(e.detail===0) attempt(Number(b.dataset.dir));});
    b.addEventListener('contextmenu',e=>e.preventDefault());
  });
  let pointer=null;
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||modal) return;
    pointer={x:e.clientX,y:e.clientY,id:e.pointerId};
    try{canvas.setPointerCapture(e.pointerId);}catch(err){}
    e.preventDefault();
  });
  canvas.addEventListener('pointercancel',()=>pointer=null);
  canvas.addEventListener('pointerup',e=>{
    if(!pointer||e.pointerId!==pointer.id) return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y,x=pointer.x,y=pointer.y;pointer=null;
    if(Math.max(Math.abs(dx),Math.abs(dy))>16){
      attempt(Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0));return;
    }
    if(anim||modal||E.won(board,state)) return;
    const r=canvas.getBoundingClientRect();
    const cx=Math.floor((x-r.left)/r.width*board.w),cy=Math.floor((y-r.top)/r.height*board.h);
    if(cx<0||cy<0||cx>=board.w||cy>=board.h) return;
    const dest=cy*board.w+cx;
    for(let d=0;d<4;d++) if(board.step(state.p,d)===dest){attempt(d);return;}
    const path=E.walkPath(board,state,dest);
    if(path&&path.length){hintJob++;hintDir=-1;pending=null;route=path;attempt(route.shift(),false);}
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'||e.key==='Backspace'){
      if(modal){e.preventDefault();closeSheet();paint();}return;
    }
    if(modal) return;
    const map={ArrowUp:0,ArrowRight:1,ArrowDown:2,ArrowLeft:3,w:0,d:1,s:2,a:3};
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    if(Object.prototype.hasOwnProperty.call(map,k)){e.preventDefault();attempt(map[k]);}
    else if(k==='z'){e.preventDefault();undo();}
    else if(k==='r'){e.preventDefault();confirmReset();}
    else if(k==='h'){e.preventDefault();hint();}
  });
  window.gameBack=()=>{
    if(modal){closeSheet();paint();return true;}
    return false;
  };
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){release();if(state)saveSession();}});
  load();openLevel(data.current);
})();
