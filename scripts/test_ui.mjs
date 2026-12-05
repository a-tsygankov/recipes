import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const base=process.env.TEST_BASE_URL||"http://127.0.0.1:8000";
await mkdir("ui-test-artifacts",{recursive:true});

async function assertWholeLabels(page){
 const failures=await page.evaluate(()=>{
   const selectors=[".ingredients-heading h2","#jar",".headspace-row label",".headspace-row output",".headspace-marks span",".jar-lines p",".recipe-heading h1",".stat strong",".stat span",".calculator-help summary",".compatible summary",".method-option h3",".recipe-page .ingredient-check span",".ingredient-icon",".units button",".languages button",".vegan-badge",".vegan-hint",".segmented button",".alt-note"];
   const errors=[];
   for(const el of document.querySelectorAll(selectors.join(","))){
     if(!el.getClientRects().length)continue;
     const r=el.getBoundingClientRect();
     if(r.left< -1||r.right>document.documentElement.clientWidth+1)errors.push("Clipped element: "+(el.id||el.className||el.tagName));
     const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
     let node;
     while(node=walker.nextNode()){
       for(const m of node.textContent.matchAll(/[\p{L}\p{N}]+/gu)){
         const range=document.createRange();range.setStart(node,m.index);range.setEnd(node,m.index+m[0].length);
         const rects=[...range.getClientRects()].filter(r=>r.width>0);
         if(rects.length>1)errors.push("Split word: "+m[0]+" in "+el.textContent);
         if(rects.some(r=>r.left< -1||r.right>document.documentElement.clientWidth+1))errors.push("Clipped word: "+m[0]);
       }
     }
   }
   return errors;
 });
 assert.deepEqual(failures,[]);
}
const noScroll=async(page,width)=>{const g=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));assert.ok(g.scroll<=g.client+1,"horizontal scroll at "+width+"px: "+JSON.stringify(g))};
const vodka=page=>page.locator("[data-row='vodka'] .ingredient-text").innerText();

for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
  for(const width of [320,375,390,430,480,768,1280]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base+"/?recipe=blueberry&lang=ru");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("#jar").inputValue(),"ball-wm-64");
   assert.match(await vodka(page),/^11\d0 мл водки/);
   assert.match(await page.locator("#vodka-line").innerText(),/^11\d0\sмл водки.* · 1\sл \+ 1\d0\sмл$/);
   assert.equal(await page.locator("#units-metric").getAttribute("aria-pressed"),"true");
   assert.equal(await page.locator("#headspace").inputValue(),"5");
   assert.ok(await page.locator(".ingredient-icon").count()>=4);
   await noScroll(page,width);
   await assertWholeLabels(page);
   const markGap=await page.locator(".headspace-marks span").evaluateAll(els=>{const r=els.map(e=>e.getBoundingClientRect());return Math.min(...r.slice(1).map((b,i)=>b.left-r[i].right))});
   assert.ok(markGap>0,"headspace marks overlap at "+width+"px: "+markGap);
   assert.equal(await page.locator(".recipe-safety").getAttribute("open"),null);
   assert.equal(await page.locator("#sous-vide-hint").isVisible(),false);
   if(width===430){await page.locator(".ingredients-heading").scrollIntoViewIfNeeded();await page.screenshot({path:"ui-test-artifacts/"+engine.name()+"-430-jar.png"});}
   await page.locator("#jar").selectOption("recipe");
   assert.equal(await vodka(page),"500 мл водки (40%)");
   assert.equal(await page.locator("#headspace").isVisible(),false);
   await page.locator("#jar").selectOption("jar-1l");
   assert.equal(await page.locator("#headspace").isVisible(),true);
   const before=await vodka(page);
   await page.locator("#headspace").focus();await page.keyboard.press("End");
   assert.equal(await page.locator("#headspace").inputValue(),"30");
   assert.notEqual(await vodka(page),before);
   await page.keyboard.press("Home");
   assert.equal(await page.locator("#sous-vide-hint").isVisible(),true);
   await page.keyboard.press("End");
   await page.locator("#units-us").click();
   assert.equal(await page.locator("#units-us").getAttribute("aria-pressed"),"true");
   assert.match(await vodka(page),/жидк\. унц\./);
   await page.reload();
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("#jar").inputValue(),"jar-1l");
   assert.equal(await page.locator("#headspace").inputValue(),"30");
   assert.equal(await page.locator("#units-us").getAttribute("aria-pressed"),"true");
   assert.match(await vodka(page),/жидк\. унц\./);
   // The reloaded URL carries jar/head/units; a bare link must restore them from storage.
   await page.goto(base+"/?recipe=blueberry&lang=ru");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("#jar").inputValue(),"jar-1l");
   assert.equal(await page.locator("#headspace").inputValue(),"30");
   assert.equal(await page.locator("#units-us").getAttribute("aria-pressed"),"true");
   assert.match(await vodka(page),/жидк\. унц\./);
   await page.locator("#en").click();
   await page.locator("#jar").waitFor({state:"visible"});
   assert.match(await vodka(page),/fl oz/);
   await page.locator("#ru").click();
   await page.locator("#jar").waitFor({state:"visible"});
   await page.locator("#units-metric").click();
   await page.locator("#jar").selectOption("custom");
   await page.locator("#custom-ml").fill("750");
   await page.locator("#custom-ml").dispatchEvent("change");
   // Headspace is still 30 % from above: 750 ml x 0.7 below the line.
   assert.match(await page.locator("#jar-view").getAttribute("aria-label"),/под линией 52\d мл/);
   assert.equal(await page.locator("#custom-ml").inputValue(),"750");
   await noScroll(page,width);
   await assertWholeLabels(page);
   if(width===430){await page.locator(".ingredients-heading").scrollIntoViewIfNeeded();await page.screenshot({path:"ui-test-artifacts/"+engine.name()+"-430-custom.png"});}
   await page.locator("#en").click();
   await page.locator("#jar").waitFor({state:"visible"});
   await assertWholeLabels(page);
   assert.match(await vodka(page),/ml vodka \(40% ABV\)$/);
   await page.goto(base+"/?recipe=limoncello&lang=ru&jar=ball-wm-64&head=5");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.match(await page.locator("#finished-line").innerText(),/^Готовый напиток 1,\d+–1,\d+\sл$/);
   await noScroll(page,width);
   assert.deepEqual(errors,[]);
   await page.goto(base+"/?recipe=vegan-strawberry-milkshake&lang=en");
   await page.locator("#servings").waitFor({state:"visible"});
   assert.equal(await page.locator("#jar").count(),0);
   assert.equal(await page.locator(".recipe-safety").count(),0);
   await page.locator("#servings").selectOption("4");
   assert.match(await page.locator("[data-ingredient-index='0']").innerText(),/500 g frozen strawberries/);
   await page.locator("#ru").click();
   assert.match(await page.locator("[data-ingredient-index='0']").innerText(),/500 г замороженной клубники/);
   // The milkshake row says "frozen": its form is pinned, so no fresh/frozen control.
   assert.equal(await page.locator(".segmented").count(),0);
   assert.deepEqual(errors,[]);
   // Substitutes and the vegan badge (honey can be swapped).
   await page.goto(base+"/?recipe=horseradish&lang=ru");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("#vegan-badge").innerText(),"Можно веганским");
   assert.equal(await page.locator("#vegan-hint").innerText(),"замените мёд");
   assert.match(await page.locator(".calculator-help").textContent(),/Водку и сахар считаем веганскими/);
   await page.locator("#jar").selectOption("recipe");
   assert.equal(await page.locator("select[data-alt='honey'] option").first().textContent(),"как в рецепте");
   await page.locator("select[data-alt='honey']").selectOption("maple-syrup");
   assert.equal(await page.locator("[data-row='honey'] .ingredient-text").innerText(),"21 г кленового сиропа");
   assert.equal(await page.locator("[data-row='honey'] .alt-note").isVisible(),true);
   assert.match(await page.locator("#recipe-prep").innerText(),/кленовым сиропом/);
   assert.match(page.url(),/alt=honey:maple-syrup/);
   await noScroll(page,width);
   await assertWholeLabels(page);
   // A shared link wins over the stored choice.
   await page.goto(base+"/?recipe=horseradish&lang=ru&alt=honey:agave-syrup");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("select[data-alt='honey']").inputValue(),"agave-syrup");
   assert.equal(await page.locator("[data-row='honey'] .ingredient-text").innerText(),"15 г сиропа агавы");
   // Legacy links still open; their parameters are dropped.
   await page.goto(base+"/?recipe=horseradish&ml=1000&vegan=1&lang=ru");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.doesNotMatch(page.url(),/[?&](ml|vegan)=/);
   // Fresh/frozen: the frozen-berry step follows the chosen form and is remembered.
   await page.goto(base+"/?recipe=blueberry&lang=ru");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("#vegan-badge").innerText(),"Веганский");
   assert.equal(await page.locator("#vegan-hint").isVisible(),false);
   assert.equal(await page.locator("select[data-alt='blueberry']").count(),0);
   const forms=page.locator("[data-form='blueberry']");
   assert.equal(await forms.isVisible(),true);
   assert.equal(await page.locator("#frozen-step").isVisible(),false);
   await forms.getByRole("radio",{name:"замороженные"}).click();
   assert.equal(await forms.locator("[data-value='frozen']").getAttribute("aria-checked"),"true");
   assert.equal(await page.locator("#frozen-step").isVisible(),true);
   await noScroll(page,width);
   await assertWholeLabels(page);
   await page.reload();
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await forms.locator("[data-value='frozen']").getAttribute("aria-checked"),"true");
   assert.equal(await page.locator("#frozen-step").isVisible(),true);
   await page.goto(base+"/?recipe=blueberry&lang=ru");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("#frozen-step").isVisible(),true);
   await forms.getByRole("radio",{name:"свежие"}).click();
   assert.equal(await page.locator("#frozen-step").isVisible(),false);
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
}
console.log("Responsive recipe UI passed in Chromium and WebKit at 320, 375, 390, 430, 480, 768 and 1280px.");
