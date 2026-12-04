// =====================================================================
//  Topo Toets · gedeelde logica (toetsdata, kaart, nakijken, cijfer)
// =====================================================================

export const PROVINCIES = [
  "nederland", "groningen", "friesland", "drenthe", "overijssel", "flevoland",
  "gelderland", "utrecht", "noord-holland", "zuid-holland", "zeeland",
  "noord-brabant", "limburg"
];

export const CATEGORIE = {
  provincies: "Provincies",
  steden: "Plaatsen",
  wateren: "Wateren",
  gebieden: "Gebieden"
};

let _data = null;
export async function laadToetsen() {
  if (_data) return _data;
  const res = await fetch("data/toetsen.json?v=3");
  _data = await res.json();
  return _data;
}

export const toetsId = (slug, groep) => `${slug}-g${groep}`;
export function splitsId(id) {
  const m = /^(.+)-g([56])$/.exec(id || "");
  return m ? { slug: m[1], groep: Number(m[2]) } : null;
}
export const itemId = (cat, label) => `${cat}-${label}`;

// Eén toets: { id, slug, groep, naam, categorieen:[{key,titel,items:[{id,label,x,y,antwoord,cat}]}] }
export function haalToets(data, id) {
  const p = splitsId(id);
  if (!p || !data[p.slug] || !data[p.slug]["groep" + p.groep]) return null;
  const prov = data[p.slug];
  const categorieen = prov["groep" + p.groep].categorieen.map(c => ({
    key: c.key,
    titel: c.titel === "Hoofdsteden" ? "Hoofdsteden" : (CATEGORIE[c.key] || c.titel),
    items: c.items.map(i => ({ ...i, cat: c.key, id: itemId(c.key, i.label) }))
  }));
  return { id, ...p, naam: prov.naam, categorieen };
}

export function alleItems(toets, uit = []) {
  const weg = new Set(uit || []);
  return toets.categorieen.flatMap(c => c.items).filter(i => !weg.has(i.id));
}

// Toets met alleen de vragen die meedoen
export function filterToets(toets, uit = []) {
  const weg = new Set(uit || []);
  return { ...toets, categorieen: toets.categorieen
    .map(c => ({ ...c, items: c.items.filter(i => !weg.has(i.id)) }))
    .filter(c => c.items.length) };
}

export const alleToetsIds = data => PROVINCIES.flatMap(s => [5, 6]
  .filter(g => data[s] && data[s]["groep" + g]).map(g => toetsId(s, g)));

export const toetsNaam = (data, id) => {
  const p = splitsId(id);
  return p && data[p.slug] ? `${data[p.slug].naam} · groep ${p.groep}` : id;
};

export const kaartUrl = (id, soort = "blind") => `images/${id}-${soort}.png`;

// ----------------------------- NAKIJKEN ------------------------------
// Andere schrijfwijzen die ook goed zijn
const ALT = {
  "'s-Hertogenbosch": ["Den Bosch", "Hertogenbosch", "s Hertogenbosch"],
  "Den Haag": ["'s-Gravenhage", "s Gravenhage"],
  "St Pietersberg": ["Sint-Pietersberg", "Sint Pietersberg", "St. Pietersberg", "Pietersberg"],
  "Hollandsch Diep": ["Hollands Diep"],
  "Drentsche Hoofdvaart": ["Drentse Hoofdvaart"],
  "Overijsselse Vecht": ["Vecht", "Overijselse Vecht"],
  "Noordhollands Kanaal": ["Noord-Hollands Kanaal", "Noordhollandsch Kanaal", "Noord-Hollandsch Kanaal"],
  "Kanaal Wessem-Nederweert": ["Wessem-Nederweert", "Kanaal Wessem Nederweert"],
  "Grevelingenmeer": ["Grevelingen"],
  "Veerse Meer": ["Veersemeer"],
  "Utrechtse Heuvelrug": ["Heuvelrug"],
  "Capelle aan den IJssel": ["Capelle aan de IJssel", "Capelle"],
  "Alphen aan den Rijn": ["Alphen aan de Rijn", "Alphen"],
  "Noordwijk aan Zee": ["Noordwijk"],
  "Friesland": ["Fryslan", "Fryslân"],
  "Rijn": ["Nederrijn", "Bovenrijn"],
  "Eemshaven": ["Eemshaven (haven)"],
  "Prinses Margrietkanaal": ["Margrietkanaal", "Prinses Margriet kanaal"],
  "Verlengde Hoogeveense Vaart": ["Verlengde Hoogeveensche Vaart"],
  "Hoogeveense Vaart": ["Hoogeveensche Vaart"]
};

export function normaliseer(t) {
  return (t || "")
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/^'?s[- ]/, "s ")
    .replace(/'/g, "")
    .replace(/[-_.,/]/g, " ")
    .replace(/\bsint\b/g, "st")
    .replace(/\s+/g, " ")
    .trim();
}
const zonderLidwoord = t => t.replace(/^(de|het|t) /, "");
const varianten = antwoord => {
  const set = new Set();
  [antwoord, ...(ALT[antwoord] || [])].forEach(a => {
    const n = normaliseer(a);
    set.add(n); set.add(zonderLidwoord(n)); set.add(n.replace(/ /g, ""));
  });
  return set;
};

function lev(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// 'goed' | 'bijna' (kleine spelfout) | 'fout' | 'leeg'
export function beoordeel(gegeven, item, items) {
  const g = normaliseer(gegeven);
  if (!g) return "leeg";
  const v = varianten(item.antwoord);
  if (v.has(g) || v.has(zonderLidwoord(g)) || v.has(g.replace(/ /g, ""))) return "goed";
  // een ander antwoord uit dezelfde toets is gewoon fout (bijv. Ede ↔ Epe)
  for (const ander of items) {
    if (ander.id !== item.id && ander.antwoord !== item.antwoord && varianten(ander.antwoord).has(g)) return "fout";
  }
  const lengte = normaliseer(item.antwoord).length;
  const max = lengte >= 9 ? 2 : lengte >= 5 ? 1 : 0;
  if (max && [...v].some(o => lev(g.replace(/ /g, ""), o.replace(/ /g, "")) <= max)) return "bijna";
  return "fout";
}

// Score van een ingeleverde toets.
// werk.antwoorden: { itemId: tekst } (alle vragen die de leerling zag)
// inst: { uit:[], soepel:bool }   werk.correcties: { itemId: true|false } van de leerkracht
export function nakijken(toets, werk, inst = {}) {
  const weg = new Set(inst.uit || []);
  const items = toets.categorieen.flatMap(c => c.items);
  const antw = (werk && werk.antwoorden) || {};
  const corr = (werk && werk.correcties) || {};
  const regels = [];
  items.forEach(item => {
    if (!(item.id in antw) || weg.has(item.id)) return;
    const status = beoordeel(antw[item.id], item, items);
    const auto = status === "goed" || (status === "bijna" && inst.soepel !== false);
    const goed = item.id in corr ? !!corr[item.id] : auto;
    regels.push({ item, gegeven: antw[item.id] || "", status, auto, goed, gecorrigeerd: item.id in corr });
  });
  const score = regels.filter(r => r.goed).length;
  return { regels, score, totaal: regels.length };
}

export function cijfer(score, totaal) {
  if (!totaal) return null;
  return Math.round((1 + 9 * score / totaal) * 10) / 10;
}
export const cijferTekst = c => c == null ? "–" : c.toFixed(1).replace(".", ",");

// ------------------------------ KAART --------------------------------
// Tekent de kaart met pins. Geeft {wrap, pins: Map(itemId -> element)} terug.
export function tekenKaart(houder, toets, { soort = "blind", onPin } = {}) {
  houder.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "kaart-wrap";
  const img = document.createElement("img");
  img.src = kaartUrl(toets.id, soort);
  img.alt = `Kaart van ${toets.naam}`;
  img.draggable = false;
  wrap.appendChild(img);
  const pins = new Map();
  if (soort === "blind") {
    toets.categorieen.forEach(c => c.items.forEach(item => {
      const p = document.createElement("button");
      p.type = "button";
      p.className = `pin ${c.key}`;
      p.textContent = item.label;
      p.style.left = (item.x * 100) + "%";
      p.style.top = (item.y * 100) + "%";
      p.title = `${CATEGORIE[c.key] || ""} ${item.label}`;
      p.dataset.id = item.id;
      if (onPin) p.addEventListener("click", () => onPin(item));
      wrap.appendChild(p);
      pins.set(item.id, p);
    }));
  }
  houder.appendChild(wrap);
  return { wrap, pins };
}

// --------------------------- KLEINE HULP -----------------------------
export const $ = id => document.getElementById(id);
export function el(tag, cls, tekst) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (tekst != null) e.textContent = tekst;
  return e;
}
export function tijd(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" }) + " " +
    d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
}
