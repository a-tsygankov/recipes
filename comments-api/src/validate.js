const MAX_NAME = 40;
const MAX_TEXT = 2000;
const MAX_PHOTOS = 4;

// Control, bidi and zero-width characters, except the joiners U+200C and U+200D.
const INVISIBLE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁠⁦-⁩﻿]/g;
// Any ZWNJ, and a ZWJ that does not join two emoji (👩‍🍳 keeps its own).
const STRAY_JOINER = /‌|(?<![\p{Extended_Pictographic}\u{FE0F}\u{1F3FB}-\u{1F3FF}])‍|‍(?!\p{Extended_Pictographic})/gu;

// Comment text keeps the joiners: emoji sequences and some scripts need them.
export function cleanText(s) {
  return String(s ?? "")
    .replace(/\r\n/g, "\n")
    .replace(INVISIBLE, "")
    .trim();
}

// A name stands for a person, so a joiner survives only inside an emoji sequence.
export function cleanName(s) {
  return cleanText(s).replace(STRAY_JOINER, "").replace(/\n/g, " ").trim();
}

const len = (s) => [...s].length;

export function validateComment(fields, photoCount) {
  const name = cleanName(fields?.name);
  if (!name || len(name) > MAX_NAME) return { ok: false, error: "name" };

  const text = cleanText(fields?.text);
  if (len(text) > MAX_TEXT) return { ok: false, error: "text" };

  let stars = null;
  const rawStars = fields?.stars;
  if (rawStars !== undefined && rawStars !== null && String(rawStars).trim() !== "") {
    const str = String(rawStars).trim();
    if (!/^[1-5]$/.test(str)) return { ok: false, error: "stars" };
    stars = Number(str);
  }

  const lang = fields?.lang;
  if (lang !== "ru" && lang !== "en") return { ok: false, error: "lang" };

  if (photoCount > MAX_PHOTOS) return { ok: false, error: "photos" };
  if (stars === null && !text && photoCount < 1) return { ok: false, error: "empty" };

  return { ok: true, value: { name, text, stars, lang } };
}

export function sniffImage(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
