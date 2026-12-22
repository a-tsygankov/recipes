import {SYSTEMS,formatAmount,formatBottles,formatNumber} from "./units.mjs";
import {resolveRow,rowAlternatives,veganStatus} from "./subs.mjs";
import {rowLabel,prepText} from "./text.mjs";
import {bitterHint} from "./bitter.mjs";
import {computeBatch,bottleSplit} from "./fill.mjs";
import {loadPrefs,savePrefs,prefsToSearch} from "./prefs.mjs";
import {customJar,depthForHeadspace} from "./jar.mjs";
import {jarSvg} from "./jar-view.mjs";
import {mountComments,mountAdmin} from "./comments.mjs";
import {loadOwnerMedia,loadCovers,mountOwnerAdmin} from "./owner-media.mjs";
const strings={
ru:{catalog:"Рецепты",temps:"Температуры",eyebrow:"ДОМАШНИЕ НАПИТКИ",title:"Лаборатория настоек",intro:"Фрукты, ягоды, специи и травы. Выберите рецепт, сравните температуры sous vide и готовьте несколько настоек одновременно.",search:"Поиск по названию или ингредиентам…",all:"Все напитки",found:"Найдено",empty:"Ничего не найдено. Измените поиск или температуру.",back:"← Все рецепты",ingredients:"Ингредиенты",instructions:"Приготовление",traditional:"Обычное настаивание",sv:"Sous vide",duration:"Время",temperature:"Температура",recipe:"Рецепт",hours:"ч",compatible:"Настойки при той же температуре",noMatches:"Других рецептов при этой температуре нет.",tableTitle:"Температуры и время",tableIntro:"Выберите группу, чтобы приготовить несколько настоек в одной водяной бане. Время индивидуально для каждого рецепта.",safetyTitle:"Важно: экспериментальные режимы",safety:"Время и температура — ориентиры экстракции из нашей подборки, а не проверенные режимы безопасности или пастеризации. Нагревайте алкоголь только при допустимости по инструкции оборудования и ёмкости, без герметичной укупорки, при вентиляции, вдали от пламени, искр и источников воспламенения. При отсутствии подтверждения используйте холодное настаивание. Не открывайте горячие ёмкости. Храните фруктовые настойки в холодильнике.",coldStep:"Для обычного способа: выдержите подготовленную смесь в закрытой чистой банке в прохладном тёмном месте (свежие фрукты и травы — в холодильнике) указанное время.",warmStep:"Для sous vide: только при безопасной совместимости оборудования и ёмкости выдержите смесь при указанной температуре. Отсчёт после прогрева содержимого; не затягивайте крышку герметично. Оцените вкус после охлаждения; не открывайте горячую банку.",finish:"Процедите, при необходимости добавьте охлаждённый сахарный сироп по рецепту. Перелейте в чистую бутылку и дайте постоять 24–48 часов в холодильнике.",illustration:"Авторская иллюстрация (не фотография)",imageCredit:"Источник изображения",notFound:"Рецепт не найден",failed:"Не удалось загрузить рецепты. Обновите страницу.",count:{one:"рецепт",few:"рецепта",many:"рецептов",other:"рецепта"},recipeNo:"РЕЦЕПТ",cardNo:"№",build:"сборка",awake:"Не гасить экран",awakeOff:"Экран снова может гаснуть"},
en:{catalog:"Recipes",temps:"Temperatures",eyebrow:"HOMEMADE DRINKS",title:"The infusion lab",intro:"Fruit, berries, herbs and spices. Discover recipes, compare sous vide temperatures, and prepare multiple infusions in one bath.",search:"Search recipes or ingredients…",all:"All drinks",found:"Found",empty:"No matches. Try another search or temperature.",back:"← All recipes",ingredients:"Ingredients",instructions:"Instructions",traditional:"Traditional infusion",sv:"Sous vide",duration:"Time",temperature:"Temperature",recipe:"Recipe",hours:"h",compatible:"Infusions at the same temperature",noMatches:"No other recipes at this temperature.",tableTitle:"Temperatures & timing",tableIntro:"Choose a group to prepare multiple infusions in one bath. Each recipe has its own duration.",safetyTitle:"Important: experimental timings",safety:"Temperatures and times are extraction estimates from our recipe collection, not validated safety or pasteurization schedules. Heat alcohol only if permitted by the equipment and container instructions, never tightly sealed, with ventilation and away from flames, sparks and ignition sources. If compatibility is uncertain, use cold infusion instead. Do not open hot containers. Refrigerate fruit infusions.",coldStep:"Traditional method: steep the prepared mixture in a clean closed jar in a cool dark place (refrigerate fresh fruit and herb infusions) for the indicated time.",warmStep:"Sous vide method: only with safely compatible equipment and containers, steep at the listed temperature. Start timing once the contents reach temperature; never tighten the lid to an airtight seal. Evaluate flavor after cooling; do not open a hot jar.",finish:"Strain, add cooled sugar syrup if specified, bottle in a clean container and rest in the refrigerator for 24–48 hours.",illustration:"Original illustration (not a photograph)",imageCredit:"Image source",notFound:"Recipe not found",failed:"Unable to load recipes. Refresh this page.",count:{one:"recipe",other:"recipes"},recipeNo:"RECIPE",cardNo:"NO.",build:"build",awake:"Keep screen on",awakeOff:"Screen can sleep again"}};
const $=s=>document.querySelector(s), root=$("#app"), params=new URLSearchParams(location.search);
let lang=params.get("lang");
if(!["ru","en"].includes(lang)){try{lang=localStorage.getItem("infusion-lang")}catch{}}
if(!["ru","en"].includes(lang))lang=navigator.language.startsWith("ru")?"ru":"en";
let recipes=[],photos={},query=params.get("q")||"",filter=params.get("temp")||"",section=["drinks","food"].includes(params.get("section"))?params.get("section"):"";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Counts come from the data, so adding a recipe needs no copy edits. Russian has three noun forms.
const countText=n=>{const f=t("count");return n+" "+(f[new Intl.PluralRules(lang).select(n)]||f.other)};
// The Pages build stamps module URLs with ?v=<commit>; a local server has none.
const build=new URL(import.meta.url).searchParams.get("v");
Object.assign(strings.ru,{units:"Единицы измерения",unitsMetric:"г/мл",unitsUs:"US",unitsCups:"чашки",jarLabel:"Банка",asWritten:"Как в рецепте (500 мл {b})",customJar:"Своя банка…",estimate:" (объём примерный)",customMl:"Объём до края",ml:"мл",floz:"жидк. унц.",customHelp:"Налейте в банку воду до самого края и измерьте её или возьмите объём с этикетки и прибавьте 5–9 %.",headspace:"Свободно сверху",finished:"Готовый напиток",solidsNote:"Банку ограничивает объём фруктов — уложите плотнее, нарежьте мельче или возьмите банку больше",svHint:"Для sous vide оставьте не меньше 5 %: при нагреве жидкость расширяется примерно на 3 %",jarView:"Открыть схему банки",close:"Закрыть",jarHelp:"Линии показывают уровень жидкости при разном запасе сверху: глубину от края и объём под линией. Объём банки до края расчётный; чтобы знать его точно, налейте в банку воду до края и измерьте.",calcHelpTitle:"Как считаются количества",calcHelp:"Количества подобраны так, чтобы алкоголь, фрукты и сахар поместились в банку ниже линии, а фрукты оставались под жидкостью. Диапазоны считаются по верхней границе. Сироп, который добавляют после процеживания, тоже должен поместиться в банку. Добавки «по вкусу», температура и время не масштабируются."});
Object.assign(strings.en,{units:"Units",unitsMetric:"g/ml",unitsUs:"US",unitsCups:"cups",jarLabel:"Jar",asWritten:"As written (500 ml {b})",customJar:"Custom jar…",estimate:" (estimated volume)",customMl:"Brimful volume",ml:"ml",floz:"fl oz",customHelp:"Fill the jar with water to the very rim and measure it, or take the label volume and add 5–9 %.",headspace:"Headspace",finished:"Finished drink",solidsNote:"The fruit limits this jar — pack it tighter, cut smaller pieces or use a bigger jar",svHint:"For sous vide leave at least 5 %: the liquid expands by about 3 % when heated",jarView:"Open the jar diagram",close:"Close",jarHelp:"The lines show the liquid level for each headspace: the depth below the rim and the volume below the line. The brimful volume is calculated; to know it exactly, fill the jar with water to the rim and measure.",calcHelpTitle:"How amounts are calculated",calcHelp:"Amounts are sized so the spirit, fruit and sugar fit below the line and the fruit stays under the liquid. Ranges count at their upper end. Syrup added after straining must fit in the jar too. To-taste additions, temperature and time do not scale."});
Object.assign(strings.ru,{safetyShort:"Нагрев алкоголя: только подходящая ёмкость, без герметичной крышки и источников воспламенения.",methodChoice:"Выберите способ",prepLabel:"Подготовка",finishLabel:"Завершение",frozenLabel:"Замороженные ягоды",frozenStep:"Подойдут и замороженные. Взвешивайте их замороженными и не разминайте: лёд уже разорвал кожицу, поэтому цвет и аромат выходят быстрее. Для обычного способа засыпайте ягоды прямо из морозилки вместе с выделившимся соком и начинайте пробовать на несколько дней раньше. Для sous vide сначала разморозьте их в холодильнике (6–10 ч), чтобы ледяная банка не попала в горячую воду. Процеживайте не отжимая, тогда настойка будет прозрачнее."});
Object.assign(strings.en,{safetyShort:"Heating alcohol: use compatible equipment, never seal tightly, and keep away from ignition sources.",methodChoice:"Choose a method",prepLabel:"Preparation",finishLabel:"Finishing",frozenLabel:"Frozen berries",frozenStep:"Frozen berries work well. Weigh them frozen and skip crushing: ice has already split the skins, so color and flavor come out faster. For the traditional method add them straight from the freezer with any juice and start tasting a few days early. For sous vide thaw them in the refrigerator first (6–10 h) so an ice-cold jar never goes into hot water. Strain without pressing for a clearer infusion."});
Object.assign(strings.ru,{asIs:"как в рецепте",altFor:"Чем заменить: ",formFresh:"свежие",formFrozen:"замороженные",formFor:"Свежие или замороженные: ",vegan:"Веганский",canBeVegan:"Можно веганским",swap:"замените ",and:" и ",veganHelp:"Водку и сахар считаем веганскими; если вы избегаете сахара, очищенного костяным углём, выберите свекловичный."});
Object.assign(strings.en,{asIs:"as written",altFor:"Substitute for ",formFresh:"fresh",formFrozen:"frozen",formFor:"Fresh or frozen: ",vegan:"Vegan",canBeVegan:"Can be vegan",swap:"swap the ",and:" and the ",veganHelp:"Vodka and sugar count as vegan; if you avoid bone-char refined sugar, pick beet sugar."});
Object.assign(strings.ru,{comments:"Отзывы",commentsUnavailable:"Отзывы сейчас недоступны",yourName:"Имя",rating:"Оценка",starOf:"{n} из 5",commentPlaceholder:"Как получилось?",addPhoto:"Добавить фото",send:"Отправить",showMore:"Показать ещё",deleteComment:"Удалить",ratingCountOne:"{n} оценка",ratingCountFew:"{n} оценки",ratingCount:"{n} оценок",errName:"Введите имя, до 40 символов",errText:"Текст длиннее 2000 символов",errEmpty:"Поставьте оценку, напишите отзыв или добавьте фото",errPhotos:"Не больше 4 фото",errPhoto:"Не удалось обработать фото",errRate:"Слишком часто, попробуйте позже",errSend:"Не удалось отправить, попробуйте ещё раз",errDelete:"Не удалось удалить, попробуйте ещё раз",confirmDelete:"Удалить этот отзыв?",adminTitle:"Админ-режим",adminToken:"Админ-токен",adminEnter:"Войти",adminOn:"Админ-режим включён: можно удалять любые отзывы.",adminExit:"Выйти из админ-режима",cancel:"Отмена",errAdminToken:"Неверный админ-токен",errAdminCheck:"Не удалось проверить токен, попробуйте ещё раз"});
Object.assign(strings.en,{comments:"Comments",commentsUnavailable:"Comments are unavailable right now",yourName:"Name",rating:"Rating",starOf:"{n} of 5",commentPlaceholder:"How did it turn out?",addPhoto:"Add photo",send:"Send",showMore:"Show more",deleteComment:"Delete",ratingCountOne:"{n} rating",ratingCountFew:"{n} ratings",ratingCount:"{n} ratings",errName:"Enter a name, up to 40 characters",errText:"The text is longer than 2000 characters",errEmpty:"Add a rating, some text or a photo",errPhotos:"Up to 4 photos",errPhoto:"Could not process the photo",errRate:"Too many comments, try again later",errSend:"Could not send, please try again",errDelete:"Could not delete, please try again",confirmDelete:"Delete this comment?",adminTitle:"Admin mode",adminToken:"Admin token",adminEnter:"Sign in",adminOn:"Admin mode is on: any comment can be deleted.",adminExit:"Leave admin mode",cancel:"Cancel",errAdminToken:"Wrong admin token",errAdminCheck:"Could not check the token, please try again"});
const t=k=>strings[lang][k];
// Internal links carry the language only; jar, headspace and units come from storage.
const url=(recipe,view)=>{let p=new URLSearchParams({lang});if(recipe)p.set("recipe",recipe);if(view)p.set("view",view);return "?"+p};
const catUrl=()=>{let p=new URLSearchParams({lang});if(section)p.set("section",section);if(query)p.set("q",query);if(filter&&section!=="food")p.set("temp",filter);return "?"+p};
let cat={},jars=[],prefs=null,refresh=null;
const store=(()=>{try{const s=localStorage;s.getItem("infusion-prefs");return s}catch{return {getItem:()=>null,setItem(){}}}})();
const slugNow=()=>new URLSearchParams(location.search).get("recipe")||undefined;
const isCold=r=>r.type==='cold';
// Dishes: regular food recipes, scaled by servings like cold drinks (no jar, no temperature).
const isDish=r=>r.type==='dish';
const isInfusion=r=>!isCold(r)&&!isDish(r);
const infusions=()=>recipes.filter(isInfusion);
const hasDishes=()=>recipes.some(isDish);
const inSection=r=>!section||(section==="food")===isDish(r);
Object.assign(strings.ru,{sectionAll:"Всё",sectionDrinks:"Напитки",sectionFood:"Еда",sectionLabel:"Раздел",food:"Еда",servings:"Порции",tips:"Советы",prepTime:"Подготовка",cookTime:"Готовка",totalTime:"Время",min:"мин",linksTitle:"Видео и ссылки",sourceLabel:"Источник",watchOn:"Смотреть в {k}",openLink:"Открыть ссылку"});
Object.assign(strings.en,{sectionAll:"All",sectionDrinks:"Drinks",sectionFood:"Food",sectionLabel:"Section",food:"Food",servings:"Servings",tips:"Tips",prepTime:"Prep",cookTime:"Cook",totalTime:"Time",min:"min",linksTitle:"Videos & links",sourceLabel:"Source",watchOn:"Watch on {k}",openLink:"Open link"});
// "1 h 30 min" / "1 ч 30 мин"; minutes under an hour stay minutes.
const minutesText=m=>{const h=Math.floor(m/60),r=m%60;return (h?h+" "+t("hours")+(r?" ":""):"")+(r||!h?r+" "+t("min"):"")};
const dishMinutes=r=>(r.prepMinutes||0)+(r.cookMinutes||0)||r.minutes||0;
const dishTag=r=>r.tags?.[0]?.[lang]||t("food");
// Saved links: Instagram, TikTok, YouTube or any web page. Only https links are shown.
const LINK_KINDS={instagram:"Instagram",youtube:"YouTube",tiktok:"TikTok"};
const safeUrl=u=>{try{const x=new URL(u);return x.protocol==="https:"?x.href:null}catch{return null}};
const linkKind=l=>{if(LINK_KINDS[l.kind])return l.kind;const h=(()=>{try{return new URL(l.url).hostname}catch{return ""}})();return /(^|\.)instagram\.com$/.test(h)?"instagram":/(^|\.)(youtube\.com|youtu\.be)$/.test(h)?"youtube":/(^|\.)tiktok\.com$/.test(h)?"tiktok":"web"};
function linksHtml(r){
  const links=[...(r.links||[]),...(ownMedia.get(r.slug)?.links||[])].map(l=>({...l,href:safeUrl(l.url)})).filter(l=>l.href),src=r.source,srcHref=src?.url?safeUrl(src.url):null;
  if(!links.length&&!src)return "";
  const card=l=>{const k=linkKind(l),host=new URL(l.href).hostname.replace(/^www\./,"");return '<li><a class="link-card" data-kind="'+k+'" href="'+esc(l.href)+'" target="_blank" rel="noopener noreferrer"><span class="link-kind">'+esc(LINK_KINDS[k]?t("watchOn").replace("{k}",LINK_KINDS[k]):t("openLink"))+'</span><span class="link-title">'+esc((typeof l.title==="string"?l.title:l.title?.[lang]||l.title?.en||l.title?.ru)||host)+'</span></a></li>'};
  const srcName=src?esc(src.name?.[lang]||src.name?.en||src.name?.ru||(srcHref?new URL(srcHref).hostname.replace(/^www\./,""):"")):"";
  return '<section class="panel links-panel"><h2>'+t("linksTitle")+'</h2>'+(links.length?'<ul class="link-list">'+links.map(card).join("")+'</ul>':'')+(src&&srcName?'<p class="small recipe-source">'+t("sourceLabel")+': '+(srcHref?'<a href="'+esc(srcHref)+'" target="_blank" rel="noopener noreferrer">'+srcName+'</a>':srcName)+'</p>':'')+'</section>';
}
const coldTime=r=>r.minutes+' '+(lang==='ru'?'мин':'min');
const coldLabel=()=>lang==='ru'?'Без алкоголя':'Alcohol-free';
const temp=r=>Math.round(r.temp*9/5+32)+"°F / "+r.temp+"°C";
const hours=r=>r.hours[0]===r.hours[1]?r.hours[0]+" "+t("hours"):r.hours.join("–")+" "+t("hours");
const note=()=>'<aside class="note"><strong>'+t("safetyTitle")+'</strong><p>'+t("safety")+'</p></aside>';
function artwork(r){if(isDish(r)){const c=/^#[0-9a-f]{6}$/i.test(r.color||"")?r.color:"#c9a57a";const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480"><rect width="640" height="480" fill="#f3e6d1"/><circle cx="320" cy="240" r="200" fill="'+c+'" opacity=".35"/><ellipse cx="320" cy="250" rx="170" ry="150" fill="#fffcf7" stroke="#ded7cb" stroke-width="6"/><ellipse cx="320" cy="250" rx="118" ry="102" fill="none" stroke="#ded7cb" stroke-width="3"/><text x="320" y="290" font-size="120" text-anchor="middle">'+r.icon+'</text></svg>';return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}if(isCold(r)){const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480"><rect width="640" height="480" fill="#f8e6e5"/><circle cx="320" cy="230" r="190" fill="#f2c5cb"/><ellipse cx="320" cy="423" rx="140" ry="18" fill="#9a535d" opacity=".2"/><path d="M375 160l48-112" stroke="#48836a" stroke-width="14" stroke-linecap="round"/><path d="M220 173h200l-36 224q-64 30-128 0z" fill="#df7995" stroke="#fff" stroke-width="8"/><ellipse cx="320" cy="174" rx="100" ry="24" fill="#f6b7c7" stroke="#fff" stroke-width="5"/><path d="M253 202l28 174" stroke="#fff" opacity=".5" stroke-width="9" stroke-linecap="round"/><text x="145" y="389" font-size="75">🍓</text><text x="430" y="395" font-size="58">🍓</text></svg>';return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><defs><linearGradient id="b" x2="1" y2="1"><stop stop-color="#f3e6d1"/><stop offset="1" stop-color="'+r.color+'"/></linearGradient><linearGradient id="g"><stop stop-color="#fff" stop-opacity=".8"/><stop offset=".4" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient></defs><rect width="640" height="480" fill="url(#b)"/><circle cx="320" cy="220" r="186" fill="#fff" opacity=".14"/><ellipse cx="320" cy="414" rx="158" ry="19" fill="#30291c" opacity=".18"/><rect x="210" y="105" width="220" height="300" rx="46" fill="#fff" fill-opacity=".23" stroke="#fff" stroke-opacity=".75" stroke-width="4"/><path d="M214 206 Q320 187 426 206 V357 Q426 401 382 401 H258 Q214 401 214 357Z" fill="'+r.color+'" opacity=".85"/><rect x="210" y="105" width="220" height="300" rx="46" fill="url(#g)" opacity=".55"/><rect x="215" y="87" width="210" height="42" rx="8" fill="#57534a"/><path d="M224 103h192M224 114h192" stroke="#d6cbbb" opacity=".6" stroke-width="2"/><rect x="239" y="228" width="162" height="116" rx="5" fill="#faf4e7"/><text x="320" y="260" text-anchor="middle" font-size="12" letter-spacing="3" font-family="sans-serif" fill="#4d4b3b">INFUSION LAB</text><text x="320" y="315" font-size="44" text-anchor="middle" font-family="Georgia,serif" fill="#3e5546">'+String(r.id).padStart(2,"0")+'</text><text x="140" y="391" font-size="91" text-anchor="middle">'+r.icon+'</text><text x="500" y="370" font-size="73" text-anchor="middle">'+r.icon+'</text></svg>';return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}
Object.assign(strings.ru,{ownPhoto:"Своё фото",ownerMedia:"Ваши фото и ссылки",photoCaption:"Подпись к фото (необязательно)",linkUrl:"Ссылка (https://…)",linkTitle:"Название (необязательно)",addLink:"Добавить ссылку",uploading:"Загружаем…",errLink:"Введите ссылку, начинающуюся с https://",confirmDeleteMedia:"Удалить?"});
Object.assign(strings.en,{ownPhoto:"Own photo",ownerMedia:"Your photos and links",photoCaption:"Photo caption (optional)",linkUrl:"Link (https://…)",linkTitle:"Title (optional)",addLink:"Add link",uploading:"Uploading…",errLink:"Enter a link that starts with https://",confirmDeleteMedia:"Delete this?"});
Object.assign(strings.ru,{photo:"Фото",gallery:"Фотографии",prevPhoto:"Предыдущее фото",nextPhoto:"Следующее фото",kindDrink:"Напиток",kindIngredient:"Ингредиенты",kindServing:"Подача"});
Object.assign(strings.en,{photo:"Photo",gallery:"Photos",prevPhoto:"Previous photo",nextPhoto:"Next photo",kindDrink:"Drink",kindIngredient:"Ingredients",kindServing:"Serving idea"});
// The owner's photos (added in admin mode, served by the Worker) come first; until a recipe's
// own list is loaded, a catalogue card may use its cover.
const ownMedia=new Map();let covers={};
const ownPics=r=>ownMedia.get(r.slug)?.photos??(covers[r.slug]?[{file:covers[r.slug],thumb:covers[r.slug],kind:"own"}]:[]);
const pics=r=>[...ownPics(r),...(Array.isArray(photos[r.slug])?photos[r.slug]:[])];
const kind=p=>t({drink:"kindDrink",ingredient:"kindIngredient",serving:"kindServing",own:"ownPhoto"}[p.kind]||"photo");
// While a photo loads, its slot shows a pale wash of the recipe's own colour instead of flat beige.
const tint=r=>/^#[0-9a-f]{6}$/i.test(r.color||"")?' style="background-color:color-mix(in srgb,'+r.color+' 28%,#efe8dc)"':"";
function image(r){const p=pics(r)[0];return '<img class="photo"'+tint(r)+' loading="lazy" decoding="async" data-slug="'+r.slug+'" src="'+esc(p?p.thumb:artwork(r))+'"'+(p?' srcset="'+esc(p.thumb)+' 480w, '+esc(p.file)+' 1200w" sizes="(max-width:700px) 50vw, 300px"':'')+' alt="'+esc(r.name[lang]+" — "+(p?kind(p):t("illustration")))+'">'}
function credit(r,i){const list=pics(r),p=list[i];if(p?.kind==="own")return (list.length>1?(i+1)+' / '+list.length+' · ':'')+esc(kind(p))+(p.title?' · '+esc(p.title):'');return p?(list.length>1?(i+1)+' / '+list.length+' · ':'')+esc(kind(p))+' · <a href="'+esc(p.source)+'" target="_blank" rel="noopener">'+esc(p.artist||t("imageCredit"))+'</a> · <a href="'+esc(p.licenseUrl)+'" target="_blank" rel="noopener">'+esc(p.license)+'</a>':esc(t("illustration"))}
function gallery(r){const list=pics(r);if(!list.length)return '<figure>'+image(r)+'<figcaption class="credit" id="credit">'+credit(r,0)+'</figcaption></figure>';
const many=list.length>1;return '<figure class="gallery" id="gallery" aria-label="'+esc(t("gallery"))+'"><div class="stage"><img class="photo" id="gallery-main" decoding="async" src="'+esc(list[0].file)+'" alt="">'+(many?'<button type="button" class="nav-btn prev" data-step="-1" aria-label="'+esc(t("prevPhoto"))+'">‹</button><button type="button" class="nav-btn next" data-step="1" aria-label="'+esc(t("nextPhoto"))+'">›</button>':'')+'</div><figcaption class="credit" id="credit" aria-live="polite"></figcaption>'+(many?'<div class="thumbs">'+list.map((p,i)=>'<button type="button" class="thumb" data-index="'+i+'" aria-label="'+esc(t("photo")+" "+(i+1)+": "+kind(p))+'"><img src="'+esc(p.thumb)+'" alt="" loading="lazy" decoding="async"></button>').join("")+'</div>':'')+'</figure>'}
function wireGallery(r){const g=$("#gallery");if(!g)return;const list=pics(r),main=$("#gallery-main");let at=0,x0=null;
const show=i=>{at=(i+list.length)%list.length;const p=list[at];main.src=p.file;main.alt=r.name[lang]+" — "+kind(p);$("#credit").innerHTML=credit(r,at);g.querySelectorAll(".thumb").forEach((b,j)=>b.setAttribute("aria-current",String(j===at)))};
main.addEventListener("error",()=>{if(!main.src.startsWith("data:")){main.src=artwork(r);$("#credit").textContent=t("illustration")}});
g.addEventListener("click",e=>{const b=e.target.closest("button");if(b?.dataset.step)show(at+Number(b.dataset.step));else if(b?.dataset.index)show(Number(b.dataset.index))});
g.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();show(at+(e.key==="ArrowRight"?1:-1))}});
if(list.length>1){main.addEventListener("touchstart",e=>{x0=e.touches[0].clientX},{passive:true});main.addEventListener("touchend",e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>40)show(at+(dx<0?1:-1))})}
show(0)}
function wireImages(){root.querySelectorAll("img[data-slug]").forEach(img=>img.addEventListener("error",()=>{let r=recipes.find(x=>x.slug===img.dataset.slug);if(r){img.src=artwork(r);img.alt=r.name[lang]+" — "+t("illustration");let c=$("#credit");if(c)c.textContent=t("illustration")}}, {once:true}))}
function table(list){return '<div class="table-wrap"><table><thead><tr>'+["recipe","duration","traditional"].map(k=>'<th scope="col">'+t(k)+'</th>').join("")+'</tr></thead><tbody>'+list.map(r=>'<tr><td><a class="table-recipe" href="'+url(r.slug)+'"><img class="table-thumb"'+tint(r)+' src="'+esc(pics(r)[0]?.thumb||artwork(r))+'" alt="" width="40" height="40" loading="lazy" decoding="async">'+esc(r.name[lang])+'</a></td><td>'+hours(r)+'</td><td>'+esc(r.regular[lang])+'</td></tr>').join("")+'</tbody></table></div>'}
const favoritesKey="infusion-favorites-v1";
function favoriteSet(){try{const a=JSON.parse(localStorage.getItem(favoritesKey)||"[]");return new Set(Array.isArray(a)?a.filter(x=>typeof x==="string"):[])}catch{return new Set()}}
let favoriteOnly=false;
function cards(){let terms=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);const favorites=favoriteSet();const pool=recipes.filter(inSection),tempFilter=section==="food"?"":filter;let list=pool.filter(r=>(!favoriteOnly||favorites.has(r.slug))&&(!tempFilter||(tempFilter==='cold'?isCold(r):isInfusion(r)&&String(r.temp)===tempFilter))&&terms.every(s=>haystack(r).includes(s)));$("#count").textContent=t("found")+": "+list.length+" / "+pool.length;$("#grid").innerHTML=list.length?list.map(r=>'<div class="recipe-card-wrap"><a class="recipe-card" href="'+url(r.slug)+'">'+image(r)+'<div class="card-body"><span class="number">'+t("cardNo")+' '+String(r.id).padStart(2,"0")+'</span><h3>'+esc(r.name[lang])+'</h3><div class="meta"><span class="chip">'+(isDish(r)?esc(dishTag(r)):isCold(r)?coldLabel():temp(r))+'</span><span class="chip reg">'+(isDish(r)?minutesText(dishMinutes(r)):isCold(r)?coldTime(r):hours(r))+'</span></div></div></a><button type="button" class="recipe-favorite" data-favorite="'+esc(r.slug)+'" aria-pressed="'+favorites.has(r.slug)+'" aria-label="'+esc((lang==="ru"?"Избранное: ":"Favorite: ")+r.name[lang])+'">'+(favorites.has(r.slug)?'♥':'♡')+'</button></div>').join(""):'<p class="empty">'+t("empty")+'</p>';wireImages();$("#grid").querySelectorAll("[data-favorite]").forEach(b=>b.addEventListener("click",()=>{const set=favoriteSet(),id=b.dataset.favorite;if(set.has(id))set.delete(id);else set.add(id);try{localStorage.setItem(favoritesKey,JSON.stringify([...set]))}catch{return}if(favoriteOnly&&!set.has(id)){cards();$("#favorites-filter")?.focus()}else{b.setAttribute("aria-pressed",String(set.has(id)));b.textContent=set.has(id)?"♥":"♡"}}))}
let coversAsked=false;
function catalog(){root.innerHTML='<section class="hero"><p class="eyebrow">'+t("eyebrow")+' / '+countText(recipes.length)+'</p><h1>'+t("title")+'</h1><p class="lede">'+t("intro")+'</p></section><div class="controls"><label class="search"><span aria-hidden="true">⌕</span><input id="search" type="search" aria-label="'+t("search")+'" placeholder="'+t("search")+'" value="'+esc(query)+'"></label>'+(hasDishes()?'<div class="section-switch" role="group" aria-label="'+esc(t("sectionLabel"))+'">'+[["","sectionAll"],["drinks","sectionDrinks"],["food","sectionFood"]].map(([v,k])=>'<button type="button" data-section="'+v+'" aria-pressed="'+(section===v)+'">'+t(k)+'</button>').join("")+'</div>':'')+'<select id="filter" aria-label="'+t("temperature")+'"'+(section==="food"?' hidden':'')+'><option value="">'+t("all")+'</option>'+[...new Set(infusions().map(r=>r.temp))].sort((a,b)=>a-b).map(n=>'<option value="'+n+'" '+(String(n)===filter?'selected':'')+'>'+temp({temp:n})+'</option>').join("")+'<option value="cold" '+(filter==="cold"?"selected":"")+'>'+coldLabel()+'</option></select><button type="button" id="favorites-filter" aria-pressed="'+favoriteOnly+'">'+(lang==="ru"?"Избранное":"Favorites")+'</button></div><p id="count" class="count" aria-live="polite"></p><section class="grid" id="grid"></section>'+note().replace('<aside class="note"','<aside class="note" id="catalog-note"'+(section==="food"?' hidden':''));$("#favorites-filter").addEventListener("click",e=>{favoriteOnly=!favoriteOnly;e.currentTarget.setAttribute("aria-pressed",String(favoriteOnly));cards()});$("#search").addEventListener("input",e=>{query=e.target.value;cards();replaceUrl(catUrl())});$("#filter").addEventListener("change",e=>{filter=e.target.value;cards();replaceUrl(catUrl())});root.querySelectorAll("[data-section]").forEach(b=>b.addEventListener("click",()=>{section=b.dataset.section;root.querySelectorAll("[data-section]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));$("#filter").hidden=section==="food";$("#catalog-note").hidden=section==="food";cards();replaceUrl(catUrl())}));cards();if(!coversAsked){coversAsked=true;loadCovers().then(c=>{covers=c;if(Object.keys(c).length&&$("#grid"))cards()}).catch(console.error)}}
function recipeSafety(){
  return '<details class="recipe-safety"><summary>'+t("safetyShort")+'</summary><p><strong>'+t("safetyTitle")+'</strong></p><p>'+t("safety")+'</p></details>';
}

Object.assign(strings.ru,{bitter:"Может горчить",bitterLegend:"может дать горечь. Нажмите на значок, чтобы узнать, когда.",bitterHeat:"При sous vide горечь появляется быстрее, не превышайте время из рецепта: {h}."});
Object.assign(strings.en,{bitter:"Can turn bitter",bitterLegend:"can turn bitter. Tap the mark to see when.",bitterHeat:"Sous vide brings bitterness out faster, so stay within the recipe time: {h}."});
// Bitterness marker: a button after the row's text that opens a small hint (hover, tap or keyboard).
const bitterIcon='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c4 4.6 6.5 8 6.5 11.7a6.5 6.5 0 0 1-13 0C5.5 10.5 8 7.1 12 2.5z"/><path d="M12 9.5v4.5M12 17.2v.1"/></svg>';
const bitterHtml=i=>'<button type="button" class="bitter-mark" aria-expanded="false" aria-controls="bitter-'+i+'" hidden>'+bitterIcon+'</button><div class="bitter-hint" id="bitter-'+i+'" hidden><strong></strong><p></p><p></p><p></p></div>';
const bitterLegend=()=>'<p class="bitter-legend" id="bitter-legend" hidden>'+bitterIcon+'<span>'+t("bitterLegend")+'</span></p>';
function closeBitter(except){root.querySelectorAll('.bitter-mark[aria-expanded="true"]').forEach(b=>{if(b!==except)showBitter(b,false)})}
function showBitter(b,on){b.setAttribute("aria-expanded",String(on));if(!on)delete b.dataset.pinned;document.getElementById(b.getAttribute("aria-controls")).hidden=!on}
function refreshBitter(r,li,row,x){
  const b=li.querySelector(".bitter-mark"),h=isInfusion(r)?bitterHint(row,x,cat):null;
  b.hidden=!h;if(!h){showBitter(b,false);return false}
  b.setAttribute("aria-label",t("bitter")+": "+ingName(x.id,"nom"));
  const box=li.querySelector(".bitter-hint"),[when,why,heat]=box.querySelectorAll("p");
  box.querySelector("strong").textContent=t("bitter");when.textContent=h.when[lang];why.textContent=h.why[lang];
  heat.hidden=h.cause!=="time"||h.ownTiming;heat.textContent=heat.hidden?"":t("bitterHeat").replace("{h}",hours(r));
  return true;
}
function wireBitter(list){
  // Hover opens the hint for a mouse; a click or tap pins it until the next one, Esc or a click elsewhere.
  list.querySelectorAll(".bitter-mark").forEach(b=>{
    const main=b.parentElement;
    b.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"&&b.getAttribute("aria-expanded")!=="true"){closeBitter(b);showBitter(b,true)}});
    main.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse"&&!b.dataset.pinned)showBitter(b,false)});
    b.addEventListener("click",()=>{const on=!b.dataset.pinned;closeBitter(b);showBitter(b,on);if(on)b.dataset.pinned="1"});
  });
}
document.addEventListener("click",e=>{if(!e.target.closest?.(".bitter-mark,.bitter-hint"))closeBitter()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeBitter()});

// Ingredient rows: icon of the resolved ingredient (SVG, emoji as fallback) and the rendered amount.
const emojiIcon=id=>'<span class="ingredient-icon" aria-hidden="true">'+esc(cat[id]?.emoji||"•")+'</span>';
const iconHtml=id=>cat[id]?.svg?'<img class="ingredient-icon" src="./icons/ingredients/'+esc(id)+'.svg" alt="" width="20" height="20">':emojiIcon(id);
function wireIcons(scope=root){scope.querySelectorAll("img.ingredient-icon").forEach(img=>img.addEventListener("error",()=>{const id=(img.getAttribute("src").match(/([a-z0-9-]+)\.svg$/)||[])[1];if(img.isConnected)img.outerHTML=emojiIcon(id)},{once:true}))}
const rowText=(rows,r,i)=>rowLabel(rows[i],r.ingredients[i],cat,{lang,system:prefs.units});
// Names for controls: ru nominative (accusative after a verb), en singular.
const ingName=(id,kase)=>{const n=cat[id]?.name?.[lang]||{};return lang==="ru"?n[kase]??n.nom??n.one??n.gen??id:n.one??n.other??id};
const defaultFormOf=id=>{const f=cat[id]?.forms||{};return Object.keys(f).find(k=>f[k].default)??Object.keys(f)[0]};
// Substitute select and fresh/frozen control. A row's own `form` pins it: no control.
const altsOf=row=>row.role==="base"?[]:rowAlternatives(row,cat);
const formable=(row,id)=>!row.form&&!!cat[id]?.forms?.frozen;
function rowControls(row,i){
  const alts=altsOf(row),forms=!row.form&&[row.id,...alts.map(a=>a.to)].some(id=>cat[id]?.forms?.frozen);
  if(!alts.length&&!forms)return "";
  return '<div class="row-controls">'
  +(alts.length?'<select class="alt-select" data-alt="'+esc(row.id)+'" aria-label="'+esc(t("altFor")+ingName(row.id,"nom"))+'"><option value="">'+t("asIs")+'</option>'+alts.map(a=>'<option value="'+esc(a.to)+'">'+esc(ingName(a.to,"nom"))+'</option>').join("")+'</select>':'')
  +(forms?'<div class="segmented" role="radiogroup" data-form="'+esc(row.id)+'" data-index="'+i+'" aria-label="'+esc(t("formFor")+ingName(row.id,"nom"))+'">'+["fresh","frozen"].map(f=>'<button type="button" role="radio" data-value="'+f+'">'+t(f==="fresh"?"formFresh":"formFrozen")+'</button>').join("")+'</div>':'')
  +'</div>';
}
function rowsHtml(r,rows){return r.ingredients.map((row,i)=>'<li class="ingredient-row" data-row="'+esc(row.id)+'" data-index="'+i+'"><div class="ingredient-main"><label class="ingredient-check"><input type="checkbox"> '+iconHtml(rows[i].id)+'<span class="ingredient-text" data-ingredient-index="'+i+'">'+esc(rowText(rows,r,i))+'</span></label>'+bitterHtml(i)+'</div>'+rowControls(row,i)+'<p class="alt-note" hidden></p></li>').join("")}
// Updates rows in place (text, icon, controls, note) so focus and ticked boxes survive.
function refreshRows(r,rows){let bitter=false;root.querySelectorAll("li.ingredient-row[data-index]").forEach(li=>{
  const i=Number(li.dataset.index),x=rows[i],row=r.ingredients[i];
  li.querySelector("[data-ingredient-index]").textContent=rowText(rows,r,i);
  const icon=li.querySelector(".ingredient-icon");
  if(icon&&li.dataset.icon!==undefined&&li.dataset.icon!==x.id){icon.outerHTML=iconHtml(x.id);wireIcons(li.querySelector(".ingredient-check"))}
  li.dataset.icon=x.id;
  const sel=li.querySelector("select[data-alt]");if(sel)sel.value=x.alt??"";
  const seg=li.querySelector(".segmented");
  if(seg){seg.hidden=!formable(row,x.id);seg.querySelectorAll("button").forEach(b=>{const on=b.dataset.value===x.form;b.setAttribute("aria-checked",String(on));b.tabIndex=on?0:-1})}
  const note=li.querySelector(".alt-note"),txt=x.note?.[lang]||"";note.textContent=txt;note.hidden=!txt;
  if(refreshBitter(r,li,row,x))bitter=true;
});const legend=$("#bitter-legend");if(legend)legend.hidden=!bitter}
function wireRows(r){
  const list=root.querySelector(".ingredients-panel ul");
  wireBitter(list);
  const progress=document.createElement("div");
  progress.className="ingredient-progress";
  progress.hidden=!experimentalMotion();
  progress.innerHTML='<span role="status"></span><progress max="1" value="0"></progress>';
  list.before(progress);
  const updateProgress=()=>{
    const checks=[...list.querySelectorAll('input[type="checkbox"]')], ready=checks.filter(c=>c.checked).length;
    progress.querySelector("span").textContent=lang==="ru"?ready+" из "+checks.length+" готово":ready+" of "+checks.length+" ready";
    progress.querySelector("progress").max=Math.max(1,checks.length);
    progress.querySelector("progress").value=ready;
  };
  updateProgress();
  list.addEventListener("change",e=>{if(e.target.matches('input[type="checkbox"]'))updateProgress()});
  const choose=(kind,src,value,def)=>{const m=prefs.choices[kind];if(!value||value===def)delete m[src];else m[src]=value;if(refresh)refresh()};
  list.addEventListener("change",e=>{const sel=e.target.closest("select[data-alt]");if(sel)choose("alts",sel.dataset.alt,sel.value,"")});
  const pick=b=>{const seg=b.closest(".segmented"),row=r.ingredients[Number(seg.dataset.index)],id=resolveRow(row,cat,prefs.choices).id;choose("forms",seg.dataset.form,b.dataset.value,defaultFormOf(id))};
  list.addEventListener("click",e=>{const b=e.target.closest(".segmented button");if(b)pick(b)});
  list.addEventListener("keydown",e=>{
    const b=e.target.closest(".segmented button");if(!b||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();const all=[...b.parentElement.querySelectorAll("button")],next=all[(all.indexOf(b)+(e.key==="ArrowLeft"||e.key==="ArrowUp"?all.length-1:1))%all.length];
    pick(next);next.focus();
  });
}
// Vegan badge: as written, or "can be vegan" naming the rows still to swap with the current choices.
function updateVegan(r,rows){
  const status=veganStatus(r,cat),badge=$("#vegan-badge"),hint=$("#vegan-hint");
  const left=[...new Set(rows.filter(x=>!cat[x.id]?.vegan).map(x=>x.id))];
  badge.hidden=status==="no";hint.hidden=status!=="can-be-vegan"||!left.length;
  badge.textContent=status==="vegan"||!left.length?t("vegan"):t("canBeVegan");
  const names=left.map(id=>ingName(id,"acc"));
  hint.textContent=left.length?t("swap")+(names.length>1?names.slice(0,-1).join(", ")+t("and")+names.at(-1):names[0]):"";
}
// A dish lists its method as numbered steps; each takes the same {id:case} parts as prep text.
const stepText=(r,i)=>prepText({...r,prep:{[lang]:r.steps[lang][i]}},cat,prefs.choices,lang);
function updateRecipe(r,rows){refreshRows(r,rows);const p=$("#recipe-prep");if(p)p.textContent=prepText(r,cat,prefs.choices,lang);root.querySelectorAll("[data-step-index]").forEach(li=>{li.textContent=stepText(r,Number(li.dataset.stepIndex))});updateVegan(r,rows)}
const veganHtml='<span class="vegan-status"><span class="chip vegan-badge" id="vegan-badge" hidden></span><span class="vegan-hint" id="vegan-hint" hidden></span></span>';
// Catalogue search: the as-written rows in metric units, in both languages.
const searchText=new Map();
function haystack(r){if(!searchText.has(r.slug))searchText.set(r.slug,[r.slug,r.name.ru,r.name.en,...(r.tags||[]).flatMap(x=>[x.ru,x.en]),...r.ingredients.flatMap(row=>["ru","en"].map(l=>rowLabel(resolveRow(row,cat,{}),row,cat,{lang:l,system:"metric"})))].join(" ").toLocaleLowerCase());return searchText.get(r.slug)}

// Units switch in the header.
function unitsButtons(){for(const u of SYSTEMS){const b=$("#units-"+u);b.textContent=t({metric:"unitsMetric",us:"unitsUs",cups:"unitsCups"}[u]);b.setAttribute("aria-pressed",String(prefs?.units===u))}$("#units").setAttribute("aria-label",t("units"))}
// WebKit throws SecurityError after 100 replaceState calls in a short window: a lost URL update must never stop the page.
const replaceUrl=u=>{try{history.replaceState(null,"",u)}catch{}};
const syncUrl=()=>replaceUrl(prefsToSearch(prefs,location.search)||location.pathname);
// Slider drags and keystrokes write the URL once they pause (trailing, 300 ms); other changes write it at once.
let urlTimer=0;
const syncUrlSoon=()=>{clearTimeout(urlTimer);urlTimer=setTimeout(()=>{urlTimer=0;syncUrl()},300)};
const syncUrlNow=()=>{clearTimeout(urlTimer);urlTimer=0;syncUrl()};
// A pending write goes out before anything reads the URL (language switch, reload): URL values win over storage.
const flushUrl=()=>{if(urlTimer)syncUrlNow()};
addEventListener("pagehide",flushUrl);

// Jar panel (infusions).
const FLOZ_ML=29.57, MARKS=[1,2,5,10,25];
const jarOf=()=>prefs.jar==="recipe"?null:prefs.jar==="custom"?customJar(prefs.customMl):jars.find(j=>j.id===prefs.jar);
const jarName=j=>j.custom?t("customJar").replace("…","")+", "+volumeText([j.brimMl,j.brimMl]):j.name[lang]+(j.estimate?t("estimate"):"");
// Keep numbers with their units on one line in the panel ("1858 мл", "1 л + 110 мл").
const nb=s=>s.replace(/(\d) (?=\S)/g,"$1\u00a0");
const liquid=(qty,system)=>formatAmount({qty,unit:"ml",ing:{kind:"liquid"},role:"base",system,lang});
// Litres from 1000 ml in metric ("1,76–1,96 л"); fl oz or cups otherwise.
function volumeText([lo,hi]){
  if(prefs.units!=="metric")return liquid([lo,hi],prefs.units);
  const l=lang==="ru"?"л":"L",one=v=>v>=1000?formatNumber(Math.round(v/10)/100,lang)+" "+l:formatNumber(Math.round(v/10)*10,lang)+" "+t("ml");
  const a=one(lo),b=one(hi);if(a===b)return b;
  return a.split(" ")[1]===b.split(" ")[1]?a.split(" ")[0]+"–"+b:a+" – "+b;
}
function headInfo(jar,head,usable){
  const vol=prefs.units==="metric"?formatNumber(Math.round(usable),lang)+" "+t("ml"):liquid(usable,prefs.units);
  if(jar.custom)return lang==="ru"?"Под линией "+vol:vol+" below the line";
  const d=depthForHeadspace(jar.profile,head/100);
  const depth=prefs.units==="us"?formatNumber(Math.round(d/2.54*100)/100,lang)+"″":formatNumber(Math.round(d*10)/10,lang)+(lang==="ru"?" см":" cm");
  return lang==="ru"?"≈ "+depth+" от края · под линией "+vol:"≈ "+depth+" below the rim · "+vol+" below the line";
}
function jarPanel(r){
  const base=r.ingredients.find(x=>x.role==="base");
  return '<div class="calculator" role="group" aria-label="'+t("jarLabel")+'">'
  +'<div class="jar-row"><label for="jar">'+t("jarLabel")+'</label><select id="jar"><option value="recipe">'+esc(t("asWritten").replace("{b}",ingName(base.id,"gen")))+'</option>'+jars.map(j=>'<option value="'+esc(j.id)+'">'+esc(jarName(j))+'</option>').join("")+'<option value="custom">'+t("customJar")+'</option></select></div>'
  +'<div class="custom-row" id="custom-row" hidden><label for="custom-ml" id="custom-label"></label><input id="custom-ml" type="number" inputmode="numeric" step="1"><p class="small">'+t("customHelp")+'</p></div>'
  +'<div class="headspace-row" id="headspace-row"><div class="headspace-control"><div class="headspace-heading"><label for="headspace">'+t("headspace")+'</label><output id="headspace-value" for="headspace"></output></div><input id="headspace" type="range" min="0" max="30" step="1"><div class="headspace-marks" aria-hidden="true">'+MARKS.map(n=>'<span class="m'+n+'" data-mark="'+n+'" style="left:'+(n/30*100).toFixed(2)+'%">'+n+'</span>').join("")+'</div></div><p class="headspace-info" id="headspace-info"></p><button type="button" class="jar-mini" id="jar-view"></button></div>'
  +'<div class="jar-lines"><p id="vodka-line" class="vodka-line"></p><p id="finished-line" hidden></p><p id="solids-note" class="jar-note" hidden>'+t("solidsNote")+'</p><p id="sous-vide-hint" class="jar-note" hidden>'+t("svHint")+'</p></div>'
  +'<details class="calculator-help"><summary>'+t("calcHelpTitle")+'</summary><p>'+t("calcHelp")+'</p><p>'+t("veganHelp")+'</p></details></div>';
}
const jarDialog=()=>'<dialog class="jar-dialog" id="jar-dialog" aria-labelledby="jar-dialog-title"><h2 id="jar-dialog-title"></h2><div class="jar-full" id="jar-full"></div><p class="small">'+t("jarHelp")+'</p><form method="dialog"><button type="submit">'+t("close")+'</button></form></dialog>';
function updateDialog(jar){if(!jar)return;$("#jar-dialog-title").textContent=jarName(jar);$("#jar-full").innerHTML=jarSvg(jar,prefs.headspace/100,{lang,size:"full",units:prefs.units})}
const jarMotion=new WeakMap();
function updatePanel(r){
  const jar=jarOf(),head=prefs.headspace,us=prefs.units==="us";
  const batch=computeBatch({recipe:r,cat,jar,headspace:head/100,choices:prefs.choices});
  $("#jar").value=prefs.jar;
  $("#custom-row").hidden=prefs.jar!=="custom";
  const input=$("#custom-ml");
  $("#custom-label").textContent=t("customMl")+", "+t(us?"floz":"ml");
  input.min=us?"4":"100";input.max=us?"338":"10000";
  if(document.activeElement!==input)input.value=String(us?Math.round(prefs.customMl/FLOZ_ML):prefs.customMl);
  $("#headspace-row").hidden=!jar;
  if(jar){
    const slider=$("#headspace");slider.value=String(head);slider.setAttribute("aria-valuetext",formatNumber(head,lang)+" %");
    $("#headspace-value").textContent=formatNumber(head,lang)+" %";
    root.querySelectorAll("[data-mark]").forEach(m=>m.classList.toggle("active",Number(m.dataset.mark)===head));
    $("#headspace-info").textContent=nb(headInfo(jar,head,batch.usableMl));
    const mini=$("#jar-view");
    const draw=h=>{mini.innerHTML=jarSvg(jar,h/100,{lang,size:"mini",units:prefs.units});mini.querySelector("svg").setAttribute("aria-hidden","true")};
    const prior=jarMotion.get(mini);
    if(prior)cancelAnimationFrame(prior.frame);
    draw(head);
    const next={head,shown:head,key:JSON.stringify(jar.profile),frame:0};
    jarMotion.set(mini,next);
    if(experimentalMotion()&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&prior&&prior.key===next.key&&prior.shown!==head){
      const start=performance.now(),from=prior.shown;
      const tick=now=>{
        if(!mini.isConnected)return;
        const t=Math.min(1,(now-start)/180);
        next.shown=from+(head-from)*(1-Math.pow(1-t,3));
        draw(next.shown);
        if(t<1)next.frame=requestAnimationFrame(tick);
      };
      next.frame=requestAnimationFrame(tick);
    }
    const svg=mini.querySelector("svg");mini.setAttribute("aria-label",t("jarView")+". "+svg.getAttribute("aria-label"));svg.setAttribute("aria-hidden","true");
    if($("#jar-dialog").open)updateDialog(jar);
  }
  const bi=r.ingredients.findIndex(x=>x.role==="base"),bottles=formatBottles(bottleSplit(Math.round(batch.liquorMl/10)*10),lang);
  $("#vodka-line").textContent=nb(bi<0?"":rowText(batch.rows,r,bi)+(bottles?" · "+bottles:""));
  const fin=$("#finished-line");fin.hidden=!batch.finishedMl;fin.textContent=batch.finishedMl?t("finished")+" "+nb(volumeText(batch.finishedMl)):"";
  $("#solids-note").hidden=batch.limit!=="solids";
  $("#sous-vide-hint").hidden=!(jar&&head<5);
  $("#frozen-step").hidden=!batch.rows.some(x=>x.form==="frozen");
  updateRecipe(r,batch.rows);
}
function wirePanel(r){
  // The panel updates first, so a failing storage or URL write cannot freeze the amounts.
  const changed=(soon=false)=>{updatePanel(r);savePrefs(store,prefs,r.slug);if(soon)syncUrlSoon();else syncUrlNow()};
  $("#jar").addEventListener("change",e=>{prefs.jar=e.target.value;changed()});
  const custom=final=>e=>{
    const v=Number(e.target.value),us=prefs.units==="us",ml=Math.round(us?v*FLOZ_ML:v);
    if(e.target.value!==""&&ml>=100&&ml<=10000){prefs.customMl=ml;changed(!final)}
    if(final){e.target.blur();updatePanel(r)}
  };
  $("#custom-ml").addEventListener("input",custom(false));
  $("#custom-ml").addEventListener("change",custom(true));
  // Keyboard steps fire both input and change in WebKit, so neither writes the URL at once.
  $("#headspace").addEventListener("input",e=>{prefs.headspace=Number(e.target.value);changed(true)});
  const dialog=$("#jar-dialog");
  $("#jar-view").addEventListener("click",()=>{updateDialog(jarOf());dialog.showModal();if(experimentalMotion()&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&dialog.animate)dialog.animate([{opacity:.6,transform:"scale(.94)"},{opacity:1,transform:"none"}],{duration:320,easing:"ease-out"})});
  // Close on a click on the backdrop only: the dialog's own padding is also e.target===dialog.
  dialog.addEventListener("click",e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()});
  refresh=()=>{updatePanel(r);savePrefs(store,prefs,r.slug);syncUrlNow()};
  updatePanel(r);syncUrlNow();
}

// Share: the system share sheet where there is one, otherwise copy the link.
// The link is the page URL, so it keeps the language, jar, units and substitutes.
Object.assign(strings.ru,{share:"Поделиться",shareRecipe:"Поделиться рецептом",linkCopied:"Ссылка скопирована",copyLink:"Скопируйте ссылку:"});
Object.assign(strings.en,{share:"Share",shareRecipe:"Share this recipe",linkCopied:"Link copied",copyLink:"Copy this link:"});
const shareIcon='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
// Keep the screen on while cooking. Only offered where the Wake Lock API exists; the browser
// drops the lock when the tab is hidden, so it is taken again when the reader comes back.
let awakeWanted=false,awakeLock=null;
const awakeHtml=()=>"wakeLock" in navigator?'<button type="button" class="share-btn awake-btn" id="awake" aria-label="'+esc(t("awake"))+'" title="'+esc(t("awake"))+'" aria-pressed="'+awakeWanted+'"><span aria-hidden="true">☀</span><span>'+t("awake")+'</span></button>':"";
async function setAwake(on){awakeWanted=on;const b=document.querySelector("#awake");if(b)b.setAttribute("aria-pressed",String(on));
  if(on&&!awakeLock&&document.visibilityState==="visible"){try{awakeLock=await navigator.wakeLock.request("screen");awakeLock.addEventListener("release",()=>{awakeLock=null})}catch{awakeWanted=false;if(b)b.setAttribute("aria-pressed","false")}}
  else if(!on&&awakeLock){const l=awakeLock;awakeLock=null;await l.release().catch(()=>{});const st=document.querySelector("#share-status");if(st){st.textContent=t("awakeOff");setTimeout(()=>{if(st.textContent===t("awakeOff"))st.textContent=""},2000)}}}
function wireAwake(){document.querySelector("#awake")?.addEventListener("click",()=>setAwake(!awakeWanted))}
document.addEventListener("visibilitychange",()=>{if(awakeWanted&&document.visibilityState==="visible")setAwake(true)});
const shareHtml=()=>'<span class="share"><button type="button" class="share-btn" id="share" aria-label="'+esc(t("shareRecipe"))+'">'+shareIcon+'<span>'+t("share")+'</span></button><span class="share-status" id="share-status" role="status"></span></span>';
function wireShare(r){
  const b=$("#share"),status=$("#share-status");if(!b)return;let timer=0;
  const say=(msg,link)=>{clearTimeout(timer);status.textContent="";if(link){const input=document.createElement("input");input.readOnly=true;input.value=link;input.className="share-link";input.setAttribute("aria-label",t("copyLink"));status.append(msg+" ",input);input.addEventListener("blur",()=>{status.textContent=""});input.focus();input.select()}else{status.textContent=msg;timer=setTimeout(()=>{status.textContent=""},2500)}};
  b.addEventListener("click",async()=>{
    syncUrlNow();const link=location.href,title=r.name[lang]+" · Infusion Lab";
    if(navigator.share){try{await navigator.share({title,text:r.name[lang],url:link});return}catch(e){if(e?.name==="AbortError")return}}
    try{await navigator.clipboard.writeText(link);say(t("linkCopied"))}catch{say(t("copyLink"),link)}
  });
}
// Comments load after the recipe and never block or break it (site/comments.mjs).
// Own photos and links load after the recipe; admin mode adds the panel to add or delete them.
function ownerMedia(r){
  const page=root.querySelector(".recipe-page");
  const apply=m=>{if(!page.isConnected)return;ownMedia.set(r.slug,m);
    const fig=page.querySelector(".detail figure");if(fig){fig.outerHTML=gallery(r);wireImages();wireGallery(r)}
    const slot=page.querySelector("#links-slot");if(slot)slot.innerHTML=linksHtml(r)};
  loadOwnerMedia(r.slug).then(m=>{if(!m)return;const had=ownMedia.get(r.slug);if(!had||JSON.stringify(had)!==JSON.stringify(m))apply(m);
    mountOwnerAdmin(page.querySelector("article")||page,{slug:r.slug,t,storage:store,media:m,onChange:apply})}).catch(console.error);
}
const comments=r=>mountComments(root.querySelector(".recipe-page"),{slug:r.slug,lang,t,storage:store}).catch(console.error);
function detail(r){
  if(isCold(r)||isDish(r))return coldDetail(r);
  const peers=recipes.filter(x=>x.temp===r.temp&&x.slug!==r.slug);
  const batch=computeBatch({recipe:r,cat,jar:jarOf(),headspace:prefs.headspace/100,choices:prefs.choices});
  root.innerHTML='<div class="recipe-page"><div class="breadcrumb"><a href="'+catUrl()+'">'+t("back")+'</a>'+awakeHtml()+shareHtml()+'</div><article><section class="detail"><header class="recipe-heading"><p class="eyebrow">'+t("recipeNo")+' / '+String(r.id).padStart(2,"0")+'</p><h1>'+esc(r.name[lang])+'</h1></header>'+gallery(r)+'<div class="stats"><div class="stat"><span>'+t("sv")+'</span><strong>'+temp(r)+'</strong></div><div class="stat"><span>'+t("duration")+'</span><strong>'+hours(r)+'</strong></div><div class="stat" style="grid-column:1/-1"><span>'+t("traditional")+'</span><strong>'+esc(r.regular[lang])+'</strong></div></div></section>'+recipeSafety()+'<div class="sections"><section class="panel ingredients-panel"><div class="ingredients-heading"><h2>'+t("ingredients")+'</h2>'+veganHtml+'</div>'+jarPanel(r)+'<ul>'+rowsHtml(r,batch.rows)+'</ul>'+bitterLegend()+'</section><section class="panel"><h2>'+t("instructions")+'</h2><div class="prep-flow"><div><strong>'+t("prepLabel")+'</strong><p class="prep-step" id="recipe-prep">'+esc(prepText(r,cat,prefs.choices,lang))+'</p></div><div id="frozen-step" hidden><strong>'+t("frozenLabel")+'</strong><p class="prep-step">'+t("frozenStep")+'</p></div><div><strong>'+t("methodChoice")+'</strong><div class="method-options"><div class="method-option"><h3>'+t("traditional")+'</h3><p>'+t("coldStep")+'</p><strong>'+esc(r.regular[lang])+'</strong></div><div class="method-option"><h3>'+t("sv")+'</h3><p>'+t("warmStep")+'</p><strong>'+temp(r)+' · '+hours(r)+'</strong></div></div></div><div><strong>'+t("finishLabel")+'</strong><p class="prep-step">'+t("finish")+'</p></div></div></section></div>'+'<div id="links-slot">'+linksHtml(r)+'</div>'+'<details class="compatible"><summary>'+t("compatible")+' · '+temp(r)+' ('+peers.length+')</summary>'+(peers.length?table(peers):'<p class="small">'+t("noMatches")+'</p>')+'</details></article>'+jarDialog()+'</div>';
  wireImages();wireGallery(r);wireIcons();wireRows(r);wireShare(r);wireAwake();wirePanel(r);document.title=r.name[lang]+" · Infusion Lab";comments(r);ownerMedia(r);
}
// Cold drinks and dishes: the same rows scaled by servings (k = servings / base servings), no jar.
// Rows without an amount ("salt to taste") and rows measured to taste do not scale.
const servingOptions=r=>[...new Set([1,2,3,4,6,8,10,12,r.servings])].filter(n=>n<=Math.max(4,r.servings*2)).sort((a,b)=>a-b);
function coldDetail(r){
  const dish=isDish(r);
  const label=t("servings"), tips=dish?t("tips"):(lang==="ru"?"Как сделать гуще":"How to make it thicker"), vegan=lang==="ru"?"Веганский":"Vegan";
  const options=servingOptions(r),initial=Number(new URLSearchParams(location.search).get("servings"));
  let servings=options.includes(initial)?initial:r.servings;
  const rows=()=>{const k=servings/r.servings;return r.ingredients.map(row=>{const x=resolveRow(row,cat,prefs.choices);return {...x,qty:x.qty==null||row.measure==="taste"?x.qty:Array.isArray(x.qty)?x.qty.map(v=>v*k):x.qty*k}})};
  const eyebrow=dish?dishTag(r):coldLabel()+" / "+vegan;
  const stats=dish?(r.prepMinutes&&r.cookMinutes?'<div class="stat"><span>'+t("prepTime")+'</span><strong>'+minutesText(r.prepMinutes)+'</strong></div><div class="stat"><span>'+t("cookTime")+'</span><strong>'+minutesText(r.cookMinutes)+'</strong></div>':'<div class="stat"><span>'+t("totalTime")+'</span><strong>'+minutesText(dishMinutes(r))+'</strong></div>'):'<div class="stat"><span>'+t("duration")+'</span><strong>'+coldTime(r)+'</strong></div>';
  const method=r.steps?.[lang]?.length?'<ol class="recipe-steps">'+r.steps[lang].map((_,i)=>'<li data-step-index="'+i+'">'+esc(stepText(r,i))+'</li>').join("")+'</ol>':'<p class="prep-step" id="recipe-prep">'+esc(prepText(r,cat,prefs.choices,lang))+'</p>';
  const tipList=r.tips?.[lang]?.length?'<h3>'+tips+'</h3><ul>'+r.tips[lang].map(s=>'<li>'+esc(s)+'</li>').join("")+'</ul>':'';
  root.innerHTML='<div class="recipe-page"><div class="breadcrumb"><a href="'+catUrl()+'">'+t("back")+'</a>'+awakeHtml()+shareHtml()+'</div><article><section class="detail"><header class="recipe-heading"><p class="eyebrow">'+esc(eyebrow)+'</p><h1>'+esc(r.name[lang])+'</h1></header>'+gallery(r)+'<div class="stats">'+stats+'<div class="stat"><span>'+label+'</span><strong id="serving-count">'+servings+'</strong></div></div></section><div class="sections"><section class="panel ingredients-panel"><div class="ingredients-heading"><h2>'+t("ingredients")+'</h2>'+veganHtml+'</div><div class="calculator"><label for="servings">'+label+'</label> <select id="servings">'+options.map(n=>'<option value="'+n+'" '+(n===servings?'selected':'')+'>'+n+'</option>').join("")+'</select></div><ul>'+rowsHtml(r,rows())+'</ul></section><section class="panel"><h2>'+t("instructions")+'</h2>'+method+tipList+'</section></div>'+'<div id="links-slot">'+linksHtml(r)+'</div>'+'</article></div>';
  $("#servings").addEventListener("change",e=>{
    servings=Number(e.target.value);$("#serving-count").textContent=servings;
    updateRecipe(r,rows());root.querySelectorAll(".ingredient-check input").forEach(c=>{c.checked=false});
    const q=new URLSearchParams(location.search);if(servings===r.servings)q.delete("servings");else q.set("servings",String(servings));replaceUrl("?"+q);syncUrlNow();
  });
  refresh=()=>{updateRecipe(r,rows());savePrefs(store,prefs,r.slug);syncUrlNow()};
  wireImages();wireGallery(r);wireIcons();wireRows(r);wireShare(r);wireAwake();updateRecipe(r,rows());document.title=r.name[lang]+" · Infusion Lab";comments(r);ownerMedia(r);
}
function temps(){let groups=[...new Set(infusions().map(r=>r.temp))].sort((a,b)=>a-b);root.innerHTML='<section class="hero"><p class="eyebrow">SOUS VIDE / '+infusions().length+'</p><h1>'+t("tableTitle")+'</h1><p class="lede">'+t("tableIntro")+'</p></section>'+note()+groups.map(n=>{let list=recipes.filter(r=>r.temp===n);return '<details class="table-group" open><summary>'+temp({temp:n})+' · '+countText(list.length)+'</summary>'+table(list)+'</details>'}).join("");document.title=t("tableTitle")+" · Infusion Lab"}
function footer(){const f=document.querySelector(".footer");if(!f||!recipes.length)return;f.querySelector("span").textContent="INFUSION LAB / "+countText(recipes.length);let b=f.querySelector(".build");if(!b&&build){b=document.createElement("a");b.className="build";b.href="https://github.com/a-tsygankov/recipes/commit/"+build;b.textContent=build.slice(0,7);f.querySelector("span").after(b)}if(b)b.setAttribute("aria-label",t("build")+" "+build.slice(0,7))}
// On phones the two-row header covers a sixth of the screen. It slides away while the reader
// scrolls down the page and comes back on any scroll up (CSS limits this to narrow screens).
{let lastY=scrollY;addEventListener("scroll",()=>{const y=scrollY,top=document.querySelector(".top");if(!top)return;if(y<80||y<lastY-4)top.classList.remove("top-away");else if(y>lastY+4)top.classList.add("top-away");if(Math.abs(y-lastY)>4)lastY=y},{passive:true})}
function experimentalMotion(){try{return localStorage.getItem("infusion-motion-style-v2")!=="classic"}catch{return true}}
function motionToggle(){
  let b=document.querySelector("#experimental-motion");
  if(!b){b=document.createElement("button");b.id="experimental-motion";b.type="button";b.className="motion-toggle";document.querySelector(".footer").append(b);
    b.addEventListener("click",()=>{const next=!experimentalMotion();try{localStorage.setItem("infusion-motion-style-v2",next?"modern":"classic")}catch{return}
      document.documentElement.classList.toggle("experimental-motion",next);
      document.querySelectorAll(".ingredient-progress").forEach(p=>p.hidden=!next);
      motionToggle();
    });
  }
  const active=experimentalMotion();b.setAttribute("aria-pressed",String(active));
  b.textContent=lang==="ru"?(active?"Анимации: вкл.":"Включить анимации"):(active?"Motion: on":"Enable motion");
  document.documentElement.classList.toggle("experimental-motion",active);
}
// A link to a recipe this release lacks usually means an older cached release:
// if the live catalogue has the recipe, switch to the newest release (once per slug).
Object.assign(strings.ru,{updating:"Загружаем новую версию сайта…"});
Object.assign(strings.en,{updating:"Loading the latest version of the site…"});
function missing(slug){
  const show=()=>{if(slugNow()===slug)root.innerHTML='<p class="empty">'+t("notFound")+' · <a href="'+catUrl()+'">'+t("back")+'</a></p>'};
  const key="infusion-update-for";let tried=true;try{tried=sessionStorage.getItem(key)===slug}catch{}
  if(tried||!navigator.onLine||!window.infusionUpdateNow)return show();
  root.innerHTML='<p class="empty" role="status">'+t("updating")+'</p>';
  // A plain URL (no ?v=), so the request goes past the offline cache to the network.
  fetch(new URL("recipes.json",location.href),{cache:"no-store"}).then(res=>res.ok?res.json():[])
    .then(list=>{if(!Array.isArray(list)||!list.some(x=>x.slug===slug))return false;sessionStorage.setItem(key,slug);return window.infusionUpdateNow()})
    .then(ok=>{if(!ok)show()},show);
}
function render(){document.documentElement.lang=lang;motionToggle();footer();document.title=t("title")+" · Infusion Lab";$("#ru").setAttribute("aria-pressed",String(lang==="ru"));$("#en").setAttribute("aria-pressed",String(lang==="en"));$("#catalog-nav").textContent=t("catalog");$("#temps-nav").textContent=t("temps");$("#catalog-nav").href=catUrl();$("#home").href=catUrl();$("#temps-nav").href=url(null,"temperatures");let p=new URLSearchParams(location.search),slug=p.get("recipe");refresh=null;prefs=loadPrefs(store,location.search,jars.map(j=>j.id),slug||undefined);unitsButtons();if(slug){let r=recipes.find(x=>x.slug===slug);if(r)detail(r);else missing(slug)}else if(p.get("view")==="temperatures")temps();else catalog()}
for(const l of ["ru","en"])$("#"+l).addEventListener("click",()=>{flushUrl();lang=l;try{localStorage.setItem("infusion-lang",l)}catch{}let p=new URLSearchParams(location.search);p.set("lang",l);replaceUrl("?"+p);if(recipes.length)render()});
for(const u of SYSTEMS)$("#units-"+u).addEventListener("click",()=>{if(!prefs)return;prefs.units=u;unitsButtons();if(refresh)refresh();else{savePrefs(store,prefs,slugNow());syncUrlNow()}});
mountAdmin($(".brandmark"),{storage:store,t,onChange:()=>{if(recipes.length)render()}});
const getJson=u=>fetch(u).then(r=>{if(!r.ok)throw Error(u);return r.json()});
let data=null;
try{data=await Promise.all([getJson("./recipes.json"),fetch("./photos.json").then(r=>r.ok?r.json():{}).catch(()=>({})),getJson("./ingredients.json"),getJson("./jars.json")])}catch(e){root.textContent=t("failed");console.error(e)}
// Rendering errors (e.g. missing catalogue data in computeBatch) are not caught: they belong in the console.
if(data){[recipes,photos,cat,jars]=data;render()}
