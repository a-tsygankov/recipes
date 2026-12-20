// Substitutes, forms and vegan status. Pure module: no DOM, no fetch.
// A row is {id, qty (number | [lo,hi]), unit, role?, alts?: [id], form?}; `form` pins the form.
// choices = {alts: {[sourceId]: toId}, forms: {[sourceId]: formKey}}.

const mul = (qty, f) => (Array.isArray(qty) ? qty.map(v => v * f) : qty * f);
const round = v => Math.round(v * 1e6) / 1e6;
const scale = (qty, f) => {
  const r = mul(qty, f);
  return Array.isArray(r) ? r.map(round) : round(r);
};

// When the catalogue holds several alts with the same target (zest by weight vs
// per fruit), a row counted in grams takes the one without `unit`, any other
// row takes the one that sets a unit.
function pickByUnit(list, rowUnit) {
  if (list.length === 1) return list[0];
  const plain = list.filter(a => !a.unit), unitful = list.filter(a => a.unit);
  const pool = rowUnit === "g" ? plain : unitful;
  return (pool.length ? pool : list)[0];
}

// Applicable alternatives of a row, one per target. Without row.alts: the
// catalogue list. With row.alts: exactly those entries, in that order; a string
// id picks the ingredient's catalogue alt, an object {to, factor?, unit?, note?,
// prep?, text?} is a row-specific alt whose fields override the catalogue's alt
// to the same target (if any). Unknown string ids are dropped.
// `prep` ({ru, en}) replaces the row's {id|clause} parts in prep text; `text`
// ({ru, en}) is the row label template while the substitute is chosen.
export function rowAlternatives(row, cat) {
  const all = cat[row.id]?.alts ?? [];
  const norm = a => ({to: a.to, factor: a.factor, ...(a.unit ? {unit: a.unit} : {}), note: a.note,
    ...(a.prep ? {prep: a.prep} : {}), ...(a.text ? {text: a.text} : {})});
  const pick = to => {
    const same = all.filter(a => a.to === to);
    return same.length ? pickByUnit(same, row.unit) : null;
  };
  const fromCatalogue = to => {
    const a = pick(to);
    return a ? norm(a) : null;
  };
  if (!row.alts) return [...new Set(all.map(a => a.to))].map(fromCatalogue);
  const out = [];
  for (const e of row.alts) {
    const alt = typeof e === "string" ? fromCatalogue(e) : (e && e.to ? norm({...pick(e.to), ...e}) : null);
    if (alt && !out.some(o => o.to === alt.to)) out.push(alt);
  }
  return out;
}

function defaultForm(ing, wanted) {
  if (!ing?.forms) return undefined;
  if (wanted && ing.forms[wanted]) return wanted;
  return Object.keys(ing.forms).find(k => ing.forms[k].default) ?? Object.keys(ing.forms)[0];
}

export function resolveRow(row, cat, choices = {}) {
  const sourceId = row.id;
  const chosen = choices.alts?.[sourceId];
  const alt = chosen ? rowAlternatives(row, cat).find(a => a.to === chosen) : null;
  const id = alt ? alt.to : sourceId;
  const factor = alt ? alt.factor : 1;
  return {
    id, sourceId,
    // A row without an amount ("salt to taste") stays without one.
    qty: row.qty == null ? null : scale(row.qty, factor),
    unit: alt?.unit ?? row.unit,
    // A row's own `form` pins it ("frozen strawberries"); otherwise the chosen
    // form applies to the row's ingredient or to its substitute when that has it.
    form: defaultForm(cat[id], row.form ?? choices.forms?.[sourceId]),
    alt: alt ? alt.to : null,
    note: alt ? alt.note : null,
    text: alt?.text ?? null,
    factor,
  };
}

// "vegan": every row is vegan as written; "can-be-vegan": every non-vegan row
// has a vegan substitute; "no": some row has none.
export function veganStatus(recipe, cat) {
  let status = "vegan";
  for (const row of recipe.ingredients) {
    if (cat[row.id]?.vegan) continue;
    const swappable = cat[row.id] && rowAlternatives(row, cat).some(a => cat[a.to]?.vegan);
    if (!swappable) return "no";
    status = "can-be-vegan";
  }
  return status;
}
