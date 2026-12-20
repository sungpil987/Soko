'use strict';
// Browser smoke tests. Run after installing Playwright and Chromium.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const { pathToFileURL }=require('node:url');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({headless:true});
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
      assert.equal(await page.locator('.stage-cell').count(),48);
      assert.equal(await page.locator('.stage-cell:disabled').count(),46);
      await page.locator('#closeBtn').click();
      await page.locator('#settingsBtn').click();
      await page.locator('[data-key="sound"]').click();
      assert.equal(await page.locator('[data-key="sound"]').getAttribute('aria-checked'),'false');
      await page.locator('[data-action="help"]').click();
      assert.equal(await page.locator('#sheetTitle').textContent(),'게임 방법');
      await page.locator('[data-action="close"]').click();
      assert.deepEqual(errors,[]);
      await context.close();
    }
    console.log('Mobile layout, movement, undo, completion, save, hints and settings passed.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
