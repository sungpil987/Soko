(function(){
  'use strict';
  const E=globalThis.SokoEngine, levels=globalThis.SOKO_LEVELS, art=globalThis.DepotArt;
  const endless=globalThis.DepotEndless, CAP=endless.LIMIT;
  const $=id=>document.getElementById(id), pad=n=>String(n).padStart(2,'0');
  const PER_CHAPTER=18;
  const chapters=['골목 창고','비밀 정비소','부두 창고','야간 물류센터',
    '지하 보관소','철도 화물창','극지 물류기지','최종 분류장'];
  const directions=['위','오른쪽','아래','왼쪽'];
  const canvas=$('board'), ctx=canvas.getContext('2d');
  const overlay=$('overlay'), content=$('sheetContent');
  const icon=(name,cls='icon')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const star=(on=true)=>'<svg class="icon '+(on?'':'empty')+'" aria-hidden="true"><use href="#i-star"/></svg>';
  const defaults=()=>DepotProgress.defaults();
  let data=defaults(), board, state, history=[], layer, anim=null, pending=null, route=[];
  let hintDir=-1, hintUntil=0, hintJob=0, modal='', frame=0, toastTimer=0, audio=null, facing=2;
  let padControl=null,pumpTimer=0,activeLevel=null,solutionHints=new Map();
  const device=typeof window.DepotDevice!=='undefined'?window.DepotDevice:null;
  function load(){
    try{
      const raw=device?device.load():localStorage.getItem('push-depot-v1');
      if(!raw) return;
      data=DepotProgress.restore(JSON.parse(raw),levels,CAP);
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
    data.sessions[data.current]={s:pack(state),h:history.slice(-600).map(pack),at:Date.now()};
    // Keep deeper undo for the active puzzle and compact background sessions.
    for(const [key,session] of Object.entries(data.sessions)){
      if(Number(key)!==data.current&&Array.isArray(session.h))session.h=session.h.slice(-100);
    }
    const keys=Object.keys(data.sessions).sort((a,b)=>data.sessions[b].at-data.sessions[a].at);
    for(const k of keys.slice(8)) if(+k!==data.current) delete data.sessions[k];
    save();
  }
  function unlocked(){return DepotProgress.unlocked(data,CAP);}
  function clearTransient(){
    anim=null; pending=null; route=[]; hintDir=-1; hintUntil=0; hintJob++;
    if(pumpTimer){clearTimeout(pumpTimer);pumpTimer=0;}
    if(padControl)padControl.cancel();
  }
  function stateKey(s){return s.p+'|'+s.boxes.join(',');}
  function fitBoard(){
    if(!board)return;
    const well=canvas.parentElement,r=well.getBoundingClientRect();
    const scale=Math.min(r.width/(board.w*art.T),r.height/(board.h*art.T));
    if(scale>0){
      canvas.style.width=(board.w*art.T*scale)+'px';
      canvas.style.height=(board.h*art.T*scale)+'px';
    }
  }
  function openLevel(n){
    if(!Number.isSafeInteger(n)||n<0||n>=CAP||n>unlocked()) return;
    clearTransient();data.current=n;
    activeLevel=n<levels.length?levels[n]:endless.generate(n,levels);
    board=E.parse(activeLevel.rows);solutionHints=new Map();
    if(activeLevel.solution){
      let s=E.copy(board.initial);
      for(const d of activeLevel.solution){
        if(!solutionHints.has(stateKey(s)))solutionHints.set(stateKey(s),d);
        const next=E.move(board,s,d);if(!next)break;s=next;
      }
    }
    const saved=data.sessions[n];
    state=E.copy(board.initial);history=[];
    if(saved&&valid(saved.s)){
      state=unpack(saved.s);
      if(Array.isArray(saved.h))history=saved.h.filter(valid).slice(-600).map(unpack);
    }
    facing=2;
    canvas.width=board.w*art.T;canvas.height=board.h*art.T;
    layer=art.tileLayer(board,Math.floor(n/PER_CHAPTER)%8);
    closeSheet();update();saveSession();fitBoard();paint();
    if(E.won(board,state))showWin();
  }
  function update(){
    const n=data.current,ch=Math.floor(n/PER_CHAPTER),generated=n>=levels.length;
    $('chapterChip').textContent=generated?'ENDLESS '+pad(n-levels.length+1):'CHAPTER '+pad(ch+1);
    $('chapterName').textContent=generated?'무한 창고':chapters[ch];
    $('chapterProgress').textContent=generated?'자동 생성':Array.from({length:PER_CHAPTER},(_,i)=>!!data.records[ch*PER_CHAPTER+i]).filter(Boolean).length+' / '+PER_CHAPTER;
    $('levelNo').textContent=pad(n+1);
    $('levelTotal').textContent=generated?'/ ∞':'/ '+levels.length;
    $('moves').textContent=state.moves;
    $('pushes').textContent=state.pushes;
    $('boardFrame').dataset.theme=String(ch%8);
    const count=state.boxes.filter(b=>board.goalSet.has(b)).length;
    $('placed').textContent=count+' / '+board.goals.length;
    $('socketDots').innerHTML=Array.from({length:board.goals.length},(_,i)=>'<span class="socket-dot '+(i<count?'filled':'')+'"></span>').join('');
    $('undoBtn').disabled=!history.length;
    $('resetBtn').disabled=state.moves===0;
    $('hintBtn').disabled=E.won(board,state);
    if(hintDir<0) $('tipText').textContent=E.won(board,state)?'스테이지 완료!':
      n===0?'구슬을 밀어 금색 목표에 놓아 보세요.':
      n===1?'구슬은 한 번에 하나만 밀 수 있어요.':
      n===2?'구슬은 당길 수 없어요.':
      '별 3개 목표 · 이동 '+(activeLevel.movePar||Math.max(12,activeLevel.par*5+8))+'회 / 밀기 '+(activeLevel.par+2)+'회 이내';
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
    else schedulePump();
  }
  function schedulePump(){
    if(pumpTimer||modal||anim||(!pending&&!route.length))return;
    pumpTimer=setTimeout(()=>{
      pumpTimer=0;
      if(modal||anim)return;
      const command=pending||(route.length?{dir:route.shift(),source:'route'}:null);
      pending=null;
      if(command)attempt(command.dir,false,command.source);
    },20);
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
    const level=activeLevel,par=level.par,movePar=level.movePar||Math.max(12,par*5+8);
    return s.pushes<=par+2 && s.moves<=movePar?3:
      s.pushes<=par+6 && (!level.endless||s.moves<=Math.ceil(movePar*1.6))?2:1;
  }
  function record(){
    const n=data.current, value={stars:stars(state,n),moves:state.moves,pushes:state.pushes};
    const old=data.records[n];
    if(!old || value.stars>old.stars ||
       (value.stars===old.stars&&(value.pushes<old.pushes || (value.pushes===old.pushes&&value.moves<old.moves)))){
      data.records[n]=value;
    }
  }
  function attempt(d,manual=true,source='manual'){
    if(modal)return;
    if(manual){
      if(source==='manual'&&padControl)padControl.cancel();
      route=[];pending=null;hintJob++;
      if(hintDir>=0){hintDir=-1;hintUntil=0;update();}
    }
    if(E.won(board,state)){showWin();return;}
    if(anim){
      // Repeats never accumulate behind an animation.
      if(source!=='repeat')pending={dir:d,source};
      return;
    }
    const next=E.move(board,state,d);
    if(!next){pending=null;route=[];if(manual){update();sound('blocked');}return;}
    const from=E.copy(state);
    history.push(from); if(history.length>1200) history.shift();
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
    const rating=stars(state,data.current), last=data.current>=CAP-1;
    showSheet('win','STAGE CLEAR',pad(data.current+1)+' 스테이지 완료',
      '<div class="win-stars">'+[1,2,3].map(i=>star(i<=rating)).join('')+'</div>'+
      '<p>이동 '+state.moves+'회 · 밀기 '+state.pushes+'회</p>'+
      '<p class="muted">'+(activeLevel.certified===false?'기준 밀기 ':'최소 밀기 ')+activeLevel.par+'회</p>'+
      '<div class="action-row"><button class="action" data-action="stages">목록</button>'+
      '<button class="action" data-action="replay">다시하기</button>'+
      (last?'':'<button class="action primary" data-action="next">다음 스테이지</button>')+'</div>');
  }
  function showStages(ch=Math.min(8,Math.floor(data.current/PER_CHAPTER)),page=0){
    if(!Number.isInteger(ch)||ch<0||ch>8)return;
    const ranks=['입문','초급','중급','고급','숙련','전문','마스터','전설','무한'];
    const completed=Object.keys(data.records).length;
    const totalStars=Object.values(data.records).reduce((sum,r)=>sum+(r.stars||0),0);
    let html='<p class="muted">완료 '+completed+' · 별 '+totalStars+'</p>';
    html+='<div class="chapter-tabs" aria-label="구역 선택">';
    for(let i=0;i<9;i++){
      html+='<button class="chapter-tab" data-action="chapter" data-index="'+i+'" aria-pressed="'+(i===ch)+'">'+
        '<b>'+(i===8?'∞':pad(i+1))+'</b><span>'+ranks[i]+'</span></button>';
    }
    let start=ch*PER_CHAPTER,end=start+PER_CHAPTER;
    if(ch===8){
      const maxPage=Math.max(0,Math.floor((unlocked()-levels.length)/PER_CHAPTER));
      page=Math.max(0,Math.min(maxPage,Number.isSafeInteger(page)?page:0));
      start=levels.length+page*PER_CHAPTER;end=Math.min(CAP,start+PER_CHAPTER);
      html+='<div class="page-nav"><button class="action" data-action="page" data-index="'+(page-1)+'" '+(page===0?'disabled':'')+'>이전</button>'+
        '<label><input id="pageInput" type="number" min="1" max="'+(maxPage+1)+'" value="'+(page+1)+'" aria-label="페이지 번호"> 페이지</label>'+
        '<button class="action" data-action="jump">이동</button>'+
        '<button class="action" data-action="page" data-index="'+(page+1)+'" '+(page>=maxPage?'disabled':'')+'>다음</button></div>';
    }
    html+='<div class="chapter-section"><h3>'+(ch===8?'무한 창고 · '+(page+1)+' 페이지':pad(ch+1)+' · '+chapters[ch]+' · '+ranks[ch])+'</h3><div class="stage-grid">';
    for(let n=start;n<end;n++){
      const r=data.records[n],locked=n>unlocked();
      html+='<button class="stage-cell '+(n===data.current?'current':'')+'" data-action="stage" data-index="'+n+'" '+(locked?'disabled':'')+' aria-label="스테이지 '+(n+1)+(locked?' 잠김':'')+'">'+pad(n+1)+
        (locked?icon('lock','icon lock'):r?'<span class="mini-stars">'+Array.from({length:r.stars},()=>star()).join('')+'</span>':'<span class="muted">열림</span>')+'</button>';
    }
    html+='</div></div>';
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
    if(padControl)padControl.cancel();
    route=[];pending=null;hintDir=-1;
    const known=solutionHints.get(stateKey(state));
    if(known!==undefined){
      hintDir=known;hintUntil=performance.now()+4500;
      $('tipText').textContent='힌트 · '+directions[hintDir]+'쪽으로 이동하세요.';
      toast(directions[hintDir]+'쪽으로 이동');redraw();return;
    }
    const token=++hintJob, search=new E.HintSearch(board,state,20000), started=performance.now();
    $('tipText').textContent='다음 이동을 찾고 있어요…';
    function work(){
      if(token!==hintJob||modal) return;
      const sliceEnd=performance.now()+8;
      let result;
      do{result=search.step(8);}while(result.status==='searching'&&performance.now()<sliceEnd);
      if(result.status==='searching'&&performance.now()-started<8000){setTimeout(work,0);return;}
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
  $('stagesBtn').addEventListener('click',()=>showStages());
  $('settingsBtn').addEventListener('click',showSettings);
  $('closeBtn').addEventListener('click',()=>{closeSheet();paint();});
  overlay.addEventListener('click',e=>{if(e.target===overlay){closeSheet();paint();}});
  content.addEventListener('click',e=>{
    const b=e.target.closest('button[data-action]');if(!b||b.disabled) return;
    switch(b.dataset.action){
      case 'close':closeSheet();paint();break;
      case 'stages':showStages();break;
      case 'chapter':showStages(Number(b.dataset.index),Number(b.dataset.index)===8?Math.max(0,Math.floor((data.current-levels.length)/PER_CHAPTER)):0);break;
      case 'page':showStages(8,Number(b.dataset.index));break;
      case 'jump':showStages(8,Number($('pageInput').value)-1);break;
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
  const padRoot=document.querySelector('.dpad');
  const padButtons=Array.from(padRoot.querySelectorAll('.pad'));
  let lastPadPoint=null;
  padControl=new DirectionPad({
    emit:(d,repeat)=>{if(!repeat||!anim)attempt(d,true,repeat?'repeat':'pad');},
    mark:d=>padButtons.forEach(b=>b.classList.toggle('held',Number(b.dataset.dir)===d)),
    discard:()=>{if(pending&&(pending.source==='pad'||pending.source==='repeat'))pending=null;}
  });
  padRoot.addEventListener('pointerdown',e=>{
    const b=e.target.closest('.pad');
    if(!b||e.button!==0)return;
    e.preventDefault();lastPadPoint={x:e.clientX,y:e.clientY};
    try{padRoot.setPointerCapture(e.pointerId);}catch(err){}
    padControl.press(e.pointerId,Number(b.dataset.dir));
  });
  padRoot.addEventListener('pointermove',e=>{
    if(!padControl.owner||padControl.owner.id!==e.pointerId)return;
    const r=padRoot.getBoundingClientRect();
    if(e.clientX<r.left-12||e.clientX>r.right+12||e.clientY<r.top-12||e.clientY>r.bottom+12){
      padControl.cancel(e.pointerId);return;
    }
    const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('.pad');
    if(!b||!padRoot.contains(b)||!lastPadPoint)return;
    const br=b.getBoundingClientRect(),d=Number(b.dataset.dir);
    if(d===padControl.owner.dir)return;
    if(e.clientX<br.left+5||e.clientX>br.right-5||e.clientY<br.top+5||e.clientY>br.bottom-5)return;
    if(Math.hypot(e.clientX-lastPadPoint.x,e.clientY-lastPadPoint.y)<10)return;
    lastPadPoint={x:e.clientX,y:e.clientY};padControl.slide(e.pointerId,d);
  });
  padRoot.addEventListener('pointerup',e=>padControl.release(e.pointerId));
  padRoot.addEventListener('pointercancel',e=>padControl.cancel(e.pointerId));
  padRoot.addEventListener('lostpointercapture',e=>{
    if(e.target===padRoot)padControl.cancel(e.pointerId);
  });
  document.addEventListener('pointerdown',e=>{
    if(e.target.closest('.tool-btn,.top-action,.overlay'))padControl.cancel();
  },true);
  padButtons.forEach(b=>{
    b.addEventListener('click',e=>{if(e.detail===0&&!e.pointerType)attempt(Number(b.dataset.dir));});
    b.addEventListener('contextmenu',e=>e.preventDefault());
  });
  let pointer=null;
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||modal) return;
    if(padControl)padControl.cancel();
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
  window.addEventListener('blur',()=>{if(padControl)padControl.cancel();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(padControl)padControl.cancel();if(state)saveSession();}});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitBoard).observe(canvas.parentElement);
  window.addEventListener('resize',fitBoard);
  load();openLevel(data.current);
})();
