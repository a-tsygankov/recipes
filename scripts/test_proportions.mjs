import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {VOLUMES,normalizeVolume,volumeFromIndex,volumeIndex,volumeLabel,volumeMark,scaleIngredient} from "../site/proportions.mjs";
const recipes=JSON.parse(readFileSync(new URL("../site/recipes.json",import.meta.url),"utf8")).filter(r=>r.type!=="cold");
test("seven discrete volumes, snapping and defaults",()=>{
  for(const v of [null,undefined,"","invalid",Infinity])assert.equal(normalizeVolume(v),500);
  assert.equal(normalizeVolume(0),250);
  assert.equal(normalizeVolume(99999),1750);
  assert.equal(normalizeVolume(733),750);
});
test("500 ml preserves all original text",()=>{
  for(const r of recipes)for(const l of ["ru","en"])for(const s of r.ingredients[l])assert.equal(scaleIngredient(s,500,l),s);
});
test("scale ranges, fractions, alternatives and keep ABV",()=>{
  assert.equal(scaleIngredient("500 ml vodka (40% ABV)",750),"750 ml vodka (40% ABV)");
  assert.equal(scaleIngredient("500 мл водки (40%)",1000,"ru"),"1000 мл водки (40%)");
  assert.equal(scaleIngredient("40–70 g sugar",750),"60–105 g sugar");
  assert.equal(scaleIngredient("¼–½ small chili",1000),"0.5–1 small chili");
  assert.equal(scaleIngredient("½ стручка ванили",250,"ru"),"0,25 стручка ванили");
  assert.equal(scaleIngredient("300 g fresh apricots or 100 g dried apricots",250),"150 g fresh apricots or 50 g dried apricots");
  assert.equal(scaleIngredient("pinch of salt",1750),"pinch of salt");
  assert.equal(scaleIngredient("zest of 1 lemon",1000),"zest of 2 lemon");
});
test("all 32 infusion recipes scale in both languages at min, presets and max",()=>{
  assert.equal(recipes.length,32);
  for(const r of recipes)for(const l of ["ru","en"])for(const ml of VOLUMES){
    const values=r.ingredients[l].map(s=>scaleIngredient(s,ml,l));
    assert.ok(values[0].startsWith(String(ml)+" "));
    assert.ok(values[0].includes("40%"));
    assert.ok(values.every(s=>s&&!/NaN|Infinity/.test(s)));
  }
});

test("slider positions and localized labels",()=>{
 assert.deepEqual(VOLUMES,[250,500,750,1000,1250,1500,1750]);
 for(const [i,ml] of VOLUMES.entries()){assert.equal(volumeFromIndex(i),ml);assert.equal(volumeIndex(ml),i);assert.equal(normalizeVolume(ml),ml);}
 assert.equal(volumeLabel(250),"250 ml");assert.equal(volumeLabel(1000),"1 L");assert.equal(volumeLabel(1750),"1.75 L");assert.equal(volumeLabel(1750,"ru"),"1,75 л");assert.equal(volumeLabel(1250),"1.25 L");assert.deepEqual(VOLUMES.map((ml,i)=>volumeMark(ml,"ru",i===VOLUMES.length-1)),["0,25","0,5","0,75","1","1,25","1,5","1,75 л"]);assert.equal(volumeMark(1750,"en",true),"1.75 L");assert.equal(volumeMark(250,"en"),"0.25");assert.equal(volumeLabel(1500,"ru"),"1,5 л");
 assert.equal(volumeFromIndex(7),500);assert.equal(normalizeVolume(1300),1250);assert.equal(normalizeVolume(1400),1500);assert.equal(normalizeVolume(1600),1500);assert.equal(normalizeVolume(1700),1750);assert.equal(normalizeVolume(100),250);
 assert.equal(scaleIngredient("40–70 g sugar",1750),"140–245 g sugar");
 assert.equal(scaleIngredient("40–70 g sugar",1250),"100–175 g sugar");assert.equal(scaleIngredient("500 мл водки (40%)",1500,"ru"),"1500 мл водки (40%)");assert.equal(scaleIngredient("½ стручка ванили",1250,"ru"),"1,25 стручка ванили");
});

test("cold milkshake scales by servings without liquor",()=>{const r=JSON.parse(readFileSync(new URL("../site/recipes.json",import.meta.url),"utf8")).find(r=>r.type==="cold");assert.equal(scaleIngredient(r.ingredients.en[0],250),"125 g frozen strawberries");assert.equal(scaleIngredient(r.ingredients.en[0],1000),"500 g frozen strawberries");assert.equal(scaleIngredient(r.ingredients.ru[1],750,"ru"),"180 мл кокосовых сливок без сахара");});
