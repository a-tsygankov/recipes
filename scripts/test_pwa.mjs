// Exercise the exact Pages build at its project subpath across two deployments.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createServer} from "node:http";
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {extname, join} from "node:path";
import {chromium} from "playwright";

const temp = await mkdtemp(join(tmpdir(), "recipes-pwa-"));
let release = "aaaaaaaaaaaa";
let corrupt = false;
const types = {".js":"text/javascript", ".mjs":"text/javascript", ".html":"text/html",
  ".css":"text/css", ".webmanifest":"application/manifest+json", ".json":"application/json", ".png":"image/png", ".jpg":"image/jpeg", ".svg":"image/svg+xml"};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (!path.startsWith("/recipes/")) return res.writeHead(404).end();
  const name = path.slice(9) || "index.html";
  try {
    const body = await readFile(join(temp, release, "site", name));
    res.writeHead(200, {"Content-Type": types[extname(name)], "Cache-Control":"no-store"});
    res.end(corrupt && name === "recipes.json" ? "[]" : body);
  } catch { res.writeHead(404).end(); }
});
let browser;
try {
  for (const sha of [release, "bbbbbbbbbbbb", "cccccccccccc"]) {
    const root = join(temp, sha);
    await cp("site", join(root, "site"), {recursive:true});
    if (sha === "cccccccccccc") {
      // A later release adds a recipe that the cached releases do not have.
      const file = join(root, "site", "recipes.json"), list = JSON.parse(await readFile(file, "utf-8"));
      const copy = {...list.find(r => r.slug === "horseradish"), slug: "horseradish-new", id: 99};
      await writeFile(file, JSON.stringify([...list, copy]));
    }
    await mkdir(join(root, "scripts"));
    for (const file of ["version_assets.py","sw.template.js"]) {
      await cp(join("scripts", file), join(root, "scripts", file));
    }
    execFileSync(process.env.PYTHON || "python", [join(root, "scripts/version_assets.py")],
      {env:{...process.env, GITHUB_SHA:sha}});
  }
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/recipes/";
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const url = base + "?recipe=horseradish&lang=en";
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.locator("#jar").waitFor();
  const cdp = await context.newCDPSession(page);
  assert.deepEqual((await cdp.send("Page.getInstallabilityErrors")).installabilityErrors, []);
  await page.evaluate(() => caches.open("other-app"));
  await context.setOffline(true);
  await page.reload();
  await page.locator("#jar").selectOption("jar-1l");
  assert.equal(await page.locator("#jar").inputValue(), "jar-1l");
  // Ingredient icons are requested by plain path and must come from the precache offline.
  // A failed icon is swapped for an emoji span, so every row must still have its <img>, each loaded.
  await page.waitForFunction(() => [...document.querySelectorAll("img.ingredient-icon")]
    .every(img => img.complete));
  const icons = await page.evaluate(() => ({
    rows: document.querySelectorAll(".ingredient-row").length,
    imgs: [...document.querySelectorAll("img.ingredient-icon")].map(img => img.naturalWidth),
  }));
  assert.ok(icons.rows > 0);
  assert.equal(icons.imgs.length, icons.rows, JSON.stringify(icons));
  assert.ok(icons.imgs.every(w => w > 0), JSON.stringify(icons));
  await context.setOffline(false);
  release = "bbbbbbbbbbbb";
  corrupt = true;
  const update = () => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const result = new Promise(resolve => reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker.addEventListener("statechange", () => {
        if (["installed","redundant"].includes(worker.state)) resolve(worker.state);
      });
    }, {once:true}));
    await reg.update();
    return result;
  });
  const banner = p => p.locator(".update-banner");
  const appVersion = p => p.locator('script[src*="app.js"]').getAttribute("src");
  // A fresh install takes control without offering a reload.
  assert.equal(await banner(page).count(), 0);
  assert.equal(await update(), "redundant");
  assert.equal(await banner(page).count(), 0);
  corrupt = false;
  assert.equal(await update(), "installed");
  // The new release waits; the open tab offers a reload but keeps its state.
  await banner(page).waitFor();
  assert.equal(await banner(page).locator("span").textContent(), "A new version is available");
  assert.equal(await page.locator("#jar").inputValue(), "jar-1l");
  await page.evaluate(() => { window.untouched = true; });
  const other = await context.newPage();
  await other.goto(url);
  assert.match(await appVersion(other), /aaaaaaaaaaaa/);
  assert.ok(await other.evaluate(async () => (await navigator.serviceWorker.ready).waiting));
  await banner(other).waitFor();
  // Dismissing hides the banner; tapping reload activates the release in this tab only.
  await banner(other).locator(".update-close").click();
  assert.ok(await banner(other).isHidden());
  await banner(page).locator(".update-close").click();
  await Promise.all([other.waitForEvent("load"), (async () => {
    await other.evaluate(() => document.querySelector(".update-reload").click());
  })()]);
  await other.locator("#jar").waitFor();
  assert.match(await appVersion(other), /bbbbbbbbbbbb/);
  assert.equal(await banner(other).count(), 0);
  // The other tab was not reloaded; it shows the banner again so the reader can choose.
  await banner(page).waitFor();
  assert.ok(await page.evaluate(() => window.untouched));
  assert.equal(await page.locator("#jar").inputValue(), "jar-1l");
  assert.match(await appVersion(page), /aaaaaaaaaaaa/);
  await Promise.all([page.waitForEvent("load"), banner(page).locator(".update-reload").click()]);
  await page.locator("#jar").waitFor();
  assert.match(await appVersion(page), /bbbbbbbbbbbb/);
  await page.close();
  await other.close();
  // Observe activation through the origin's cache storage from outside worker scope.
  const probe = await context.newPage();
  await probe.goto(base + "../probe");
  await probe.waitForFunction(async () => !(await caches.keys()).some(k => k.endsWith(":aaaaaaaaaaaa")));
  assert.ok(await probe.evaluate(() => caches.has("other-app")));
  await context.setOffline(true);
  await probe.goto(url);
  await probe.locator("#jar").waitFor();
  assert.match(await appVersion(probe), /bbbbbbbbbbbb/);
  await context.setOffline(false);
  await probe.close();
  // A shared link to a recipe that only the newest release has switches to that release.
  const fresh = await context.newPage();
  await fresh.goto(base + "?lang=en");
  await fresh.waitForFunction(() => navigator.serviceWorker.controller);
  assert.match(await appVersion(fresh), /bbbbbbbbbbbb/);
  release = "cccccccccccc";
  await fresh.goto(base + "?recipe=horseradish-new&lang=en");
  await fresh.locator("#jar").waitFor({timeout: 20000});
  assert.match(await appVersion(fresh), /cccccccccccc/);
  // A recipe that no release has still says so, with no reload loop.
  await fresh.goto(base + "?recipe=no-such-recipe&lang=en");
  await fresh.getByText("Recipe not found").waitFor();
  await fresh.close();
  console.log("Installability, offline deep links, failed updates, the multi-tab reload banner and links to newer recipes passed.");
} finally {
  await browser?.close();
  server.close();
  await rm(temp, {recursive:true,force:true});
}
