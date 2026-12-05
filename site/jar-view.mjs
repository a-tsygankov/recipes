// Inline SVG drawing of a jar with the headspace line(s). Pure: returns a string.
import { radiusAt, depthForHeadspace, profileVolume } from "./jar.mjs";
import { formatNumber } from "./units.mjs";

const INK = "#252822", LINE = "#ded7cb", GREEN = "#3e5546", PAPER = "#fffcf7";
const LIQUID = "#d8c3ea", GLASS_FILL = "#e8eef0", GLASS_EDGE = "#7f98a6", THREAD = "#9fb3be";
const GLASS = 0.35, BOTTOM_GLASS = 0.9, STEPS = 120;
const REFS = [0.01, 0.02, 0.05, 0.1, 0.25];
const CM_IN = 2.54, FLOZ_ML = 29.57;

const T = {
  ru: { cm: "см", ml: "мл", floz: "жидк. унц.", pct: "%" },
  en: { cm: "cm", ml: "ml", floz: "fl oz", pct: "%" },
};

const f1 = (n, lang) => n.toFixed(1).replace(".", lang === "ru" ? "," : ".");
const f2 = (n, lang) => n.toFixed(2).replace(".", lang === "ru" ? "," : ".");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const n1 = v => v.toFixed(1);

export function jarSvg(jar, headspace, { lang = "ru", size = "mini", units = "metric" } = {}) {
  const L = lang === "ru" ? "ru" : "en", t = T[L];
  const p = jar.profile, full = size === "full", us = units === "us", custom = !!jar.custom;
  // The same brimful volume the panel and the fill use (stored brimMl is its rounded value).
  const brim = profileVolume(p);
  const S = full ? 14 : 8;
  const fs = full ? 12 : 11;
  const maxR = Math.max(p.neckR, p.bodyR) + GLASS;
  const padL = full && !custom ? 46 : 8;
  const CX = padL + maxR * S, TOP = 10;
  const X = cm => CX + cm * S, Y = cm => TOP + cm * S;
  const R = y => Math.max(radiusAt(p, y), 0.1);

  const inner = [];
  for (let i = 0; i <= STEPS; i++) { const y = p.depth * i / STEPS; inner.push([R(y), y]); }
  const side = (pts, sign, off = 0) => pts.map(([r, y]) => `L${n1(X(sign * (r + off)))} ${n1(Y(y))}`).join(" ");
  const rev = a => a.slice().reverse();

  const cur = Math.min(Math.max(headspace || 0, 0), 1);
  const entries = REFS.map(f => ({ f, cur: false }));
  if (full) {
    const hit = entries.find(e => Math.abs(e.f - cur) < 1e-6);
    if (hit) hit.cur = true; else entries.push({ f: cur, cur: true });
    entries.sort((a, b) => a.f - b.f);
  } else entries.splice(0, entries.length, { f: cur, cur: true });
  for (const e of entries) { e.d = depthForHeadspace(p, e.f); e.v = brim * (1 - e.f); }
  const c = entries.find(e => e.cur);

  // liquid below the current line
  const liq = inner.filter(([, y]) => y >= c.d);
  const rd = R(c.d);
  const liquid = `M${n1(X(-rd))} ${n1(Y(c.d))} ` + side([[rd, c.d], ...liq], -1).replace(/^L\S+ \S+ /, "") +
    ` ${side(rev([[rd, c.d], ...liq]), 1)} Z`;

  const outer = `M${n1(X(-(R(0) + GLASS)))} ${n1(Y(0))} ${side(inner, -1, GLASS)} ` +
    `L${n1(X(-inner[STEPS][0] - GLASS))} ${n1(Y(p.depth + BOTTOM_GLASS))} L${n1(X(inner[STEPS][0] + GLASS))} ${n1(Y(p.depth + BOTTOM_GLASS))} ` +
    `${side(rev(inner), 1, GLASS)} Z`;
  const innerPath = `M${n1(X(-R(0)))} ${n1(Y(0))} ${side(inner, -1)} ${side(rev(inner), 1)} Z`;

  const o = [];
  // Labels only in the full drawing: the mini one sits next to the info line that says the same.
  const lineCount = custom ? 2 : 3;
  const gap = fs + 2, spacing = lineCount * gap + 6;
  const labelX = CX + maxR * S + 22;
  let last = -1e9;
  for (const e of entries) { e.ly = Math.max(Y(e.d) + 4, last + spacing); last = e.ly; }
  const bottom = full ? Math.max(Y(p.depth + BOTTOM_GLASS), last + lineCount * gap) + 8 : Y(p.depth + BOTTOM_GLASS) + 4;
  const width = full ? labelX + 174 : CX + maxR * S + 8;

  o.push(`<path d="${outer}" fill="${GLASS_FILL}" stroke="${GLASS_EDGE}" stroke-width="1.2"/>`);
  o.push(`<path d="${innerPath}" fill="${PAPER}" stroke="${THREAD}" stroke-width="1"/>`);
  o.push(`<path d="${liquid}" fill="${LIQUID}" opacity=".85"/>`);
  for (let k = 0; k < 3; k++) {
    const yy = 0.3 + k * 0.45;
    if (yy + 0.2 > p.neckH) break;
    o.push(`<line x1="${n1(X(-R(yy) - GLASS - 0.05))}" y1="${n1(Y(yy))}" x2="${n1(X(R(yy) + GLASS + 0.05))}" y2="${n1(Y(yy + 0.2))}" stroke="${THREAD}" stroke-width="1.5"/>`);
  }
  o.push(`<line x1="${n1(X(-maxR - 0.3))}" y1="${n1(Y(0))}" x2="${n1(X(maxR + 0.3))}" y2="${n1(Y(0))}" stroke="${INK}" stroke-width="1.2"/>`);

  if (full && !custom) {
    const step = p.depth > 18 ? 2 : 1;
    for (let cm = step; cm < p.depth; cm += step) {
      o.push(`<line x1="${n1(X(-maxR - 0.5))}" y1="${n1(Y(cm))}" x2="${n1(X(-maxR - 0.1))}" y2="${n1(Y(cm))}" stroke="${LINE}"/>`);
      o.push(`<text x="${n1(X(-maxR - 0.7))}" y="${n1(Y(cm) + 3.5)}" font-size="${fs - 1.5}" fill="${INK}" opacity=".6" text-anchor="end">${cm} ${t.cm}</text>`);
    }
  }

  for (const e of entries) {
    const col = e.cur ? GREEN : GLASS_EDGE, w = e.cur ? 2.2 : 1;
    const rx = R(e.d) + GLASS + 0.2;
    o.push(`<line x1="${n1(X(-R(e.d)))}" y1="${n1(Y(e.d))}" x2="${n1(X(rx))}" y2="${n1(Y(e.d))}" stroke="${col}" stroke-width="${w}"${e.cur ? "" : ' stroke-dasharray="4 3"'}/>`);
    if (!full) continue;
    o.push(`<polyline points="${n1(X(rx))},${n1(Y(e.d))} ${n1(labelX - 6)},${n1(e.ly - fs * 0.35)} ${n1(labelX - 2)},${n1(e.ly - fs * 0.35)}" fill="none" stroke="${col}" stroke-width="1"/>`);
    const pct = `${formatNumber(Math.round(e.f * 1000) / 10, L)} ${t.pct}`;
    const lines = [];
    if (!custom) {
      lines.push(`${f1(e.d, L)} ${t.cm}` + (us ? ` · ${f2(e.d / CM_IN, L)}″` : ""));
    }
    lines.push(`${formatNumber(Math.round(e.v), L)} ${t.ml}` + (us ? ` · ${f1(e.v / FLOZ_ML, L)} ${t.floz}` : ""));
    let txt = `<text x="${n1(labelX)}" y="${n1(e.ly)}" font-size="${fs + 1}" font-weight="700" fill="${e.cur ? GREEN : INK}">${esc(pct)}</text>`;
    lines.forEach((s, i) => { txt += `<text x="${n1(labelX)}" y="${n1(e.ly + (i + 1) * gap)}" font-size="${fs}" fill="${INK}">${esc(s)}</text>`; });
    o.push(txt);
  }

  const cmTxt = custom ? "" : `, ${f1(c.d, L)} ${t.cm} ${L === "ru" ? "от края" : "below the rim"}`;
  const label = L === "ru"
    ? `Банка: свободно ${formatNumber(Math.round(cur * 1000) / 10, L)} %${cmTxt}, под линией ${Math.round(c.v)} мл`
    : `Jar: ${formatNumber(Math.round(cur * 1000) / 10, L)} % headspace${cmTxt}, ${Math.round(c.v)} ml below the line`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(width)} ${Math.ceil(bottom)}" role="img" aria-label="${esc(label)}" font-family="system-ui, 'Segoe UI', Helvetica, Arial, sans-serif">` +
    o.join("") + "</svg>";
}
