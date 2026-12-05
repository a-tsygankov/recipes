import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {alternatives,ingredientText,preparation,decodeChoices,encodeChoices} from "../site/vegan.mjs";
const recipes=JSON.parse(readFileSync(new URL("../site/recipes.json",import.meta.url),"utf8")).filter(r=>r.type!=="cold");
test("standard mode preserves the original ingredient quantities",()=>{
 for(const r of recipes)for(const l of ["ru","en"])for(const [i,s] of r.ingredients[l].entries())assert.equal(ingredientText(r,i,l,500,false),s);
});
test("all honey recipes have three plant-based options, no honey in active text",()=>{
 const affected=recipes.filter(r=>r.ingredients.en.some(s=>/\bhoney\b/i.test(s)));
 assert.deepEqual(affected.map(r=>r.slug),["horseradish","pepper","ginger-lemon","raspberry"]);
 for(const r of affected)for(const l of ["ru","en"]){
   const i=r.ingredients.en.findIndex(s=>/\bhoney\b/i.test(s));
   const opts=alternatives(r,i,l);assert.equal(opts.length,3);
   for(const o of opts)assert.doesNotMatch(ingredientText(r,i,l,750,true,{[i]:o.id}),/honey|мёд|мёда|меда/i);
   assert.doesNotMatch(preparation(r,l,true),/\bhoney\b|мёд|медом|мёдом/i);
 }
});
test("selectable options scale, sugar and liquor verification is explicit",()=>{
 const r=recipes.find(r=>r.slug==="horseradish");
 assert.equal(ingredientText(r,2,"en",750,true,{2:"maple"}),"22.5 g maple syrup (verified vegan)");
 assert.equal(ingredientText(r,2,"ru",1000,true,{2:"agave"}),"30 г сиропа агавы");
 assert.match(ingredientText(r,0,"en",750,true),/^750 ml vodka \(40% ABV\).*verified vegan/);
 const m=recipes.find(r=>r.slug==="mandarin");
 assert.match(ingredientText(m,2,"en",750,true,{2:"beet"}),/^60–105 g beet sugar/);
});
test("all 32 infusion recipes in both languages and all amounts remain valid",()=>{
 assert.equal(recipes.length,32);
 for(const r of recipes)for(const l of ["ru","en"])for(const [i,s] of r.ingredients[l].entries()){
  for(const ml of [250,500,750,1000,1250,1500,1750]){
   const result=ingredientText(r,i,l,ml,true);
   assert.ok(result&&!/NaN|undefined|Infinity/.test(result));
   if(/sugar|сахар/i.test(s))assert.ok(alternatives(r,i,l).length);
  }
 }
});
test("invalid saved choices fall back, valid choices roundtrip",()=>{
 assert.deepEqual(decodeChoices(encodeChoices({2:"maple",4:"beet"})),{2:"maple",4:"beet"});
 assert.deepEqual(decodeChoices("2:bad,3:agave,invalid:sugar"),{3:"agave"});
 const r=recipes.find(r=>r.slug==="horseradish");
 assert.equal(ingredientText(r,2,"en",500,true,{2:"bad"}),"15 g agave syrup");
});

test("Russian preparation preserves correct inflection",()=>{
 const r=recipes.find(r=>r.slug==="horseradish");
 assert.match(preparation(r,"ru",true),/с водкой, выбранным подсластителем и соком/);
});
