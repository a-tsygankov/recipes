// Recipe comments: rating, form, list. The pure helpers at the top are tested in
// scripts/test_comments.mjs; nothing here touches document or window at import time.
// Spec: docs/superpowers/specs/2026-12-09-recipe-comments-design.md ("Site UI", "Photos").
const KEY = "infusion-visitor";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VKEY = /^[A-Za-z0-9_-]{43}$/;
const MAX_NAME = 40, MAX_TEXT = 2000, MAX_PHOTOS = 4, MAX_PHOTO = 1572864;

// --- Visitor -----------------------------------------------------------------
// One visitor per page life: it survives storage that throws or forgets.
let memo = null;
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = random(16);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function store(storage, v) {
  try { storage.setItem(KEY, JSON.stringify(v)); } catch { /* in-memory only */ }
}

export function loadVisitor(storage) {
  let v = null;
  try { v = JSON.parse(storage.getItem(KEY)); } catch { v = null; }
  if (v && UUID.test(v.id) && VKEY.test(v.key)) {
    memo = {id: v.id, key: v.key, name: typeof v.name === "string" ? v.name : ""};
    return memo;
  }
  if (!memo) memo = {id: uuid(), key: b64url(random(32)), name: ""};
  store(storage, memo);
  return memo;
}

// The stored visitor, or null. Never creates one: identity starts with the first comment.
export function peekVisitor(storage) {
  try {
    const v = JSON.parse(storage.getItem(KEY));
    if (v && UUID.test(v.id) && VKEY.test(v.key)) return {id: v.id, key: v.key, name: typeof v.name === "string" ? v.name : ""};
  } catch { /* unreadable storage or malformed JSON */ }
  return null;
}

export function saveName(storage, visitor, name) {
  visitor.name = name;
  store(storage, visitor);
}

// --- Admin mode --------------------------------------------------------------
// The owner's ADMIN_TOKEN, kept on their device once the API has accepted it.
const ADMIN = "infusion-admin";
export function adminToken(storage) {
  try { const v = storage.getItem(ADMIN); return typeof v === "string" && v ? v : null; } catch { return null; }
}
export function setAdminToken(storage, token) {
  try { if (token) storage.setItem(ADMIN, token); else storage.removeItem(ADMIN); } catch { /* not kept */ }
  globalThis.document?.documentElement?.classList.toggle("admin-mode", !!token);
}

// n taps, each within `gap` ms of the last, call onBurst; a run that stops short calls onShort.
export function tapCounter({n = 3, gap = 450, onBurst, onShort, timers = globalThis}) {
  let count = 0, timer = null;
  return () => {
    timers.clearTimeout(timer);
    if (++count >= n) { count = 0; onBurst(); return; }
    timer = timers.setTimeout(() => { count = 0; onShort(); }, gap);
  };
}

// --- Form helpers ------------------------------------------------------------
export const toggleStar = (current, clicked) => (current === clicked ? null : clicked);

export function fitWithin(w, h, max = 1600) {
  const k = Math.min(1, max / Math.max(w, h));
  return {width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k))};
}

// encode(type, quality) → Promise<Blob|null> (canvas.toBlob). WebP first; a browser
// that cannot encode WebP returns PNG (or null), so JPEG takes over. The server takes
// only WebP and JPEG, so a browser that cannot encode either gets "encode".
// The same signatures the Worker accepts (comments-api/src/validate.js sniffImage).
export function sniffType(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const ascii = (from, to) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function encodeUnderLimit(encode, limit = MAX_PHOTO) {
  let type = "image/webp";
  for (let q = 8; q >= 4; q--) {
    let blob = await encode(type, q / 10);
    if (type === "image/webp" && blob?.type !== "image/webp") {
      type = "image/jpeg";
      blob = await encode(type, q / 10);
    }
    if (blob?.type !== type) throw new Error("encode");
    if (blob.size <= limit) return blob;
  }
  throw new Error("too-large");
}

// Same cleaning as comments-api/src/validate.js; lengths in code points.
// The same cleaning as the Worker (comments-api/src/validate.js cleanText, cleanName).
const INVISIBLE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁠⁦-⁩﻿]/g;
// Drops any ZWNJ, and a ZWJ that does not join two emoji. No regex lookbehind here:
// Safari before 16.4 cannot parse it, and this module is imported by app.js.
const PICT = /\p{Extended_Pictographic}/u;
const EMOJI_END = /[\p{Extended_Pictographic}\u{FE0F}\u{1F3FB}-\u{1F3FF}]/u;
export function dropStrayJoiners(s) {
  const cps = [...s];
  return cps.filter((c, i) => c !== "\u200C" &&
    (c !== "\u200D" || (EMOJI_END.test(cps[i - 1] ?? "") && PICT.test(cps[i + 1] ?? "")))).join("");
}
const clean = (s) => String(s ?? "").replace(/\r\n/g, "\n").replace(INVISIBLE, "").trim();
const cleanName = (s) => dropStrayJoiners(clean(s)).replace(/\n/g, " ").trim();
const len = (s) => [...s].length;

export function draftError({name, text, stars, photos}) {
  const n = cleanName(name);
  if (!n || len(n) > MAX_NAME) return "name";
  const body = clean(text);
  if (len(body) > MAX_TEXT) return "text";
  const count = Array.isArray(photos) ? photos.length : Number(photos) || 0;
  if (count > MAX_PHOTOS) return "photos";
  if (!stars && !body && count < 1) return "empty";
  return null;
}

export function ruPlural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

export function ratingCountText(n, lang, t) {
  const form = lang === "ru"
    ? ruPlural(n, t("ratingCountOne"), t("ratingCountFew"), t("ratingCount"))
    : n === 1 ? t("ratingCountOne") : t("ratingCount");
  return form.replace("{n}", String(n));
}

const FIELD_ERRORS = {name: "errName", text: "errText", empty: "errEmpty", photos: "errPhotos"};
export function errorKey(status, code) {
  if (status === 429) return "errRate";
  if (status === 413 || status === 415) return "errPhoto";
  if (status === 400 && FIELD_ERRORS[code]) return FIELD_ERRORS[code];
  return "errSend";
}

export function formatDate(iso, lang, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const opts = {day: "numeric", month: "short"};
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return new Intl.DateTimeFormat(lang, opts).format(d);
}

// --- Network -----------------------------------------------------------------
class ApiError extends Error {
  constructor(status, code) { super(code || String(status)); this.status = status; this.code = code; }
}
export async function call(fetchImpl, url, opts) {
  let res;
  // A hanging API must end in the quiet line, not a blank section (a post carries photos: more time).
  const signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(opts?.method === "POST" ? 30000 : 8000) : undefined;
  try { res = await fetchImpl(url, signal ? {...opts, signal} : opts); } catch { throw new ApiError(0, "network"); }
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok) throw new ApiError(res.status, body?.error);
  return body;
}
export async function loadConfig(fetchImpl) {
  try {
    const res = await fetchImpl("./config.json");
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

let turnstileScript = null;
function loadTurnstile() {
  turnstileScript ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve(window.turnstile);
    s.onerror = () => { turnstileScript = null; reject(new Error("turnstile")); };
    document.head.append(s);
  });
  return turnstileScript;
}

// --- Photos ------------------------------------------------------------------
// createImageBitmap applies EXIF rotation; the canvas re-encode drops EXIF (and GPS).
// Browsers without the options fall back to <img>, which also honours EXIF rotation.
async function decode(file) {
  try {
    return await createImageBitmap(file, {imageOrientation: "from-image"});
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(url); }
  }
}
export async function preparePhoto(file, max = 1600, limit = MAX_PHOTO) {
  const src = await decode(file);
  const {width, height} = fitWithin(src.naturalWidth || src.width, src.naturalHeight || src.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  canvas.getContext("2d").drawImage(src, 0, 0, width, height);
  src.close?.();
  // Trust the bytes, not blob.type: some engines (WebKit on Linux) label a blob with the
  // requested type while writing another format, which the Worker then rejects with 415.
  const blob = await encodeUnderLimit((type, q) => new Promise((ok) => canvas.toBlob(ok, type, q))
    .then(async (b) => b && sniffType(new Uint8Array(await b.slice(0, 12).arrayBuffer())) === type ? b : null), limit);
  return {blob, width, height, url: URL.createObjectURL(blob)};
}

// --- DOM -----------------------------------------------------------------------
// Elements are built with textContent only: comment text and names are never parsed as HTML.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
// Tolerant of whatever the API sends: one odd comment must not break the list.
const starsText = (n) => { const k = Math.max(0, Math.min(5, Math.round(Number(n)) || 0)); return "★".repeat(k) + "☆".repeat(5 - k); };
const validStars = (s) => (Number.isInteger(s) && s >= 1 && s <= 5 ? s : null);
const isPage = (p) => !!p && typeof p === "object" && Array.isArray(p.comments);
const nextOf = (p) => (typeof p.next === "string" && p.next ? p.next : null);

export async function mountComments(container, {slug, lang, t, storage, fetchImpl = fetch}) {
  const config = await loadConfig(fetchImpl);
  const base = typeof config?.commentsApi === "string" ? config.commentsApi.trim().replace(/\/+$/, "") : "";
  if (!base) return;
  let visitor = peekVisitor(storage);
  // Admin mode: every comment gets a delete button, authorised by the admin token.
  let admin = adminToken(storage);
  const idHeader = () => (visitor ? {"X-Visitor-Id": visitor.id} : {});
  const listUrl = `${base}/api/recipes/${encodeURIComponent(slug)}/comments`;
  const getPage = (before) => call(fetchImpl, listUrl + (before ? "?before=" + encodeURIComponent(before) : ""), {headers: idHeader()});

  let first;
  try {
    first = await getPage();
    if (!isPage(first)) throw new Error("malformed page");
  } catch (e) {
    console.warn("comments unavailable", e);
    if (container.isConnected) container.append(h("section", {class: "comments"}, h("p", {class: "comments-unavailable", text: t("commentsUnavailable")})));
    return;
  }
  if (!container.isConnected) return;

  const num = new Intl.NumberFormat(lang, {maximumFractionDigits: 1});
  const rating = h("p", {class: "comments-rating"});
  const showRating = (r) => {
    const {avg, count} = r && typeof r === "object" ? r : {};
    const ok = Number.isInteger(count) && count > 0 && Number.isFinite(avg);
    rating.hidden = !ok;
    rating.replaceChildren();
    if (ok) rating.append(h("span", {class: "rating-stars", "aria-hidden": "true", text: starsText(Math.round(avg))}), ` ${num.format(avg)} · ${ratingCountText(count, lang, t)}`);
  };
  const refreshRating = () => getPage().then((p) => { if (isPage(p)) showRating(p.rating); }).catch(() => {});

  // Full-size photo overlay: Escape closes it natively, a tap anywhere or the button too.
  const big = h("img", {alt: ""});
  const dialog = h("dialog", {class: "photo-dialog", "aria-label": t("photo"), onclick: () => dialog.close()},
    h("button", {type: "button", class: "photo-dialog-close", "aria-label": t("close"), text: "×"}), big);
  dialog.addEventListener("close", () => big.removeAttribute("src"));
  const openPhoto = (p, alt) => { big.src = p.url; big.alt = alt; dialog.showModal(); };

  const error = h("p", {class: "comment-error", "aria-live": "polite"});
  const say = (key) => { error.textContent = key ? t(key) : ""; };

  const item = (c) => {
    const who = String(c.name ?? ""), alt = `${who} — ${t("photo")}`, score = validStars(c.stars);
    const date = typeof c.createdAt === "string" ? formatDate(c.createdAt, lang) : "";
    const pics = Array.isArray(c.photos) ? c.photos.filter((p) => p && typeof p.url === "string") : [];
    const li = h("li", {class: "comment", "data-id": c.id, "data-mine": String(c.mine === true)},
      h("p", {class: "comment-meta"},
        h("span", {class: "comment-name", text: who}),
        score ? [" · ", h("span", {class: "comment-score", role: "img", "aria-label": t("starOf").replace("{n}", score), text: starsText(score)})] : null,
        date ? [" · ", h("time", {datetime: c.createdAt, text: date})] : null,
        c.mine === true || admin ? h("button", {type: "button", class: "comment-delete", text: t("deleteComment"), onclick: () => remove(c.id, li)}) : null),
      typeof c.text === "string" && c.text ? h("p", {class: "comment-text", text: c.text}) : null,
      pics.length ? h("div", {class: "comment-photos"}, pics.map((p, i) =>
        h("button", {type: "button", class: "comment-photo", "aria-label": `${alt} ${i + 1}`, onclick: () => openPhoto(p, alt)},
          h("img", {src: p.url, width: p.width, height: p.height, loading: "lazy", decoding: "async", alt: ""})))) : null);
    return li;
  };
  const items = (cs) => cs.flatMap((c) => {
    try { return c && typeof c === "object" ? [item(c)] : []; } catch (e) { console.warn("bad comment", e); return []; }
  });
  const list = h("ol", {class: "comment-list"});
  async function remove(id, li) {
    const b = li.querySelector(".comment-delete");
    const asAdmin = !!admin;
    // The admin removes other people's words: one stray tap must not do that.
    if (asAdmin && typeof confirm === "function" && !confirm(t("confirmDelete"))) return;
    b.disabled = true;
    const headers = asAdmin ? {Authorization: `Bearer ${admin}`} : {...idHeader(), "X-Visitor-Key": visitor?.key ?? ""};
    try {
      await call(fetchImpl, `${base}/api/comments/${encodeURIComponent(id)}`, {method: "DELETE", headers});
    } catch (e) {
      // 404: the comment is already gone, which is what was asked for.
      if (e.status !== 404) {
        console.warn("delete failed", e);
        b.disabled = false;
        if (asAdmin && e.status === 401) {
          // The token was changed on the server: leave admin mode, keep only the author's buttons.
          setAdminToken(storage, null);
          admin = null;
          for (const el of list.querySelectorAll('.comment[data-mine="false"] .comment-delete')) el.remove();
          say("errAdminToken");
          return;
        }
        say("errDelete");
        return;
      }
    }
    li.remove();
    say(null);
    refreshRating();
  }

  let next = nextOf(first);
  const more = h("button", {type: "button", id: "comments-more", class: "comments-more", text: t("showMore"), hidden: !next});
  more.addEventListener("click", async () => {
    more.disabled = true;
    try {
      const page = await getPage(next);
      if (!isPage(page)) throw new Error("malformed page");
      if (!list.isConnected) return;
      list.append(...items(page.comments));
      next = nextOf(page);
      more.hidden = !next;
    } catch (e) { console.warn("more comments failed", e); }
    more.disabled = false;
  });
  // After a post whose reply cannot be shown, the list is read again from the API.
  const reload = async () => {
    try {
      const page = await getPage();
      if (!isPage(page) || !list.isConnected) return;
      showRating(page.rating);
      list.replaceChildren(...items(page.comments));
      next = nextOf(page);
      more.hidden = !next;
    } catch (e) { console.warn("reload failed", e); }
  };

  // Form.
  // photoFailures counts photos dropped while processing, so a Send that was waiting
  // for them stops instead of posting without them.
  let stars = null, photos = [], pending = Promise.resolve(), sending = false, photoFailures = 0;
  const starButtons = [1, 2, 3, 4, 5].map((n) => h("button", {type: "button", "data-star": n, "aria-pressed": "false", "aria-label": t("starOf").replace("{n}", n), text: "☆"}));
  const paintStars = () => starButtons.forEach((b, i) => {
    b.setAttribute("aria-pressed", String(stars === i + 1));
    b.textContent = stars && i < stars ? "★" : "☆";
  });
  const starGroup = h("div", {class: "comment-stars", role: "group", "aria-labelledby": "comment-rating-label"}, starButtons);
  starGroup.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-star]");
    if (b) { stars = toggleStar(stars, Number(b.dataset.star)); paintStars(); }
  });
  const name = h("input", {id: "comment-name", name: "name", type: "text", autocomplete: "nickname", maxlength: 80, required: true});
  name.value = visitor?.name ?? "";
  const text = h("textarea", {id: "comment-text", name: "text", rows: 3, placeholder: t("commentPlaceholder"), "aria-label": t("commentPlaceholder")});
  const file = h("input", {id: "comment-photos", type: "file", accept: "image/*", multiple: true, class: "comment-file"});
  const previews = h("div", {class: "comment-previews"});
  const paintPreviews = () => previews.replaceChildren(...photos.map((p, i) =>
    h("button", {type: "button", class: "comment-preview", "aria-label": `${t("deleteComment")}: ${t("photo")} ${i + 1}`,
      onclick: () => { URL.revokeObjectURL(p.url); photos.splice(photos.indexOf(p), 1); paintPreviews(); }},
      h("img", {src: p.url, alt: ""}))));
  file.addEventListener("change", () => {
    const picked = [...file.files];
    file.value = "";
    const room = MAX_PHOTOS - photos.length;
    say(picked.length > room ? "errPhotos" : null);
    // One photo at a time: each decode holds a full-resolution bitmap in memory.
    pending = pending.then(async () => {
      for (const f of picked.slice(0, Math.max(0, room))) {
        try {
          photos.push(await preparePhoto(f));
        } catch (e) {
          console.warn("photo failed", e);
          photoFailures++;
          say("errPhoto");
        }
        paintPreviews();
      }
    });
  });
  const honeypot = h("input", {type: "text", name: "website", id: "comment-website", tabindex: "-1", autocomplete: "off"});
  const captcha = h("div", {class: "comment-turnstile"});
  let widget = null;
  if (config.turnstileSiteKey) {
    loadTurnstile().then((ts) => { if (captcha.isConnected) widget = ts.render(captcha, {sitekey: config.turnstileSiteKey, language: lang}); })
      .catch((e) => console.warn("turnstile failed", e));
  }
  const send = h("button", {type: "submit", id: "comment-send", class: "comment-send", text: t("send")});

  const form = h("form", {id: "comment-form", class: "comment-form", novalidate: true},
    h("div", {class: "comment-field"}, h("label", {for: "comment-name", text: t("yourName")}), name),
    h("div", {class: "comment-field"}, h("span", {id: "comment-rating-label", class: "comment-label", text: t("rating")}), starGroup),
    text,
    h("div", {class: "comment-attach"}, h("label", {class: "comment-pick"}, file, h("span", {"aria-hidden": "true", text: "📷 "}), t("addPhoto")), previews),
    h("div", {class: "comment-hp", "aria-hidden": "true"}, h("label", {for: "comment-website", text: "Website"}), honeypot),
    captcha,
    h("div", {class: "comment-actions"}, error, send));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    sending = true;
    send.disabled = true;
    try {
      const failuresBefore = photoFailures;
      await pending;
      if (photoFailures !== failuresBefore) { say("errPhoto"); return; }
      const draft = {name: name.value, text: text.value, stars, photos};
      const bad = draftError(draft);
      if (bad) { say(FIELD_ERRORS[bad]); return; }
      say(null);
      visitor = loadVisitor(storage);
      saveName(storage, visitor, cleanName(name.value));
      const body = new FormData();
      body.append("visitorId", visitor.id);
      body.append("visitorKey", visitor.key);
      body.append("name", name.value);
      body.append("text", text.value);
      if (stars) body.append("stars", String(stars));
      body.append("lang", lang);
      body.append("website", honeypot.value);
      photos.forEach((p, i) => body.append("photo", p.blob, `photo-${i + 1}.${p.blob.type === "image/webp" ? "webp" : "jpg"}`));
      if (photos.length) body.append("photoSizes", JSON.stringify(photos.map((p) => [p.width, p.height])));
      if (widget !== null) body.append("turnstile", window.turnstile?.getResponse(widget) || "");
      const created = await call(fetchImpl, listUrl, {method: "POST", body});
      if (!list.isConnected) return;
      const [li] = created && typeof created === "object" && typeof created.id === "string" ? items([created]) : [];
      if (li) list.prepend(li); else reload();
      text.value = "";
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      photos = [];
      stars = null;
      paintStars();
      paintPreviews();
      if (li && validStars(created.stars)) refreshRating();
    } catch (err) {
      console.warn("comment failed", err);
      say(errorKey(err.status ?? 0, err.code));
    } finally {
      if (widget !== null) window.turnstile?.reset(widget);
      sending = false;
      send.disabled = false;
    }
  });

  showRating(first.rating);
  list.append(...items(first.comments));
  container.append(h("section", {class: "comments", "aria-labelledby": "comments-title"},
    h("h2", {id: "comments-title", text: t("comments")}), rating, form, list, more, dialog));
}

// Triple tap on the header icon opens admin mode (spec: "Admin mode"). Taps that stop
// short follow the icon's link, a little later than a plain click would.
export function mountAdmin(trigger, {storage, t, fetchImpl = fetch, onChange = () => {}, navigate = (href) => location.assign(href)}) {
  const link = trigger.closest("a");
  setAdminToken(storage, adminToken(storage));
  const dialog = h("dialog", {class: "admin-dialog", id: "admin-dialog", "aria-labelledby": "admin-title"});
  document.body.append(dialog);
  const done = () => { dialog.close(); onChange(); };

  function open() {
    const title = h("h2", {id: "admin-title", text: t("adminTitle")});
    const cancel = h("button", {type: "button", class: "admin-secondary", text: t("cancel"), onclick: () => dialog.close()});
    if (adminToken(storage)) {
      dialog.replaceChildren(title, h("p", {text: t("adminOn")}), h("div", {class: "admin-actions"}, cancel,
        h("button", {type: "button", id: "admin-exit", text: t("adminExit"), onclick: () => { setAdminToken(storage, null); done(); }})));
    } else {
      const input = h("input", {type: "password", id: "admin-token", autocomplete: "off", spellcheck: "false"});
      const error = h("p", {class: "admin-error", "aria-live": "polite"});
      const enter = h("button", {type: "submit", id: "admin-enter", text: t("adminEnter")});
      const form = h("form", {}, h("label", {for: "admin-token", text: t("adminToken")}), input, error, h("div", {class: "admin-actions"}, cancel, enter));
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const token = input.value.trim();
        if (!token) { error.textContent = t("errAdminToken"); return; }
        enter.disabled = true;
        error.textContent = "";
        try {
          const config = await loadConfig(fetchImpl);
          const base = typeof config?.commentsApi === "string" ? config.commentsApi.trim().replace(/\/+$/, "") : "";
          if (!base) throw new ApiError(0, "no-api");
          await call(fetchImpl, `${base}/api/admin/check`, {headers: {Authorization: `Bearer ${token}`}});
          setAdminToken(storage, token);
          done();
        } catch (err) {
          error.textContent = t(err.status === 401 ? "errAdminToken" : "errAdminCheck");
        } finally {
          enter.disabled = false;
        }
      });
      dialog.replaceChildren(title, form);
    }
    dialog.showModal();
    dialog.querySelector("input, #admin-exit")?.focus();
  }

  const tap = tapCounter({onBurst: open, onShort: () => { if (link) navigate(link.href); }});
  trigger.addEventListener("click", (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    tap();
  });
}
