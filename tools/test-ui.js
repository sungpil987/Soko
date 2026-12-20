'use strict';
// Browser smoke tests. Run after installing Playwright and Chromium.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const { pathToFileURL }=require('node:url');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
  const url=pathToFileURL(path.resolve('app/src/main/assets/index.html')).href;
  fs.mkdirSync('artifacts',{recursive:true});
  try{
    for(const size of [{width:360,height:800},{width:320,height:640}]){
      const context=await browser.newContext({viewport:size,deviceScaleFactor:2,hasTouch:true});
      const page=await context.newPage(), errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      await page.goto(url);
      await page.waitForFunction(()=>document.querySelector('#levelNo').textContent==='01');
      assert.equal(await page.locator('#moves').textContent(),'0');
      const bounds=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight}));
      assert(bounds.w<=size.width,JSON.stringify(bounds));
      assert(bounds.h<=size.height,JSON.stringify(bounds));
      if(size.width===360) await page.screenshot({path:'artifacts/mobile-stage-01.png'});
      // A new finger takes ownership. Releasing the old finger cannot stop it.
      await page.evaluate(()=>{
        const right=document.querySelector('[data-dir="1"]'),up=document.querySelector('[data-dir="0"]');
        const fire=(el,type,id)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerId:id,pointerType:'touch'}));
        fire(right,'pointerdown',11);fire(up,'pointerdown',22);fire(right,'pointerup',11);
      });
      assert.equal(await page.locator('.pad.held').getAttribute('data-dir'),'0');
      await page.evaluate(()=>document.querySelector('[data-dir="0"]').dispatchEvent(
        new PointerEvent('pointerup',{bubbles:true,button:0,pointerId:22,pointerType:'touch'})));
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#moves').textContent(),'2');
      await page.waitForTimeout(400);
      assert.equal(await page.locator('#moves').textContent(),'2');
      await page.locator('#resetBtn').click();
      await page.locator('[data-action="replay"]').click();
      // Real pointer capture while sliding between arrows.
      await page.evaluate(()=>{
        window.padTrace=[];
        for(const type of ['pointerdown','pointermove','pointerup','click','lostpointercapture']){
          document.addEventListener(type,e=>{
            if(!e.target.closest?.('.dpad'))return;
            padTrace.push([type,e.target.closest?.('.pad')?.dataset.dir??'root',
              e.detail,e.pointerType,Math.round(performance.now()),document.querySelector('#moves').textContent]);
          },true);
        }
      });
      const rb=await page.locator('[data-dir="1"]').boundingBox();
      const ub=await page.locator('[data-dir="0"]').boundingBox();
      await page.mouse.move(rb.x+rb.width/2,rb.y+rb.height/2);
      await page.mouse.down();
      await page.mouse.move(ub.x+ub.width/2,ub.y+ub.height/2,{steps:6});
      await page.mouse.up();await page.waitForTimeout(300);
      const slideMoves=await page.locator('#moves').textContent();
      assert.equal(slideMoves,'2',JSON.stringify(await page.evaluate(()=>padTrace)));
      await page.locator('#resetBtn').click();
      await page.locator('[data-action="replay"]').click();
      const right=page.locator('[data-dir="1"]');
      await right.click();await page.waitForTimeout(150);
      await right.click();await page.waitForTimeout(150);
      assert.equal(await page.locator('#pushes').textContent(),'1');
      await page.locator('#undoBtn').click();
      assert.equal(await page.locator('#moves').textContent(),'1');
      await right.click();await page.waitForTimeout(150);
      await right.click();await page.waitForTimeout(200);
      assert.equal(await page.locator('#sheetTitle').textContent(),'01 스테이지 완료');
      await page.locator('[data-action="next"]').click();
      assert.equal(await page.locator('#levelNo').textContent(),'02');
      await page.reload();
      assert.equal(await page.locator('#levelNo').textContent(),'02');
      await page.locator('#hintBtn').click();
      await page.waitForFunction(()=>document.querySelector('#tipText').textContent.includes('힌트'));
      await page.locator('#stagesBtn').click();
      assert.equal(await page.locator('.stage-cell').count(),18);
      assert.equal(await page.locator('.stage-cell:disabled').count(),16);
      await page.locator('[data-action="chapter"][data-index="7"]').click();
      assert.equal(await page.locator('.stage-cell:disabled').count(),18);
      await page.locator('[data-action="chapter"][data-index="0"]').click();
      await page.locator('#closeBtn').click();
      await page.locator('#settingsBtn').click();
      await page.locator('[data-key="sound"]').click();
      assert.equal(await page.locator('[data-key="sound"]').getAttribute('aria-checked'),'false');
      await page.locator('[data-action="help"]').click();
      assert.equal(await page.locator('#sheetTitle').textContent(),'게임 방법');
      await page.locator('[data-action="close"]').click();
      // Inject a fixture before game boot, after the previous page has saved.
      await page.addInitScript(()=>{
        if(window.name.startsWith('depot-test:')){
          localStorage.setItem('push-depot-v1',window.name.slice(11));window.name='';
        }
      });
      const migrated=await page.evaluate(()=>{
        const n=SOKO_LEVELS.findIndex(v=>v.legacyIndex===25),b=SokoEngine.parse(SOKO_LEVELS[n].rows);
        const next=[0,1,2,3].map(d=>SokoEngine.move(b,b.initial,d)).find(Boolean);
        const pack=[next.p,next.boxes,next.moves,next.pushes];
        window.name='depot-test:'+JSON.stringify({version:1,current:25,
          records:{0:{stars:3},24:{stars:2}},sessions:{25:{s:pack,h:[],at:Date.now()}},
          settings:{sound:false,vibration:false,motion:true}});
        return n;
      });
      await page.reload();
      assert.equal(await page.locator('#levelNo').textContent(),String(migrated+1).padStart(2,'0'));
      assert.equal(await page.locator('#moves').textContent(),'1');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('push-depot-v1')).version),2);
      await page.evaluate(()=>{
        const v=JSON.parse(localStorage.getItem('push-depot-v1'));
        v.current=143;v.unlockThrough=143;v.sessions={};
        v.records=Object.fromEntries(Array.from({length:143},(_,i)=>[i,{stars:1,moves:20,pushes:10}]));
        window.name='depot-test:'+JSON.stringify(v);
      });
      await page.reload();
      assert.equal(await page.locator('#levelNo').textContent(),'144');
      const lastBounds=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight}));
      assert(lastBounds.w<=size.width&&lastBounds.h<=size.height,JSON.stringify(lastBounds));
      // Completing the campaign unlocks deterministic endless stages.
      await page.evaluate(()=>{
        const v=JSON.parse(localStorage.getItem('push-depot-v1'));
        v.current=144;v.unlockThrough=144;v.sessions={};
        v.records=Object.fromEntries(Array.from({length:144},(_,i)=>[i,{stars:2,moves:20,pushes:10}]));
        window.name='depot-test:'+JSON.stringify(v);
      });
      await page.reload();
      await page.waitForFunction(()=>document.querySelector('#levelNo').textContent==='145');
      assert.equal(await page.locator('#chapterName').textContent(),'무한 창고');
      if(size.width===360) await page.screenshot({path:'artifacts/mobile-endless.png'});
      await page.locator('#hintBtn').click();
      await page.waitForFunction(()=>document.querySelector('#tipText').textContent.includes('힌트'));
      await page.locator('#stagesBtn').click();
      assert.equal(await page.locator('.stage-cell').first().getAttribute('data-index'),'144');
      await page.locator('#closeBtn').click();
      await page.reload();
      assert.equal(await page.locator('#levelNo').textContent(),'145');
      const controls=await page.evaluate(()=>{
        const p=document.querySelector('.pad').getBoundingClientRect();
        const a=document.querySelector('.utility-bar').getBoundingClientRect();
        const d=document.querySelector('.dpad').getBoundingClientRect();
        return {width:p.width,height:p.height,apart:a.bottom<d.top};
      });
      assert(controls.width>=50&&controls.height>=43&&controls.apart,JSON.stringify(controls));
      assert.deepEqual(errors,[]);
      await context.close();
    }
    console.log('Mobile layout, movement, undo, completion, save, hints and settings passed.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
