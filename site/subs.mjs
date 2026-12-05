// Substitutes, forms and vegan status. Pure module: no DOM, no fetch.
// A row is {id, qty (number | [lo,hi]), unit, role?, alts?: [id], form?}.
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

// Applicable alternatives of a row, one per target. Ids in row.alts come first,
// in the row's order; the rest of the catalogue list follows.
export function rowAlternatives(row, cat) {
  const all = cat[row.id]?.alts ?? [];
  const targets = [...new Set(all.map(a => a.to))];
  const picked = targets.map(to => pickByUnit(all.filter(a => a.to === to), row.unit));
  const first = (row.alts ?? []).filter(id => targets.includes(id));
  const ordered = [...first, ...targets.filter(t => !first.includes(t))];
  return ordered.map(to => {
    const a = picked[targets.indexOf(to)];
    return a.unit ? {to, factor: a.factor, unit: a.unit, note: a.note} : {to, factor: a.factor, note: a.note};
  });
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
    qty: scale(row.qty, factor),
    unit: alt?.unit ?? row.unit,
    form: defaultForm(cat[id], alt ? undefined : (choices.forms?.[sourceId] ?? row.form)),
    alt: alt ? alt.to : null,
    note: alt ? alt.note : null,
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
