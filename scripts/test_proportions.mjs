import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {normalizeVolume,scaleIngredient} from "../site/proportions.mjs";
const recipes=JSON.parse(readFileSync(new URL("../site/recipes.json",import.meta.url),"utf8"));
test("valid range, step, defaults",()=>{
  for(const v of [null,undefined,"","invalid",Infinity])assert.equal(normalizeVolume(v),500);
  assert.equal(normalizeVolume(0),100);
  assert.equal(normalizeVolume(99999),2000);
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
  assert.equal(scaleIngredient("pinch of salt",2000),"pinch of salt");
  assert.equal(scaleIngredient("zest of 1 lemon",1000),"zest of 2 lemon");
});
test("all 30 recipes scale in both languages at min, presets and max",()=>{
  assert.equal(recipes.length,30);
  for(const r of recipes)for(const l of ["ru","en"])for(const ml of [100,250,750,1000,2000]){
    const values=r.ingredients[l].map(s=>scaleIngredient(s,ml,l));
    assert.ok(values[0].startsWith(String(ml)+" "));
    assert.ok(values[0].includes("40%"));
    assert.ok(values.every(s=>s&&!/NaN|Infinity/.test(s)));
  }
});
