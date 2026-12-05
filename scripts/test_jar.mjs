import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { profileVolume, radiusAt, depthForHeadspace, customJar } from "../site/jar.mjs";

const jars = JSON.parse(readFileSync(new URL("../site/jars.json", import.meta.url), "utf8"));

test("ball 64 oz matches the calibrated model", () => {
  const j = jars.find(j => j.id === "ball-wm-64");
  assert.deepEqual(j.profile, { neckR: 3.8, neckH: 2.0, shoulderH: 3.0, bodyR: 5.5, depth: 22.3, corner: 0.9 });
  assert.ok(Math.abs(profileVolume(j.profile) - 1956) / 1956 < 0.01);
  const depths = [0.01, 0.02, 0.05, 0.10, 0.25].map(f => depthForHeadspace(j.profile, f));
  [0.43, 0.86, 2.15, 3.65, 6.80].forEach((d, i) => assert.ok(Math.abs(depths[i] - d) < 0.05, `${i}: ${depths[i]}`));
});

test("every preset is within 1 % of its brimful target and ids are unique", () => {
  assert.equal(jars.length, 11);
  assert.equal(new Set(jars.map(j => j.id)).size, jars.length);
  for (const j of jars) {
    assert.ok(j.name.ru && j.name.en, j.id);
    assert.ok(j.nominalMl > 0 && j.brimMl >= j.nominalMl, j.id);
    const v = profileVolume(j.profile);
    assert.ok(Math.abs(v - j.brimMl) / j.brimMl < 0.01, `${j.id}: ${v} vs ${j.brimMl}`);
  }
});

test("radiusAt follows the neck, shoulder, body and rounded bottom", () => {
  const p = jars.find(j => j.id === "ball-wm-64").profile;
  assert.equal(radiusAt(p, 1), p.neckR);
  assert.equal(radiusAt(p, 10), p.bodyR);
  assert.ok(radiusAt(p, 3.5) > p.neckR && radiusAt(p, 3.5) < p.bodyR);
  assert.ok(radiusAt(p, p.depth - 0.01) < p.bodyR - p.corner + 0.2);
});

test("depth grows monotonically with headspace and is 0 at 0 %", () => {
  const p = jars.find(j => j.id === "ball-wm-64").profile;
  assert.equal(depthForHeadspace(p, 0), 0);
  let prev = 0;
  for (let i = 1; i <= 30; i++) {
    const d = depthForHeadspace(p, i / 100);
    assert.ok(d > prev, `${i}%`);
    prev = d;
  }
});

test("custom jar reproduces the requested volume", () => {
  for (const ml of [100, 750, 2500, 10000]) {
    const j = customJar(ml);
    assert.equal(j.id, "custom");
    assert.equal(j.custom, true);
    assert.ok(Math.abs(profileVolume(j.profile) - ml) / ml < 0.01);
  }
});

test("every preset's brimMl is its rounded profile volume (panel, fill and drawing agree)", () => {
  for (const j of jars) assert.equal(j.brimMl, Math.round(profileVolume(j.profile)), j.id);
});
