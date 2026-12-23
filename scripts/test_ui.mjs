import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";
import {mkdir,readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {routeComments,closeCommentServers} from "./fixtures/comments-stub.mjs";
const base=process.env.TEST_BASE_URL||"http://127.0.0.1:8000";
await mkdir("ui-test-artifacts",{recursive:true});

async function assertWholeLabels(page){
 const failures=await page.evaluate(()=>{
   const selectors=[".ingredients-heading h2","#jar",".headspace-row label",".headspace-row output",".headspace-marks span",".jar-lines p",".recipe-heading h1",".stat strong",".stat span",".calculator-help summary",".compatible summary",".method-option h3",".recipe-page .ingredient-check span",".ingredient-icon",".units button",".languages button",".vegan-badge",".vegan-hint",".segmented button",".alt-note",".bitter-hint",".bitter-legend"];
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
 // Pages never reach the live comments API: config.json is served with the API off unless a test routes its own.
 // WebKit can fail a navigation with "internal error" while the previous page's lazy photo requests are
 // being aborted (the server logs BrokenPipe for them). Only that error is retried, once; assertions are not.
 const steady=p=>{const go=p.goto.bind(p);p.goto=async(url,o)=>{try{return await go(url,o)}catch(e){
  if(engine!==webkit||!/WebKit encountered an internal error/.test(e.message))throw e;
  await p.waitForTimeout(500);return go(url,o)}};return p};
 const newPage=async o=>{const p=steady(await browser.newPage(o));await p.route("**/config.json*",r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({commentsApi:"",turnstileSiteKey:""})}));return p};
 try{
  for(const width of [320,375,390,430,480,768,1280]){
   const page=await newPage({viewport:{width,height:900},deviceScaleFactor:1});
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
   // Header switches are 44 px touch targets at every width.
   const small=await page.locator(".units button,.languages button,#share").evaluateAll(els=>els.map(e=>e.getBoundingClientRect()).filter(r=>r.width<44||r.height<44).length);
   assert.equal(small,0,"header or share buttons under 44 px at "+width+"px");
   if(width===375){
    // WebKit throws SecurityError after 100 history.replaceState calls in 30 s; the amounts must keep updating anyway.
    const slider=page.locator("#headspace");await slider.focus();await page.keyboard.press("Home");
    const atZero=await vodka(page);
    for(let i=0;i<65;i++){await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowLeft")}
    await page.keyboard.press("End");
    assert.equal(await page.locator("#headspace-value").innerText(),"30 %",engine.name()+": "+errors.join("; "));
    const atThirty=await vodka(page);
    assert.notEqual(atThirty,atZero,"amounts frozen after 130 slider input events");
    await page.waitForFunction(()=>/head=30/.test(location.search),null,{timeout:5000});
    const fresh=await newPage({viewport:{width,height:900}});
    await fresh.goto(base+"/?recipe=blueberry&lang=ru&jar=ball-wm-64&head=30&units=metric");
    await fresh.locator("#jar").waitFor({state:"visible"});
    assert.equal(atThirty,await vodka(fresh));
    await fresh.close();
    await page.keyboard.press("Home");await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator("#headspace").inputValue(),"5");
    // A language switch right after a drag keeps the new value (the pending URL write goes out first).
    await page.evaluate(()=>{const s=document.querySelector("#headspace");s.value="6";s.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#en").click()});
    await page.locator("#jar").waitFor({state:"visible"});
    assert.equal(await page.locator("#headspace").inputValue(),"6");
    await page.locator("#ru").click();await page.locator("#jar").waitFor({state:"visible"});
    await page.locator("#headspace").focus();await page.keyboard.press("ArrowLeft");
    assert.equal(await page.locator("#headspace").inputValue(),"5");
    // The jar dialog stays open on a tap inside it (its padding too) and closes on the backdrop.
    await page.locator("#jar-view").click();
    const dialog=page.locator("#jar-dialog"),box=await dialog.boundingBox();
    await page.mouse.click(box.x+4,box.y+4);
    assert.equal(await dialog.evaluate(d=>d.open),true,"dialog closed by a tap on its padding");
    await page.mouse.click(box.x+box.width/2,box.y+box.height-3);
    assert.equal(await dialog.evaluate(d=>d.open),true,"dialog closed by a tap on its bottom padding");
    await page.mouse.click(2,2);
    assert.equal(await dialog.evaluate(d=>d.open),false,"backdrop tap did not close the dialog");
    assert.deepEqual(errors,[]);
    // Recipe comments (config routed on, Worker stubbed in-process).
    const commentPage=async(setup,url)=>{
     const p=await newPage({viewport:{width,height:900},deviceScaleFactor:1});
     const errs=[];p.on("pageerror",e=>errs.push(e.message));
     await setup(p);
     await p.goto(base+(url||"/?recipe=anise&lang=ru"));
     return {p,errs};
    };
    let apiUrl="";const withApi=async p=>{apiUrl=await routeComments(p,{base})};
    const {p:cp,errs:cerrs}=await commentPage(withApi);
    await cp.locator("#comment-form").waitFor({state:"visible"});
    // Same check the site makes: the encoded bytes must really be JPEG or WebP, whatever blob.type says.
    const canEncode=await cp.evaluate(()=>Promise.all(["image/jpeg","image/webp"].map(t=>new Promise(r=>{const c=document.createElement("canvas");c.width=c.height=4;c.toBlob(b=>r(b),t,0.8)}).then(async b=>{if(!b)return false;const x=new Uint8Array(await b.slice(0,12).arrayBuffer()),s=(i,j)=>String.fromCharCode(...x.slice(i,j));return t==="image/jpeg"?x[0]===0xff&&x[1]===0xd8&&x[2]===0xff:s(0,4)==="RIFF"&&s(8,12)==="WEBP"}))).then(r=>r.some(Boolean)));
    if(engine===chromium)assert.ok(canEncode,"Chromium must encode JPEG or WebP: the photo attachment path is not optional there");
    await cp.locator("#comment-name").fill("Андрей 🍋");
    await cp.locator('.comment-stars button[data-star="4"]').click();
    await cp.locator("#comment-text").fill("<img src=x onerror=alert(1)>");
    if(canEncode){
     await cp.locator("#comment-photos").setInputFiles(fileURLToPath(new URL("./fixtures/comment-photo.jpg",import.meta.url)));
     await cp.locator(".comment-preview").waitFor({state:"visible"});
    }else console.log(engine.name()+": canvas cannot encode JPEG or WebP here; skipping the photo attachment assertions.");
    const apiLog=[];cp.on("response",r=>{if(r.url().startsWith(apiUrl+"/"))apiLog.push(r.request().method()+" "+r.status()+" "+r.url().slice(apiUrl.length))});
    cp.on("console",m=>{if(m.type()==="error"||m.type()==="warning")apiLog.push("console "+m.type()+": "+m.text())});
    await cp.locator("#comment-send").dblclick();
    // Fail with what the form and the API said, not just a timeout.
    await cp.waitForFunction(()=>document.querySelector(".comment-list .comment")||document.querySelector(".comment-error")?.textContent.trim()).catch(()=>{});
    if(!await cp.locator(".comment-list .comment").count())assert.fail(engine.name()+": comment not posted; form error: "+JSON.stringify(await cp.locator(".comment-error").textContent())+"; API: "+JSON.stringify(apiLog));
    await cp.waitForTimeout(500);
    assert.equal(await cp.locator(".comment-list .comment").count(),1,"double tap on Send must post once");
    assert.equal(await cp.locator(".comment-list .comment").first().locator(".comment-name").innerText(),"Андрей 🍋");
    assert.equal(await cp.locator(".comment-list .comment-text").first().textContent(),"<img src=x onerror=alert(1)>");
    assert.equal(await cp.locator('.comment-list img[src="x"]').count(),0,"comment HTML must not be injected");
    if(canEncode)assert.equal(await cp.locator(".comment-list .comment-photos img").count(),1,"one thumbnail");
    await cp.waitForFunction(()=>/4/.test(document.querySelector(".comments-rating")?.textContent||"")&&/1 оценка/.test(document.querySelector(".comments-rating").textContent));
    await noScroll(cp,width);
    assert.deepEqual(cerrs,[]);
    // The visitor name is remembered across a reload.
    await cp.reload();
    await cp.locator("#comment-form").waitFor({state:"visible"});
    assert.equal(await cp.locator("#comment-name").inputValue(),"Андрей 🍋");
    assert.equal(await cp.locator(".comment-list .comment").count(),1,"comment survives a reload");
    // Own comments can be deleted.
    await cp.locator(".comment-list .comment-delete").first().click();
    await cp.waitForFunction(()=>document.querySelectorAll(".comment-list .comment").length===0);
    assert.deepEqual(cerrs,[]);
    // Someone else's comment: no delete button until admin mode.
    await cp.locator('.comment-stars button[data-star="5"]').click();
    await cp.locator("#comment-send").click();
    await cp.locator(".comment-list .comment").waitFor({state:"visible"});
    await cp.evaluate(()=>localStorage.removeItem("infusion-visitor"));
    await cp.reload();
    await cp.locator(".comment-list .comment").waitFor({state:"visible"});
    assert.equal(await cp.locator(".comment-list .comment-delete").count(),0,"a visitor cannot delete someone else's comment");
    // Triple tap on the header icon opens admin mode; a wrong token is refused.
    await cp.locator(".brandmark").click({clickCount:3});
    await cp.locator("#admin-dialog").waitFor({state:"visible"});
    await cp.locator("#admin-token").fill("wrong");
    await cp.locator("#admin-enter").click();
    await cp.waitForFunction(()=>document.querySelector(".admin-error")?.textContent==="Неверный админ-токен");
    assert.equal(await cp.evaluate(()=>localStorage.getItem("infusion-admin")),null);
    await cp.locator("#admin-token").fill("test-admin-token");
    await cp.locator("#admin-enter").click();
    await cp.locator("#admin-dialog").waitFor({state:"hidden"});
    assert.equal(await cp.evaluate(()=>document.documentElement.classList.contains("admin-mode")),true);
    assert.match(cp.url(),/recipe=anise/,"a triple tap must not follow the icon's link");
    await cp.locator(".comment-list .comment-delete").waitFor({state:"visible"});
    cp.once("dialog",d=>d.accept());
    await cp.locator(".comment-list .comment-delete").first().click();
    await cp.waitForFunction(()=>document.querySelectorAll(".comment-list .comment").length===0);
    // Admin mode survives a reload; a second triple tap leaves it.
    await cp.reload();
    await cp.locator("#comment-form").waitFor({state:"visible"});
    assert.equal(await cp.evaluate(()=>document.documentElement.classList.contains("admin-mode")),true);
    await cp.locator(".brandmark").click({clickCount:3});
    await cp.locator("#admin-exit").click();
    await cp.locator("#admin-dialog").waitFor({state:"hidden"});
    assert.equal(await cp.evaluate(()=>[document.documentElement.classList.contains("admin-mode"),localStorage.getItem("infusion-admin")]).then(String),"false,");
    // One tap on the icon still goes home.
    await cp.locator(".brandmark").click();
    await cp.waitForURL(u=>!/recipe=/.test(u.search));
    assert.deepEqual(cerrs,[]);
    await cp.close();
    // API down: the recipe still renders and the section says so quietly.
    const {p:dp,errs:derrs}=await commentPage(async p=>{
     await p.route("**/config.json*",r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({commentsApi:"https://api.test",turnstileSiteKey:""})}));
     await p.route("https://api.test/**",r=>r.abort());
    });
    await dp.locator("#jar").waitFor({state:"visible"});
    await dp.locator(".comments-unavailable").waitFor({state:"visible"});
    assert.equal(await dp.locator(".comments-unavailable").innerText(),"Отзывы сейчас недоступны");
    assert.equal(await dp.locator("#comment-form").count(),0);
    assert.deepEqual(derrs,[]);
    await dp.close();
    // Empty commentsApi: no comments section at all.
    const {p:np,errs:nerrs}=await commentPage(async()=>{});
    await np.locator("#jar").waitFor({state:"visible"});
    await np.waitForTimeout(500);
    assert.equal(await np.locator(".comments").count(),0);
    assert.deepEqual(nerrs,[]);
    await np.close();
   }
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
   // Bitterness marker: a tap opens the hint inside the screen, Esc or a tap elsewhere closes it, a substitute has its own.
   await page.goto(base+"/?recipe=blueberry&lang=ru");
   await page.locator("#jar").waitFor({state:"visible"});
   assert.equal(await page.locator("[data-row='blueberry'] .bitter-mark").isVisible(),false);
   assert.equal(await page.locator("#bitter-legend").isVisible(),true);
   const mark=page.locator("[data-row='lemon-zest'] .bitter-mark"),hint=page.locator("[data-row='lemon-zest'] .bitter-hint");
   const size=await mark.boundingBox();assert.ok(size.width>=44&&size.height>=44,"bitter mark under 44 px at "+width+"px");
   assert.equal(await hint.isVisible(),false);
   await mark.click();
   assert.equal(await mark.getAttribute("aria-expanded"),"true");
   assert.match(await hint.innerText(),/Может горчить\s+Через неделю/);
   const hb=await hint.boundingBox();assert.ok(hb.x>=0&&hb.x+hb.width<=width,"bitter hint clipped at "+width+"px");
   await noScroll(page,width);
   await page.keyboard.press("Escape");
   assert.equal(await hint.isVisible(),false);
   await mark.click();
   await page.locator(".ingredients-heading h2").click();
   assert.equal(await hint.isVisible(),false);
   await page.locator("select[data-alt='lemon-zest']").selectOption("dried-citrus-peel");
   await mark.click();
   assert.match(await hint.innerText(),/раньше свежей цедры[\s\S]*sous vide[\s\S]*3–4 ч/);
   await page.locator("select[data-alt='lemon-zest']").selectOption("");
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
  // Dishes: the Drinks/Food switch appears only once the catalogue has a dish; the dish page
  // scales by servings, lists numbered steps and shows only https links.
  {
   const plain=await newPage({viewport:{width:390,height:900}});
   await plain.goto(base+"/?lang=en");
   await plain.locator("#grid .recipe-card").first().waitFor();
   assert.equal(await plain.locator(".section-switch").count(),0);
   await plain.close();
   const dish=JSON.parse(await readFile(new URL("./fixtures/dish-recipe.json",import.meta.url),"utf8"));
   for(const width of [320,768]){
    const page=await newPage({viewport:{width,height:900}});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    let drinks=0;
    await page.route("**/recipes.json*",async r=>{const res=await r.fetch();const list=await res.json();drinks=list.length;await r.fulfill({response:res,body:JSON.stringify([...list,dish])})});
    await page.goto(base+"/?lang=en");
    await page.locator(".section-switch").waitFor();
    await page.getByRole("button",{name:"Food",exact:true}).click();
    assert.equal(await page.locator("#grid .recipe-card").count(),1);
    assert.equal(await page.locator("#filter").isVisible(),false);
    assert.equal(await page.locator("#catalog-note").isVisible(),false);
    assert.match(page.url(),/[?&]section=food/);
    assert.match(await page.locator("#grid .recipe-card").innerText(),/Side dish[\s\S]*35 min/);
    await page.getByRole("button",{name:"Drinks",exact:true}).click();
    assert.ok(drinks>40,"recipes.json was not loaded");
    assert.equal(await page.locator("#grid .recipe-card").count(),drinks);
    await noScroll(page,width);
    await page.goto(base+"/?recipe=test-garlic-rice&lang=en");
    await page.locator("#servings").waitFor({state:"visible"});
    assert.equal(await page.locator(".recipe-steps li").count(),3);
    assert.equal(await page.locator("[data-ingredient-index='3']").innerText(),"salt to taste");
    await page.locator("#servings").selectOption("2");
    assert.equal(await page.locator("[data-ingredient-index='0']").innerText(),"1 cup rice");
    assert.equal(await page.locator("[data-ingredient-index='1']").innerText(),"2 garlic cloves");
    const links=await page.locator(".link-card").evaluateAll(a=>a.map(x=>[x.dataset.kind,x.getAttribute("href"),x.getAttribute("rel")]));
    assert.deepEqual(links.map(l=>l[0]),["instagram","youtube"]);
    assert.ok(links.every(l=>l[1].startsWith("https://")&&/noopener/.test(l[2])));
    assert.match(await page.locator(".recipe-source").innerText(),/Source: ReciMe/);
    await page.locator("#ru").click();
    assert.equal(await page.locator("[data-ingredient-index='1']").innerText(),"2 зубчика чеснока");
    assert.match(await page.locator(".link-card").first().innerText(),/Смотреть в Instagram/);
    await noScroll(page,width);
    await assertWholeLabels(page);
    assert.deepEqual(errors,[]);
    await page.close();
   }
  }
  // Admin mode: the owner adds a photo and a link to a recipe, sees them on the page and the
  // catalogue card, and deletes them. Visitors see them without the panel.
  {
   const page=await newPage({viewport:{width:390,height:900},deviceScaleFactor:1});
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   const api=await routeComments(page,{base});
   await page.addInitScript(()=>localStorage.setItem("infusion-admin","test-admin-token"));
   await page.goto(base+"/?recipe=anise&lang=en");
   await page.locator("#owner-media").waitFor({state:"visible"});
   const canEncode=await page.evaluate(()=>new Promise(r=>{const c=document.createElement("canvas");c.width=c.height=4;c.toBlob(b=>r(!!b&&/jpeg|webp/.test(b.type)),"image/webp",0.8)}));
   if(canEncode){
    await page.locator("#owner-caption").fill("Our batch");
    await page.locator("#owner-photo").setInputFiles(fileURLToPath(new URL("./fixtures/comment-photo.jpg",import.meta.url)));
    await page.locator(".owner-item img").waitFor({state:"visible"});
    assert.match(await page.locator("#credit").innerText(),/^1 \/ \d+ · Own photo · Our batch$/);
    assert.ok((await page.locator("#gallery-main").getAttribute("src")).startsWith(api+"/photos/owner/anise/"));
   }else console.log(engine.name()+": canvas cannot encode; skipping the own-photo upload.");
   await page.locator("#owner-url").fill("http://example.com/");
   await page.locator("#owner-save").click();
   assert.equal(await page.locator(".owner-status").innerText(),"Enter a link that starts with https://");
   await page.locator("#owner-url").fill("https://www.instagram.com/reel/abc/");
   await page.locator("#owner-title").fill("Reel");
   await page.locator("#owner-save").click();
   await page.locator("#links-slot .link-card[data-kind='instagram']").waitFor();
   assert.match(await page.locator("#links-slot .link-card").innerText(),/Watch on Instagram\s+Reel/);
   await noScroll(page,390);
   // A visitor (no admin token) sees the photo and link but no panel; the card uses the own photo.
   const visitor=await newPage({viewport:{width:390,height:900},deviceScaleFactor:1});
   await visitor.route("**/config.json*",r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({commentsApi:api,turnstileSiteKey:""})}));
   await visitor.goto(base+"/?recipe=anise&lang=en");
   await visitor.locator("#links-slot .link-card").waitFor();
   assert.equal(await visitor.locator("#owner-media").count(),0);
   if(canEncode){
    await visitor.goto(base+"/?lang=en");
    await visitor.waitForFunction(a=>document.querySelector('img[data-slug="anise"]')?.src.startsWith(a+"/photos/owner/"),api);
   }
   await visitor.close();
   // Delete everything again.
   page.on("dialog",d=>d.accept());
   for(let n=await page.locator(".owner-delete").count();n>0;n--){await page.locator(".owner-delete").first().click();await page.waitForFunction(k=>document.querySelectorAll(".owner-delete").length<k,n)}
   assert.equal(await page.locator("#links-slot .link-card").count(),0);
   assert.doesNotMatch(await page.locator("#credit").innerText(),/Own photo/);
   assert.deepEqual(errors,[]);
   await page.close();
  }
  // Share: the system share sheet gets the recipe link; without one the link is copied, or shown to copy by hand.
  {
   const page=await newPage({viewport:{width:390,height:900}});
   await page.addInitScript(()=>{window.__shared=null;navigator.share=d=>{window.__shared=d;return Promise.resolve()}});
   await page.goto(base+"/?recipe=blueberry&lang=en");
   await page.locator("#jar").waitFor({state:"visible"});
   await page.getByRole("button",{name:"Share this recipe"}).click();
   const shared=await page.waitForFunction(()=>window.__shared).then(h=>h.jsonValue());
   assert.match(shared.url,/[?&]recipe=blueberry/);assert.match(shared.url,/[?&]lang=en/);assert.match(shared.title,/Infusion Lab$/);
   await page.close();
   const copy=await newPage({viewport:{width:390,height:900}});
   await copy.addInitScript(()=>{window.__copied=null;Object.defineProperty(navigator,"share",{value:undefined});Object.defineProperty(navigator,"clipboard",{value:{writeText:t=>{window.__copied=t;return Promise.resolve()}}})});
   await copy.goto(base+"/?recipe=vegan-strawberry-milkshake&lang=ru");
   await copy.locator("#servings").waitFor({state:"visible"});
   await copy.locator("#share").click();
   await copy.locator("#share-status").filter({hasText:"Ссылка скопирована"}).waitFor();
   assert.match(await copy.evaluate(()=>window.__copied),/[?&]recipe=vegan-strawberry-milkshake/);
   await copy.close();
   const manual=await newPage({viewport:{width:320,height:900}});
   await manual.addInitScript(()=>{Object.defineProperty(navigator,"share",{value:undefined});Object.defineProperty(navigator,"clipboard",{value:{writeText:()=>Promise.reject(new Error("denied"))}})});
   await manual.goto(base+"/?recipe=blueberry&lang=en");
   await manual.locator("#jar").waitFor({state:"visible"});
   await manual.locator("#share").click();
   assert.match(await manual.locator(".share-link").inputValue(),/[?&]recipe=blueberry/);
   await noScroll(manual,320);
   await manual.close();
  }
 }finally{await browser.close();await closeCommentServers()}
}
console.log("Responsive recipe UI passed in Chromium and WebKit at 320, 375, 390, 430, 480, 768 and 1280px.");
