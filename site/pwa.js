// The Pages build versions this script and generates the corresponding worker.
if ("serviceWorker" in navigator && new URL(document.currentScript.src).searchParams.has("v")) {
  const sw = navigator.serviceWorker;
  const words = {
    ru: {text: "Доступна новая версия", reload: "Обновить", close: "Закрыть"},
    en: {text: "A new version is available", reload: "Reload", close: "Dismiss"},
  };
  let banner, waiting, reloading = false;
  // A reload happens only in the tab where the reader asked for it, so nothing
  // half-typed is lost elsewhere. Other tabs keep their banner until reloaded.
  sw.addEventListener("controllerchange", () => {
    if (reloading) location.reload();
    else if (banner) banner.hidden = false;
  });
  const label = () => {
    const w = words[document.documentElement.lang] || words.en;
    banner.querySelector("span").textContent = w.text;
    banner.querySelector(".update-reload").textContent = w.reload;
    banner.querySelector(".update-close").setAttribute("aria-label", w.close);
  };
  const offer = worker => {
    waiting = worker;
    if (!banner) {
      banner = document.createElement("div");
      banner.className = "update-banner";
      banner.setAttribute("role", "status");
      banner.innerHTML = '<span></span><button type="button" class="update-reload"></button>'
        + '<button type="button" class="update-close">×</button>';
      banner.querySelector(".update-reload").addEventListener("click", () => {
        reloading = true;
        // Another tab may already have activated the new worker.
        if (waiting && waiting.state === "installed") waiting.postMessage({type: "SKIP_WAITING"});
        else location.reload();
      });
      banner.querySelector(".update-close").addEventListener("click", () => { banner.hidden = true; });
      new MutationObserver(label).observe(document.documentElement, {attributeFilter: ["lang"]});
      document.body.append(banner);
    }
    label();
    banner.hidden = false;
  };
  // A shared link can name a recipe that this cached release does not have yet.
  // The app then asks for the newest release at once: there is nothing on that
  // page to lose, so the tab reloads without waiting for the banner. Resolves
  // false when there is no newer release or it does not install.
  window.infusionUpdateNow = async () => {
    const registration = await sw.getRegistration();
    if (!registration || !sw.controller) return false;
    await registration.update().catch(() => {});
    const worker = registration.waiting || registration.installing;
    if (!worker) return false;
    if (worker.state !== "installed") {
      await new Promise(resolve => {
        const done = () => { if (worker.state !== "installing") resolve(); };
        worker.addEventListener("statechange", done);
        setTimeout(resolve, 20000);
        done();
      });
    }
    if (worker.state !== "installed") return false;
    reloading = true;
    worker.postMessage({type: "SKIP_WAITING"});
    return true;
  };
  sw.register("./sw.js", {updateViaCache: "none"}).then(registration => {
    // Without a controller this is the first install, which needs no reload.
    const watch = worker => worker.addEventListener("statechange", () => {
      if (worker.state === "installed" && sw.controller) offer(worker);
    });
    if (registration.waiting && sw.controller) offer(registration.waiting);
    if (registration.installing) watch(registration.installing);
    registration.addEventListener("updatefound", () => watch(registration.installing));
    const check = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        registration.update().catch(() => {}); // Retry on the next check.
      }
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("pageshow", check);
    window.setInterval(check, 15 * 60 * 1000);
  }).catch(error => console.warn("Offline recipes unavailable", error));
}
