import {scaleIngredient} from "./proportions.mjs";

// All quantities refer to the original 500 ml recipe. Syrups are approximate
// starting amounts, not exact sweetness equivalents.
const honeyAmounts={horseradish:"15",pepper:"20–30","ginger-lemon":"20–30",raspberry:"60–100"};
const option=(id,text,note)=>({id,text,note});
export function alternatives(recipe,index,lang){
  const original=recipe.ingredients[lang][index], ru=lang==="ru";
  if(index===0)return [
    option("verified",original+(ru?" — подтверждённо веганская, без животных осветлителей":" — verified vegan, no animal-derived processing aids"),ru?"Проверьте производителя; для рома, бренди и коньяка действуют те же требования.":"Check the producer; the same applies to rum, brandy and cognac.")];
  if(/honey|мёд|мёда|мед[а]?/i.test(original)){
    const q=honeyAmounts[recipe.slug];
    if(!q)throw Error("Missing honey substitution for "+recipe.slug);
    const agave=option("agave",q+(ru?" г сиропа агавы":" g agave syrup"),ru?"Мягкий, нейтральный вкус; начните с нижней границы.":"Mild, neutral flavor; start at the lower end.");
    const maple=option("maple",q+(ru?" г кленового сиропа (подтверждённо веганского)":" g maple syrup (verified vegan)"),ru?"Карамельные и древесные ноты; хорошо с имбирём и пряностями.":"Caramel and woody notes; good with ginger and spices.");
    const sugar=option("sugar",q+(ru?" г сахара (подтверждённо веганского)":" g sugar (verified vegan)"),ru?"Чистый вкус, но без медового аромата; добавляйте постепенно.":"Clean taste without honey aroma; add gradually.");
    return recipe.slug==="raspberry"?[sugar,agave,maple]:[agave,maple,sugar];
  }
  if(/sugar|сахар/i.test(original)){
    const verified=option("verified",original+(ru?" (подтверждённо веганский)":" (verified vegan)"),ru?"Выбирайте сахар без обработки костяным углём; сохраните исходный тип сахара.":"Choose sugar processed without bone char; retain the original sugar type.");
    if(/brown|коричнев|caramelized|карамелизирован/i.test(original))return [verified];
    return [verified,option("beet",original.replace(ru?/тростникового сахара|сахара/gi:/cane sugar|sugar/gi,ru?"свекловичного сахара":"beet sugar")+(ru?" (подтверждённо веганский)":" (verified vegan)"),ru?"Нейтральная сладость; проверьте способ производства.":"Neutral sweetness; verify production method.")];
  }
  return [];
}
export function chosenAlternative(recipe,index,lang,choices={}){
  const opts=alternatives(recipe,index,lang);
  return opts.find(o=>o.id===choices[index])??opts[0];
}
export function ingredientText(recipe,index,lang,ml,enabled,choices={}){
  const text=enabled?chosenAlternative(recipe,index,lang,choices)?.text:undefined;
  return scaleIngredient(text??recipe.ingredients[lang][index],ml,lang);
}
export function preparation(recipe,lang,enabled){
  const original=recipe.prep[lang];
  if(!enabled)return original;
  return lang==="ru"?original.replace(/мёд|мед(?!ов)|мёдом|медом|мёда|меда/gi,word=>/ом$/i.test(word)?"выбранным подсластителем":"выбранный подсластитель"):original.replace(/\bhoney\b/gi,"your chosen plant-based sweetener");
}
export function decodeChoices(value){
  const out={};
  for(const entry of (value||"").split(",")){
    const [key,id]=entry.split(":");
    if(/^\d+$/.test(key||"")&&/^(verified|agave|maple|sugar|beet)$/.test(id||""))out[key]=id;
  }
  return out;
}
export function encodeChoices(choices){
  return Object.entries(choices).map(([key,id])=>key+":"+id).join(",");
}
