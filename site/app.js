import {alternatives,chosenAlternative,ingredientText,preparation,decodeChoices,encodeChoices} from "./vegan.mjs";
import {BASE_ML, MIN_ML, MAX_ML, STEP_ML, normalizeVolume, scaleIngredient} from "./proportions.mjs";
const strings={
ru:{catalog:"Рецепты",temps:"Температуры",eyebrow:"ДОМАШНИЕ НАСТОЙКИ / 30 РЕЦЕПТОВ",title:"Лаборатория настоек",intro:"Фрукты, ягоды, специи и травы. Выберите рецепт, сравните температуры sous vide и готовьте несколько настоек одновременно.",search:"Поиск по названию или ингредиентам…",all:"Все температуры",found:"Найдено",empty:"Ничего не найдено. Измените поиск или температуру.",back:"← Все рецепты",ingredients:"Ингредиенты",instructions:"Приготовление",traditional:"Обычное настаивание",sv:"Sous vide",duration:"Время",temperature:"Температура",recipe:"Рецепт",hours:"ч",compatible:"Настойки при той же температуре",noMatches:"Других рецептов при этой температуре нет.",tableTitle:"Температуры и время",tableIntro:"Выберите группу, чтобы приготовить несколько настоек в одной водяной бане. Время индивидуально для каждого рецепта.",safetyTitle:"Важно: экспериментальные режимы",safety:"Время и температура — ориентиры экстракции из нашей подборки, а не проверенные режимы безопасности или пастеризации. Нагревайте алкоголь только при допустимости по инструкции оборудования и ёмкости, без герметичной укупорки, при вентиляции, вдали от пламени, искр и источников воспламенения. При отсутствии подтверждения используйте холодное настаивание. Не открывайте горячие ёмкости. Храните фруктовые настойки в холодильнике.",coldStep:"Для обычного способа: выдержите подготовленную смесь в закрытой чистой банке в прохладном тёмном месте (свежие фрукты и травы — в холодильнике) указанное время.",warmStep:"Для sous vide: только при безопасной совместимости оборудования и ёмкости выдержите смесь при указанной температуре. Отсчёт после прогрева содержимого; не затягивайте крышку герметично. Оцените вкус после охлаждения; не открывайте горячую банку.",finish:"Процедите, при необходимости добавьте охлаждённый сахарный сироп по рецепту. Перелейте в чистую бутылку и дайте постоять 24–48 часов в холодильнике.",illustration:"Авторская иллюстрация (не фотография)",ingredientPhoto:"Фото ингредиента / Wikimedia Commons",imageCredit:"Источник изображения",notFound:"Рецепт не найден",failed:"Не удалось загрузить рецепты. Обновите страницу.",count:"рецептов"},
en:{catalog:"Recipes",temps:"Temperatures",eyebrow:"HOMEMADE INFUSIONS / 30 RECIPES",title:"The infusion lab",intro:"Fruit, berries, herbs and spices. Discover recipes, compare sous vide temperatures, and prepare multiple infusions in one bath.",search:"Search recipes or ingredients…",all:"All temperatures",found:"Found",empty:"No matches. Try another search or temperature.",back:"← All recipes",ingredients:"Ingredients",instructions:"Instructions",traditional:"Traditional infusion",sv:"Sous vide",duration:"Time",temperature:"Temperature",recipe:"Recipe",hours:"h",compatible:"Infusions at the same temperature",noMatches:"No other recipes at this temperature.",tableTitle:"Temperatures & timing",tableIntro:"Choose a group to prepare multiple infusions in one bath. Each recipe has its own duration.",safetyTitle:"Important: experimental timings",safety:"Temperatures and times are extraction estimates from our recipe collection, not validated safety or pasteurization schedules. Heat alcohol only if permitted by the equipment and container instructions, never tightly sealed, with ventilation and away from flames, sparks and ignition sources. If compatibility is uncertain, use cold infusion instead. Do not open hot containers. Refrigerate fruit infusions.",coldStep:"Traditional method: steep the prepared mixture in a clean closed jar in a cool dark place (refrigerate fresh fruit and herb infusions) for the indicated time.",warmStep:"Sous vide method: only with safely compatible equipment and containers, steep at the listed temperature. Start timing once the contents reach temperature; never tighten the lid to an airtight seal. Evaluate flavor after cooling; do not open a hot jar.",finish:"Strain, add cooled sugar syrup if specified, bottle in a clean container and rest in the refrigerator for 24–48 hours.",illustration:"Original illustration (not a photograph)",ingredientPhoto:"Ingredient photo / Wikimedia Commons",imageCredit:"Image source",notFound:"Recipe not found",failed:"Unable to load recipes. Refresh this page.",count:"recipes"}};
const $=s=>document.querySelector(s), root=$("#app"), params=new URLSearchParams(location.search);
let lang=params.get("lang");
if(!["ru","en"].includes(lang)){try{lang=localStorage.getItem("infusion-lang")}catch{}}
if(!["ru","en"].includes(lang))lang=navigator.language.startsWith("ru")?"ru":"en";
let recipes=[],photos={},query=params.get("q")||"",filter=params.get("temp")||"";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
Object.assign(strings.ru,{calculator:"Калькулятор пропорций",liquorVolume:"Объём алкоголя",ml:"мл",reset:"Сбросить до 500 мл",scaleNote:"Количество ингредиентов пересчитывается автоматически. Дробные плоды и специи отмеряйте приблизительно; ненормированные добавки — по вкусу. Температура и время экстракции не масштабируются.",scaleMultiplier:"От исходного рецепта"});
Object.assign(strings.en,{calculator:"Proportion calculator",liquorVolume:"Liquor volume",ml:"ml",reset:"Reset to 500 ml",scaleNote:"Ingredient quantities update automatically. Estimate fractional fruits and spices; adjust unmeasured seasonings to taste. Extraction temperature and time do not scale.",scaleMultiplier:"Of the original recipe"});
Object.assign(strings.ru,{vegan:"Веган",veganOn:"Веганские ингредиенты",veganOff:"Исходный рецепт",veganHelp:"Мёд заменяется растительным подсластителем; сахар и алкоголь — подтверждённо веганскими аналогами. Используйте фрукты без пчелиного воска и шеллака, особенно если нужна кожура. Проверяйте добавки и обработку покупных продуктов.",veganChoose:"Выберите замену",veganRecommended:"Рекомендуем",veganNote:"Количество сиропа — ориентир: сладость различается, добавляйте по вкусу.",veganSource:"Подробнее о проверке сахара и осветлителей"});
Object.assign(strings.en,{vegan:"Vegan",veganOn:"Vegan ingredients",veganOff:"Original recipe",veganHelp:"Honey is replaced with plant-based sweeteners; sugar and liquor with verified vegan equivalents. Choose fruit without beeswax or shellac, especially when using peel. Check additives and processing of packaged ingredients.",veganChoose:"Choose an alternative",veganRecommended:"Recommended",veganNote:"Syrup amounts are starting estimates: sweetness varies, adjust to taste.",veganSource:"More about sugar and clarifying agents"});
let veganMode=params.get("vegan")==="1", veganChoices=decodeChoices(params.get("vopts"));
let volume=normalizeVolume(params.get("ml"));
const t=k=>strings[lang][k];
const url=(recipe,view)=>{let p=new URLSearchParams({lang});if(recipe){p.set("recipe",recipe);if(volume!==BASE_ML)p.set("ml",String(volume))}if(veganMode)p.set("vegan","1");if(view)p.set("view",view);return "?"+p};
const catUrl=()=>{let p=new URLSearchParams({lang});if(query)p.set("q",query);if(filter)p.set("temp",filter);if(veganMode)p.set("vegan","1");return "?"+p};
const temp=r=>Math.round(r.temp*9/5+32)+"°F / "+r.temp+"°C";
const hours=r=>r.hours[0]===r.hours[1]?r.hours[0]+" "+t("hours"):r.hours.join("–")+" "+t("hours");
const note=()=>'<aside class="note"><strong>'+t("safetyTitle")+'</strong><p>'+t("safety")+'</p></aside>';
function artwork(r){const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><defs><linearGradient id="b" x2="1" y2="1"><stop stop-color="#f3e6d1"/><stop offset="1" stop-color="'+r.color+'"/></linearGradient><linearGradient id="g"><stop stop-color="#fff" stop-opacity=".8"/><stop offset=".4" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient></defs><rect width="640" height="480" fill="url(#b)"/><circle cx="320" cy="220" r="186" fill="#fff" opacity=".14"/><ellipse cx="320" cy="414" rx="158" ry="19" fill="#30291c" opacity=".18"/><rect x="210" y="105" width="220" height="300" rx="46" fill="#fff" fill-opacity=".23" stroke="#fff" stroke-opacity=".75" stroke-width="4"/><path d="M214 206 Q320 187 426 206 V357 Q426 401 382 401 H258 Q214 401 214 357Z" fill="'+r.color+'" opacity=".85"/><rect x="210" y="105" width="220" height="300" rx="46" fill="url(#g)" opacity=".55"/><rect x="215" y="87" width="210" height="42" rx="8" fill="#57534a"/><path d="M224 103h192M224 114h192" stroke="#d6cbbb" opacity=".6" stroke-width="2"/><rect x="239" y="228" width="162" height="116" rx="5" fill="#faf4e7"/><text x="320" y="260" text-anchor="middle" font-size="12" letter-spacing="3" font-family="sans-serif" fill="#4d4b3b">INFUSION LAB</text><text x="320" y="315" font-size="44" text-anchor="middle" font-family="Georgia,serif" fill="#3e5546">'+String(r.id).padStart(2,"0")+'</text><text x="140" y="391" font-size="91" text-anchor="middle">'+r.icon+'</text><text x="500" y="370" font-size="73" text-anchor="middle">'+r.icon+'</text></svg>';return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}
function image(r){const p=photos[r.slug];return '<img class="photo" loading="lazy" decoding="async" data-slug="'+r.slug+'" src="'+esc(p?.file||artwork(r))+'" alt="'+esc(r.name[lang]+(p?" — "+t("ingredientPhoto"):" — "+t("illustration")))+'">'}
function credit(r){let p=photos[r.slug];return '<figcaption class="credit" id="credit">'+(p?esc(t("ingredientPhoto"))+' · <a href="'+esc(p.source)+'" target="_blank" rel="noopener">'+esc(p.artist||t("imageCredit"))+'</a> · <a href="'+esc(p.licenseUrl)+'" target="_blank" rel="noopener">'+esc(p.license)+'</a>':esc(t("illustration")))+'</figcaption>'}
function wireImages(){root.querySelectorAll("img[data-slug]").forEach(img=>img.addEventListener("error",()=>{let r=recipes.find(x=>x.slug===img.dataset.slug);if(r){img.src=artwork(r);img.alt=r.name[lang]+" — "+t("illustration");let c=$("#credit");if(c)c.textContent=t("illustration")}}, {once:true}))}
function table(list){return '<div class="table-wrap"><table><thead><tr>'+["recipe","temperature","duration","traditional"].map(k=>'<th scope="col">'+t(k)+'</th>').join("")+'</tr></thead><tbody>'+list.map(r=>'<tr><td><a href="'+url(r.slug)+'">'+esc(r.name[lang])+'</a></td><td>'+temp(r)+'</td><td>'+hours(r)+'</td><td>'+esc(r.regular[lang])+'</td></tr>').join("")+'</tbody></table></div>'}
function cards(){let terms=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);let list=recipes.filter(r=>(!filter||String(r.temp)===filter)&&terms.every(s=>[r.slug,r.name.ru,r.name.en,...r.ingredients.ru,...r.ingredients.en].join(" ").toLocaleLowerCase().includes(s)));$("#count").textContent=t("found")+": "+list.length+" / "+recipes.length;$("#grid").innerHTML=list.length?list.map(r=>'<a class="recipe-card" href="'+url(r.slug)+'">'+image(r)+'<div class="card-body"><span class="number">NO. '+String(r.id).padStart(2,"0")+'</span><h3>'+esc(r.name[lang])+'</h3><div class="meta"><span class="chip">'+temp(r)+'</span><span class="chip reg">'+hours(r)+'</span></div></div></a>').join(""):'<p class="empty">'+t("empty")+'</p>';wireImages()}
function catalog(){root.innerHTML='<section class="hero"><p class="eyebrow">'+t("eyebrow")+'</p><h1>'+t("title")+'</h1><p class="lede">'+t("intro")+'</p></section><div class="controls"><label class="search"><span aria-hidden="true">⌕</span><input id="search" type="search" aria-label="'+t("search")+'" placeholder="'+t("search")+'" value="'+esc(query)+'"></label><select id="filter" aria-label="'+t("temperature")+'"><option value="">'+t("all")+'</option>'+[...new Set(recipes.map(r=>r.temp))].sort((a,b)=>a-b).map(n=>'<option value="'+n+'" '+(String(n)===filter?'selected':'')+'>'+temp({temp:n})+'</option>').join("")+'</select></div><p id="count" class="count" aria-live="polite"></p><section class="grid" id="grid"></section>'+note();$("#search").addEventListener("input",e=>{query=e.target.value;history.replaceState(null,"",catUrl());cards()});$("#filter").addEventListener("change",e=>{filter=e.target.value;history.replaceState(null,"",catUrl());cards()});cards()}


function veganControl(){
  return '<div class="vegan-control"><div><strong>'+t("vegan")+'</strong><span id="vegan-status">'+t(veganMode?"veganOn":"veganOff")+'</span></div><label class="vegan-switch"><input type="checkbox" role="switch" id="vegan-toggle" aria-label="'+t("vegan")+'" '+(veganMode?'checked':'')+'><span aria-hidden="true"></span></label></div><div id="vegan-guidance" class="vegan-guidance" '+(veganMode?'':'hidden')+'><p>'+t("veganHelp")+'</p><p>'+t("veganNote")+'</p><a href="https://vegan.org/vegan-faq/do-you-accept-products-that-contain-refined-sugar" target="_blank" rel="noopener">'+t("veganSource")+'</a> · <a href="https://vegan.org/vegan-faq/clarifying-agents" target="_blank" rel="noopener">'+(lang==="ru"?"Осветлители":"Clarifying agents")+'</a></div>';
}
function ingredientRows(r){
  return r.ingredients[lang].map((s,i)=>'<li class="ingredient-row"><label><input type="checkbox"> <span data-ingredient-index="'+i+'">'+esc(ingredientText(r,i,lang,volume,veganMode,veganChoices))+'</span></label><div data-vegan-options="'+i+'" class="vegan-options" hidden></div></li>').join("");
}
function refreshVegan(r,resetChanged=false){
  $("#vegan-status").textContent=t(veganMode?"veganOn":"veganOff");
  $("#vegan-guidance").hidden=!veganMode;
  $("#recipe-prep").textContent=preparation(r,lang,veganMode);
  root.querySelectorAll("[data-ingredient-index]").forEach(el=>{
    const i=Number(el.dataset.ingredientIndex), next=ingredientText(r,i,lang,volume,veganMode,veganChoices);
    if(resetChanged&&el.textContent!==next)el.closest("label").querySelector("input").checked=false;
    el.textContent=next;
  });
  root.querySelectorAll("[data-vegan-options]").forEach(el=>{
    const i=Number(el.dataset.veganOptions), opts=veganMode?alternatives(r,i,lang):[];
    el.hidden=!opts.length;
    if(!opts.length){el.innerHTML="";return}
    const chosen=chosenAlternative(r,i,lang,veganChoices);
    el.innerHTML=(opts.length>1?'<label class="alternative-label" for="vegan-option-'+i+'">'+t("veganChoose")+'</label><select id="vegan-option-'+i+'" data-vegan-choice="'+i+'">'+opts.map((o,j)=>'<option value="'+o.id+'" '+(o.id===chosen.id?'selected':'')+'>'+esc(scaleIngredient(o.text,volume,lang))+(j===0?' · '+t("veganRecommended"):'')+'</option>').join("")+'</select>':'')+'<p>'+esc(chosen.note)+'</p>';
  });
}
function syncVeganUrl(){
  const p=new URLSearchParams(location.search);
  if(veganMode){p.set("vegan","1");const encoded=encodeChoices(veganChoices);if(encoded)p.set("vopts",encoded);else p.delete("vopts")}
  else {p.delete("vegan");p.delete("vopts")}
  history.replaceState(null,"","?"+p);
  root.querySelectorAll("details a[href]").forEach(link=>{const q=new URLSearchParams(link.search);if(q.has("recipe")){if(veganMode)q.set("vegan","1");else q.delete("vegan");q.delete("vopts");link.href="?"+q}});
  $("#home").href=catUrl();$("#catalog-nav").href=catUrl();$("#temps-nav").href=url(null,"temperatures");
  const back=root.querySelector(".breadcrumb a");if(back)back.href=catUrl();
}
function wireVegan(r){
  $("#vegan-toggle").addEventListener("change",e=>{veganMode=e.target.checked;refreshVegan(r,true);syncVeganUrl()});
  root.querySelector(".ingredients-panel").addEventListener("change",e=>{
    if(!e.target.matches("[data-vegan-choice]"))return;
    const i=Number(e.target.dataset.veganChoice);
    veganChoices[i]=e.target.value;refreshVegan(r,true);syncVeganUrl();
    $("#vegan-option-"+i)?.focus();
  });
  refreshVegan(r);
}

function calculator(){
  const marks=[100,500,1000,1500,2000], presets=[250,500,750,1000];
  return '<div class="calculator"><h3>'+t("calculator")+'</h3><div class="volume-heading"><label for="liquor-volume">'+t("liquorVolume")+'</label><output id="volume-display" for="liquor-volume">'+volume+' '+t("ml")+'</output></div><input id="liquor-volume" type="range" min="'+MIN_ML+'" max="'+MAX_ML+'" step="'+STEP_ML+'" value="'+volume+'" aria-valuetext="'+volume+' '+t("ml")+'"><div class="volume-marks" aria-hidden="true">'+marks.map((n,i)=>'<span style="left:'+((n-MIN_ML)/(MAX_ML-MIN_ML)*100)+'%" class="'+(i===0?"first":i===marks.length-1?"last":"")+'">'+n+'</span>').join("")+'</div><div class="volume-presets">'+presets.map(n=>'<button type="button" data-volume="'+n+'" aria-pressed="'+(volume===n)+'">'+n+' '+t("ml")+'</button>').join("")+'</div><div class="volume-foot"><span id="volume-factor"></span><button type="button" id="volume-reset">'+t("reset")+'</button></div><p class="small">'+t("scaleNote")+'</p></div>';
}
function wireCalculator(r){
  const slider=$("#liquor-volume");
  function update(value, writeUrl=true){
    volume=normalizeVolume(value);
    slider.value=String(volume);
    slider.style.setProperty("--fill",((volume-MIN_ML)/(MAX_ML-MIN_ML)*100)+"%");
    slider.setAttribute("aria-valuetext",volume+" "+t("ml"));
    $("#volume-display").textContent=volume+" "+t("ml");
    $("#volume-factor").textContent=new Intl.NumberFormat(lang,{maximumFractionDigits:2}).format(volume/BASE_ML)+"× · "+t("scaleMultiplier");
    root.querySelectorAll("[data-volume]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.volume)===volume)));
    refreshVegan(r);
    root.querySelectorAll("details a[href]").forEach(link=>{
      const p=new URLSearchParams(link.search);
      if(p.has("recipe")){if(volume===BASE_ML)p.delete("ml");else p.set("ml",String(volume));link.href="?"+p}
    });
    if(writeUrl){const p=new URLSearchParams(location.search);if(volume===BASE_ML)p.delete("ml");else p.set("ml",String(volume));history.replaceState(null,"","?"+p)}
  }
  slider.addEventListener("input",e=>update(e.target.value));
  root.querySelectorAll("[data-volume]").forEach(b=>b.addEventListener("click",()=>update(b.dataset.volume)));
  $("#volume-reset").addEventListener("click",()=>update(BASE_ML));
  update(volume,false);
}

function detail(r){const peers=recipes.filter(x=>x.temp===r.temp&&x.slug!==r.slug);root.innerHTML='<div class="breadcrumb"><a href="'+catUrl()+'">'+t("back")+'</a></div><article><section class="detail"><figure>'+image(r)+credit(r)+'</figure><div><p class="eyebrow">RECIPE / '+String(r.id).padStart(2,"0")+'</p><h1>'+esc(r.name[lang])+'</h1><div class="stats"><div class="stat"><span>'+t("sv")+'</span><strong>'+temp(r)+'</strong></div><div class="stat"><span>'+t("duration")+'</span><strong>'+hours(r)+'</strong></div><div class="stat" style="grid-column:1/-1"><span>'+t("traditional")+'</span><strong>'+esc(r.regular[lang])+'</strong></div></div></div></section>'+note()+'<div class="sections"><section class="panel ingredients-panel"><h2>'+t("ingredients")+'</h2>'+veganControl()+calculator()+'<ul>'+ingredientRows(r)+'</ul></section><section class="panel"><h2>'+t("instructions")+'</h2><ol><li id="recipe-prep">'+esc(preparation(r,lang,veganMode))+'</li><li>'+t("coldStep")+' <strong>'+esc(r.regular[lang])+'</strong>.</li><li>'+t("warmStep")+' <strong>'+temp(r)+' · '+hours(r)+'</strong>.</li><li>'+t("finish")+'</li></ol></section></div><details><summary>'+t("compatible")+' · '+temp(r)+' ('+peers.length+')</summary>'+(peers.length?table(peers):'<p class="small">'+t("noMatches")+'</p>')+'</details></article>';wireImages();wireVegan(r);wireCalculator(r);document.title=r.name[lang]+" · Infusion Lab"}
function temps(){let groups=[...new Set(recipes.map(r=>r.temp))].sort((a,b)=>a-b);root.innerHTML='<section class="hero"><p class="eyebrow">SOUS VIDE / '+recipes.length+'</p><h1>'+t("tableTitle")+'</h1><p class="lede">'+t("tableIntro")+'</p></section>'+note()+groups.map(n=>{let list=recipes.filter(r=>r.temp===n);return '<details class="table-group" open><summary>'+temp({temp:n})+' · '+list.length+' '+t("count")+'</summary>'+table(list)+'</details>'}).join("");document.title=t("tableTitle")+" · Infusion Lab"}
function render(){document.documentElement.lang=lang;document.title=t("title")+" · Infusion Lab";$("#ru").setAttribute("aria-pressed",String(lang==="ru"));$("#en").setAttribute("aria-pressed",String(lang==="en"));$("#catalog-nav").textContent=t("catalog");$("#temps-nav").textContent=t("temps");$("#catalog-nav").href=catUrl();$("#home").href=catUrl();$("#temps-nav").href=url(null,"temperatures");let p=new URLSearchParams(location.search),slug=p.get("recipe");if(slug){let r=recipes.find(x=>x.slug===slug);if(r)detail(r);else root.innerHTML='<p class="empty">'+t("notFound")+' · <a href="'+catUrl()+'">'+t("back")+'</a></p>'}else if(p.get("view")==="temperatures")temps();else catalog()}
for(const l of ["ru","en"])$("#"+l).addEventListener("click",()=>{lang=l;try{localStorage.setItem("infusion-lang",l)}catch{}let p=new URLSearchParams(location.search);p.set("lang",l);history.replaceState(null,"","?"+p);if(recipes.length)render()});
try{const [r,p]=await Promise.all([fetch("./recipes.json").then(r=>{if(!r.ok)throw Error("recipes");return r.json()}),fetch("./photos.json").then(r=>r.ok?r.json():{}).catch(()=>({}))]);recipes=r;photos=p;render()}catch(e){root.textContent=t("failed");console.error(e)}
