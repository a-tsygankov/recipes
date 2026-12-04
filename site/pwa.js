// The Pages build versions this script and generates the corresponding worker.
if ("serviceWorker" in navigator && new URL(document.currentScript.src).searchParams.has("v")) {
  navigator.serviceWorker.register("./sw.js", {updateViaCache: "none"}).then(registration => {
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
