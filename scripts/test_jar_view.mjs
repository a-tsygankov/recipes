import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jarSvg } from "../site/jar-view.mjs";
import { customJar } from "../site/jar.mjs";

const jars = JSON.parse(readFileSync(new URL("../site/jars.json", import.meta.url), "utf8"));
const wm64 = jars.find(j => j.id === "ball-wm-64");

test("mini svg is inline markup with a viewBox and the line's depth and volume", () => {
  const s = jarSvg(wm64, 0.05, { lang: "ru", size: "mini" });
  assert.ok(s.startsWith("<svg"));
  assert.match(s, /viewBox="/);
  assert.match(s, /2,[12] см/);
  assert.ok(s.includes("1858 мл"));
  assert.match(s, /role="img"/);
  assert.match(s, /aria-label="[^"]*5 %/);
  assert.doesNotMatch(s, /<\?xml/);
  assert.doesNotMatch(s.slice(0, s.indexOf(">")), /\s(width|height)=/);
});

test("english labels use cm and ml with a decimal point", () => {
  const s = jarSvg(wm64, 0.05, { lang: "en", size: "mini" });
  assert.match(s, /2\.[12] cm/);
  assert.ok(s.includes("1858 ml"));
  assert.doesNotMatch(s, /см|мл/);
});

test("us units add inches and fluid ounces", () => {
  const s = jarSvg(wm64, 0.05, { lang: "en", size: "mini", units: "us" });
  assert.match(s, /0\.8\d″/);
  assert.match(s, /fl oz/);
  const r = jarSvg(wm64, 0.05, { lang: "ru", size: "mini", units: "us" });
  assert.match(r, /0,8\d″/);
});

test("full svg carries the five reference labels", () => {
  const s = jarSvg(wm64, 0.07, { lang: "ru", size: "full" });
  for (const p of [1, 2, 5, 10, 25]) assert.ok(s.includes(`>${p} %<`), `label ${p} %`);
  assert.ok(s.includes(">7 %<"), "current line labelled");
});

test("custom jar shows percent and volume but no depth", () => {
  for (const size of ["mini", "full"]) {
    const s = jarSvg(customJar(1500), 0.05, { lang: "ru", size });
    assert.ok(!s.includes("см"), size);
    assert.ok(s.includes("1425 мл"), size);
    assert.ok(s.includes("5 %"), size);
  }
});

test("no scripts, links or event attributes", () => {
  for (const size of ["mini", "full"]) {
    const s = jarSvg(wm64, 0.05, { lang: "ru", size, units: "us" });
    assert.doesNotMatch(s, /<script|href|\son\w+=/i);
  }
});

test("every preset renders without NaN at 0, 5 and 30 %", () => {
  for (const j of jars) for (const h of [0, 0.05, 0.3]) for (const size of ["mini", "full"]) {
    const s = jarSvg(j, h, { lang: "en", size, units: "us" });
    assert.doesNotMatch(s, /NaN|undefined|Infinity/, `${j.id} ${h} ${size}`);
  }
});
