// The owner's own photos and saved links on recipes, stored by the comments Worker.
// Anyone sees them; only admin mode (the owner's ADMIN_TOKEN, see comments.mjs) adds or deletes.
import {adminToken, setAdminToken, call, loadConfig, h, preparePhoto} from "./comments.mjs";

const MAX_THUMB = 262144;
const MAX_TITLE = 120;

async function apiBase(fetchImpl) {
  const config = await loadConfig(fetchImpl);
  return typeof config?.commentsApi === "string" ? config.commentsApi.trim().replace(/\/+$/, "") : "";
}

// Only https URLs survive: a stray value from the API never becomes a javascript: link or image.
export function httpsUrl(u) {
  try { const x = new URL(String(u)); return x.protocol === "https:" ? x.href : null; } catch { return null; }
}
const text = (s) => (typeof s === "string" ? s.slice(0, MAX_TITLE) : "");
const dim = (n) => (Number.isInteger(n) && n > 0 && n <= 4096 ? n : null);

// A photo must be one the API itself serves (base + /photos/...).
const apiPhoto = (u, base) => {
  try { const x = new URL(String(u)); return x.href.startsWith(base + "/photos/") && !x.search ? x.href : null; } catch { return null; }
};
// Tolerant of whatever the API sends: odd items are dropped, never break the page.
export function cleanMedia(body, base) {
  const list = (x) => (Array.isArray(x) ? x : []);
  const photos = list(body?.photos).map((p) => ({
    id: typeof p?.id === "string" ? p.id : "", file: apiPhoto(p?.url, base), thumb: apiPhoto(p?.thumb, base) || apiPhoto(p?.url, base),
    w: dim(p?.width), h: dim(p?.height), title: text(p?.title), kind: "own",
  })).filter((p) => p.id && p.file);
  const links = list(body?.links).map((l) => ({id: typeof l?.id === "string" ? l.id : "", url: httpsUrl(l?.url), title: text(l?.title), own: true}))
    .filter((l) => l.id && l.url);
  return {photos, links};
}

export async function loadOwnerMedia(slug, {fetchImpl = fetch} = {}) {
  const base = await apiBase(fetchImpl);
  if (!base) return null;
  try { return cleanMedia(await call(fetchImpl, `${base}/api/recipes/${encodeURIComponent(slug)}/media`), base); } catch { return null; }
}

// {slug: thumb URL} of each recipe's first own photo, for catalogue cards.
export async function loadCovers({fetchImpl = fetch} = {}) {
  const base = await apiBase(fetchImpl);
  if (!base) return {};
  try {
    const body = await call(fetchImpl, `${base}/api/media/covers`);
    const out = {};
    for (const [slug, u] of Object.entries(body && typeof body === "object" ? body : {})) {
      const url = typeof u === "string" && u.startsWith(base + "/photos/") ? u : null;
      if (url && /^[a-z0-9-]+$/.test(slug)) out[slug] = url;
    }
    return out;
  } catch { return {}; }
}

// Admin panel under the recipe: add photos (resized and EXIF-stripped here, as for comments),
// add a link, delete either. onChange(media) gets the fresh list after every change.
export async function mountOwnerAdmin(container, {slug, t, storage, media, fetchImpl = fetch, onChange = () => {}}) {
  const token = adminToken(storage);
  if (!token) return;
  const base = await apiBase(fetchImpl);
  if (!base || !container.isConnected) return;
  const auth = {Authorization: `Bearer ${token}`};
  const status = h("p", {class: "owner-status", role: "status"});
  const list = h("ul", {class: "owner-list"});
  const say = (k) => { status.textContent = k ? t(k) : ""; };
  const failed = (err, fallback) => {
    if (err?.status === 401) { setAdminToken(storage, null); say("errAdminToken"); section.remove(); return; }
    say(fallback);
  };

  async function reload() {
    const fresh = await loadOwnerMedia(slug, {fetchImpl});
    if (fresh) { media = fresh; onChange(fresh); }
    draw();
  }
  function draw() {
    const items = [...media.photos.map((p) => ({...p, label: t("ownPhoto") + (p.title ? ": " + p.title : "")})),
      ...media.links.map((l) => ({...l, label: l.title || new URL(l.url).hostname}))];
    list.replaceChildren(...items.map((it) => h("li", {class: "owner-item"},
      it.thumb ? h("img", {src: it.thumb, alt: "", width: 48, height: 48, loading: "lazy"}) : h("span", {class: "owner-link-mark", "aria-hidden": "true", text: "↗"}),
      h("span", {class: "owner-label", text: it.label}),
      h("button", {type: "button", class: "owner-delete", text: t("deleteComment"), "aria-label": t("deleteComment") + ": " + it.label,
        onclick: async (e) => {
          if (typeof confirm === "function" && !confirm(t("confirmDeleteMedia"))) return;
          e.currentTarget.disabled = true;
          try { await call(fetchImpl, `${base}/api/media/${encodeURIComponent(it.id)}`, {method: "DELETE", headers: auth}); say(""); await reload(); }
          catch (err) { failed(err, "errSend"); e.currentTarget.disabled = false; }
        }}))));
  }

  const fileInput = h("input", {type: "file", accept: "image/*", multiple: true, id: "owner-photo", class: "owner-file"});
  const caption = h("input", {type: "text", id: "owner-caption", maxlength: MAX_TITLE, autocomplete: "off"});
  fileInput.addEventListener("change", async () => {
    const files = [...fileInput.files];
    if (!files.length) return;
    fileInput.disabled = true;
    say("uploading");
    try {
      for (const file of files) {
        const big = await preparePhoto(file, 1600);
        const small = await preparePhoto(file, 480, MAX_THUMB);
        URL.revokeObjectURL(big.url); URL.revokeObjectURL(small.url);
        const fd = new FormData();
        fd.append("photo", big.blob, "photo");
        fd.append("thumb", small.blob, "thumb");
        fd.append("width", String(big.width));
        fd.append("height", String(big.height));
        fd.append("title", caption.value.trim());
        await call(fetchImpl, `${base}/api/recipes/${encodeURIComponent(slug)}/media`, {method: "POST", headers: auth, body: fd});
      }
      caption.value = "";
      say("");
      await reload();
    } catch (err) { failed(err, err?.status ? "errSend" : "errPhoto"); }
    finally { fileInput.disabled = false; fileInput.value = ""; }
  });

  const url = h("input", {type: "url", id: "owner-url", inputmode: "url", autocomplete: "off", placeholder: "https://", required: true});
  const title = h("input", {type: "text", id: "owner-title", maxlength: MAX_TITLE, autocomplete: "off"});
  const save = h("button", {type: "submit", id: "owner-save", text: t("addLink")});
  const form = h("form", {class: "owner-link-form"},
    h("label", {for: "owner-url", text: t("linkUrl")}), url,
    h("label", {for: "owner-title", text: t("linkTitle")}), title, save);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const link = httpsUrl(url.value.trim());
    if (!link) { say("errLink"); url.focus(); return; }
    save.disabled = true;
    try {
      const fd = new FormData();
      fd.append("url", link);
      fd.append("title", title.value.trim());
      await call(fetchImpl, `${base}/api/recipes/${encodeURIComponent(slug)}/media`, {method: "POST", headers: auth, body: fd});
      url.value = ""; title.value = ""; say("");
      await reload();
    } catch (err) { failed(err, err?.status === 400 ? "errLink" : "errSend"); }
    finally { save.disabled = false; }
  });

  const section = h("section", {class: "panel owner-media", id: "owner-media", "aria-labelledby": "owner-media-title"},
    h("h2", {id: "owner-media-title", text: t("ownerMedia")}),
    h("div", {class: "owner-photo-row"},
      h("label", {for: "owner-caption", text: t("photoCaption")}), caption,
      h("label", {class: "owner-file-button", for: "owner-photo", text: t("addPhoto")}), fileInput),
    form, status, list);
  container.append(section);
  draw();
}
