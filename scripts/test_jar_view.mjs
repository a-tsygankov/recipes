import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jarSvg } from "../site/jar-view.mjs";
import { customJar } from "../site/jar.mjs";

const jars = JSON.parse(readFileSync(new URL("../site/jars.json", import.meta.url), "utf8"));
const wm64 = jars.find(j => j.id === "ball-wm-64");

const label = s => s.match(/aria-label="([^"]*)"/)[1];

test("mini svg is inline markup with a viewBox; its aria-label states the line's depth and volume", () => {
  const s = jarSvg(wm64, 0.05, { lang: "ru", size: "mini" });
  assert.ok(s.startsWith("<svg"));
  assert.match(s, /viewBox="/);
  assert.match(label(s), /2,[12] см/);
  assert.ok(label(s).includes("1858 мл"));
  assert.match(s, /role="img"/);
  assert.match(label(s), /5 %/);
  assert.doesNotMatch(s, /<\?xml/);
  assert.doesNotMatch(s.slice(0, s.indexOf(">")), /\s(width|height)=/);
});

test("mini drawing has no text labels (the info line says it); the full one keeps them", () => {
  for (const jar of [wm64, customJar(1500)]) {
    assert.doesNotMatch(jarSvg(jar, 0.05, { lang: "ru", size: "mini", units: "us" }), /<text/, jar.id);
    assert.match(jarSvg(jar, 0.05, { lang: "ru", size: "full", units: "us" }), /<text/, jar.id);
  }
});

test("english labels use cm and ml with a decimal point", () => {
  const s = jarSvg(wm64, 0.05, { lang: "en", size: "full" });
  assert.match(s, />2\.[12] cm</);
  assert.ok(s.includes(">1858 ml<"));
  assert.doesNotMatch(s, /см|мл/);
  assert.match(label(jarSvg(wm64, 0.05, { lang: "en", size: "mini" })), /2\.[12] cm below the rim, 1858 ml below the line/);
});

test("us units add inches and fluid ounces", () => {
  const s = jarSvg(wm64, 0.05, { lang: "en", size: "full", units: "us" });
  assert.match(s, /0\.8\d″/);
  assert.match(s, /fl oz/);
  const r = jarSvg(wm64, 0.05, { lang: "ru", size: "full", units: "us" });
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

test("the drawing labels the computed profile volume, not a stored brimMl", () => {
  const jar = { ...wm64, brimMl: 1 };
  const s = jarSvg(jar, 0.05, { lang: "ru", size: "full" });
  assert.match(s, /aria-label="[^"]*под линией 1858 мл/);
});
