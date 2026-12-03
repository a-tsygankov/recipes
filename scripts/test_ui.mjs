import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const base=process.env.TEST_BASE_URL||"http://127.0.0.1:8000";
await mkdir("ui-test-artifacts",{recursive:true});
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
  for(const width of [320,390,430,768,1280]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base+"/?recipe=horseradish&lang=ru");
   await page.locator("#vegan-toggle").waitFor({state:"visible"});
   const geometry=await page.evaluate(()=>{
     const track=document.querySelector(".vegan-track"),label=document.querySelector(".vegan-control"),heading=document.querySelector(".ingredients-heading"),toggle=document.querySelector("#vegan-toggle");
     const t=track.getBoundingClientRect(),l=label.getBoundingClientRect(),h=heading.getBoundingClientRect();
     return {trackWidth:t.width,trackHeight:t.height,labelHeight:l.height,within:l.left>=h.left-1&&l.right<=h.right+1,opacity:getComputedStyle(toggle).opacity,position:getComputedStyle(toggle).position,scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,checked:toggle.checked};
   });
   assert.ok(geometry.trackWidth>=44&&geometry.trackHeight>=24,JSON.stringify(geometry));
   assert.ok(geometry.labelHeight>=44&&geometry.within,JSON.stringify(geometry));
   assert.equal(geometry.opacity,"0");assert.equal(geometry.position,"absolute");
   assert.equal(geometry.checked,false);assert.ok(geometry.scroll<=geometry.client+1,JSON.stringify(geometry));
   assert.equal(await page.locator("#vegan-guidance").isVisible(),false);
   assert.equal(await page.locator(".recipe-safety").getAttribute("open"),null);
   if(width===430){await page.locator(".ingredients-heading").scrollIntoViewIfNeeded();await page.screenshot({path:"ui-test-artifacts/"+engine.name()+"-430-off.png"});}
   await page.locator("#vegan-toggle").check();
   assert.match(await page.locator("[data-ingredient-index='2']").innerText(),/15 г сиропа агавы/);
   await page.locator("#vegan-option-2").selectOption("maple");
   assert.match(await page.locator("[data-ingredient-index='2']").innerText(),/15 г кленового/);
   await page.locator("#liquor-volume").focus();await page.keyboard.press("End");
   assert.equal(await page.locator("#volume-display").innerText(),"1,75 л");
   assert.match(await page.locator("[data-ingredient-index='2']").innerText(),/52,5 г кленового/);
   if(width===430){await page.locator(".ingredients-heading").scrollIntoViewIfNeeded();await page.screenshot({path:"ui-test-artifacts/"+engine.name()+"-430-on.png"});}
   await page.locator("#en").click();
   assert.match(await page.locator("[data-ingredient-index='2']").innerText(),/52.5 g maple syrup/);
   await page.locator("#vegan-toggle").uncheck();
   assert.match(await page.locator("[data-ingredient-index='2']").innerText(),/52.5 g honey/);
   assert.equal(await page.locator("#vegan-guidance").isVisible(),false);
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
}
console.log("Responsive recipe UI passed in Chromium and WebKit at 320, 390, 430, 768 and 1280px.");
