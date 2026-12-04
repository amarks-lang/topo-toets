import { DEMO, volgLeerkracht, loginLeerkracht, logoutLeerkracht, isLeerkracht, lijstKlassen, nieuweKlas,
         volgInstellingen, bewaarInstelling, volgTopoWerk, bewaarCorrecties, wisTopoWerk, volgAccounts,
         verwijderAccount } from "./firebase.js?v=3";
import { laadToetsen, haalToets, alleToetsIds, toetsNaam, splitsId, nakijken, cijfer, cijferTekst, tekenKaart,
         CATEGORIE, $, el, tijd } from "./topo.js?v=3";

let data = null;
let klassen = [], klas = null;
let inst = {}, werk = [], accounts = [];
let stop = [];
let groep = 5, huidig = null, kaartSoort = "label";
let modaalLijst = [], modaalIdx = 0;

if (DEMO) {
  $("demoBand").hidden = false;
  document.querySelectorAll("a[href$='.html']").forEach(a => a.href += "?demo=1");
}

const standaard = { open: false, uit: [], soepel: true, terugkoppeling: "score" };
const instVan = id => ({ ...standaard, ...(inst[id] || {}) });
const werkVan = id => werk.filter(w => w.toets === id);
const cKlasse = c => c == null ? "" : c >= 7 ? "c-goed" : c >= 5.5 ? "c-matig" : "c-zwak";
const toonFout = (e, wat = "Opslaan") => { console.error(e); alert(`${wat} lukte niet (${e.code || e.message}). Staan de nieuwe regels in Firebase?`); };

// ------------------------------- LOGIN --------------------------------
$("loginKnop").addEventListener("click", async () => {
  $("loginMelding").textContent = "";
  try { await loginLeerkracht(); } catch (e) { console.error(e); $("loginMelding").textContent = "Inloggen lukte niet (" + (e.code || e.message) + ")."; }
});
$("uitlog").addEventListener("click", () => logoutLeerkracht());

volgLeerkracht(async u => {
  $("wie").textContent = u ? u.email : "";
  $("uitlog").hidden = !u || DEMO;
  if (!u) { $("sLogin").hidden = false; $("sApp").hidden = true; return; }
  if (!isLeerkracht(u)) {
    $("sLogin").hidden = false; $("sApp").hidden = true;
    $("loginMelding").textContent = `${u.email} heeft geen toegang. Log in met het leerkrachtaccount.`;
    return;
  }
  $("sLogin").hidden = true; $("sApp").hidden = false;
  data = data || await laadToetsen();
  await laadKlassen();
});

async function laadKlassen(kies) {
  try { klassen = await lijstKlassen(); } catch (e) { return toonFout(e, "Klassen laden"); }
  klassen.sort((a, b) => (a.naam || "").localeCompare(b.naam || "", "nl"));
  const s = $("klasKeuze"); s.innerHTML = "";
  klassen.forEach(k => { const o = el("option", "", `${k.naam} (${k.code})`); o.value = k.code; s.appendChild(o); });
  const bewaard = (() => { try { return localStorage.getItem("topo-lk-klas"); } catch (e) { return null; } })();
  const code = kies || (klassen.some(k => k.code === bewaard) ? bewaard : klassen[0] && klassen[0].code);
  if (code) { s.value = code; kiesKlas(code); }
  else { $("klasLink").textContent = "Maak eerst een klas aan."; }
}
$("klasKeuze").addEventListener("change", e => kiesKlas(e.target.value));

async function kiesKlas(code) {
  klas = code;
  try { localStorage.setItem("topo-lk-klas", code); } catch (e) {}
  stop.forEach(f => f && f()); stop = [];
  inst = {}; werk = []; accounts = [];
  const url = new URL("toets.html", location.href);
  url.search = ""; url.searchParams.set("klas", code);
  if (DEMO) url.searchParams.set("demo", "1");
  $("klasLink").innerHTML = "";
  $("klasLink").append("Link voor leerlingen (bijv. in Yurls): ", el("code", "link", url.href));
  try {
    stop.push(await volgInstellingen(code, x => { inst = x; teken(); }));
    stop.push(await volgTopoWerk(code, x => { werk = x; teken(); }));
    stop.push(await volgAccounts(code, x => { accounts = x; teken(); }));
  } catch (e) { toonFout(e, "Laden"); }
}

// ------------------------------- TABS ---------------------------------
let tab = "tToetsen";
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => {
  tab = b.dataset.tab;
  document.querySelectorAll(".tab").forEach(x => x.classList.toggle("actief", x === b));
  ["tToetsen", "tOverzicht", "tLeerlingen"].forEach(t => $(t).hidden = t !== tab);
  teken();
}));
function teken() {
  if (!data || !klas) return;
  if (tab === "tToetsen") huidig ? tekenDetail() : tekenGrid();
  if (tab === "tOverzicht") tekenOverzicht();
  if (tab === "tLeerlingen") tekenLeerlingen();
  if (!$("aModaal").hidden) tekenModaal();
}

// ------------------------------ GRID ----------------------------------
$("groep").addEventListener("click", e => {
  const b = e.target.closest("button[data-g]"); if (!b) return;
  groep = Number(b.dataset.g);
  [...$("groep").children].forEach(x => x.classList.toggle("actief", x === b));
  tekenGrid();
});
function tekenGrid() {
  $("toetsGrid").hidden = false; $("toetsDetail").hidden = true;
  const g = $("grid"); g.innerHTML = "";
  const ids = alleToetsIds(data).filter(id => splitsId(id).groep === groep);
  ids.forEach(id => {
    const t = haalToets(data, id), i = instVan(id), w = werkVan(id);
    const k = el("button", "lk-toets"); k.type = "button";
    k.appendChild(el("div", "t", t.naam));
    const r = el("div", "rij"); r.style.gap = "6px"; r.style.marginTop = "6px";
    r.appendChild(el("span", "pil" + (i.open ? " open" : ""), i.open ? "● open" : "dicht"));
    if (w.length) r.appendChild(el("span", "pil", `${w.length} ingeleverd`));
    k.appendChild(r);
    k.addEventListener("click", () => { huidig = id; tekenDetail(); window.scrollTo(0, 0); });
    g.appendChild(k);
  });
  const open = Object.entries(inst).filter(([, v]) => v.open).map(([id]) => toetsNaam(data, id));
  $("openTelling").textContent = open.length ? "Open: " + open.join(", ") : "Er staat nu geen toets open.";
}
$("terug").addEventListener("click", () => { huidig = null; tekenGrid(); });

// ------------------------------ DETAIL --------------------------------
$("kaartSoort").addEventListener("click", e => {
  const b = e.target.closest("button[data-s]"); if (!b) return;
  kaartSoort = b.dataset.s;
  [...$("kaartSoort").children].forEach(x => x.classList.toggle("actief", x === b));
  tekenDetail();
});

function tekenDetail() {
  $("toetsGrid").hidden = true; $("toetsDetail").hidden = false;
  const id = huidig, t = haalToets(data, id), i = instVan(id), w = werkVan(id);
  $("dTitel").textContent = t.naam;
  $("dGroep").textContent = "Groep " + t.groep;
  $("dGroep").className = "groep-label" + (t.groep === 6 ? " g6" : "");
  $("dOpen").checked = !!i.open;
  $("dOpenTekst").textContent = i.open ? "Toets staat open" : "Toets is dicht";
  $("dTerug").value = i.terugkoppeling;
  $("dSoepel").checked = i.soepel !== false;

  // kaart (alleen tekenen als hij verandert)
  const sleutel = id + "|" + kaartSoort + "|" + (i.uit || []).join(",");
  if ($("dKaart").dataset.sleutel !== sleutel) {
    const zichtbaar = { ...t, categorieen: t.categorieen.map(c => ({ ...c, items: c.items.filter(x => !(i.uit || []).includes(x.id)) })) };
    tekenKaart($("dKaart"), zichtbaar, { soort: kaartSoort });
    $("dKaart").dataset.sleutel = sleutel;
  }

  // vragen aan/uit
  const box = $("dItems"); box.innerHTML = "";
  const vast = w.length > 0;
  t.categorieen.forEach(c => c.items.forEach(item => {
    const l = el("label");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = !(i.uit || []).includes(item.id); cb.disabled = vast;
    cb.addEventListener("change", async () => {
      const uit = new Set(instVan(id).uit || []);
      cb.checked ? uit.delete(item.id) : uit.add(item.id);
      try { await bewaarInstelling(klas, id, { uit: [...uit] }); } catch (e) { toonFout(e); }
    });
    l.append(cb, el("b", "", item.label), document.createTextNode(item.antwoord));
    box.appendChild(l);
  }));

  // resultaten
  const tabel = $("dTabel"); tabel.innerHTML = "";
  if (!w.length) {
    tabel.appendChild(el("tr")).appendChild(el("td", "uitleg", i.open ? "Nog niemand heeft ingeleverd." : "Nog geen resultaten. Zet de toets open als de klas begint."));
  } else {
    const hr = el("tr");
    ["Naam", "Goed", "Cijfer", "Ingeleverd", "Tijd", ""].forEach((h, k) => hr.appendChild(el("th", k >= 1 && k <= 2 ? "rechts" : "", h)));
    tabel.appendChild(hr);
    const rijen = w.map(x => ({ w: x, n: nakijken(t, x, i) })).sort((a, b) => a.w.leerling.localeCompare(b.w.leerling, "nl"));
    modaalLijst = rijen.map(r => r.w.id);
    rijen.forEach(({ w: x, n }) => {
      const c = cijfer(n.score, n.totaal);
      const tr = el("tr", "klik");
      tr.appendChild(el("td", "", x.leerling));
      tr.appendChild(el("td", "rechts", `${n.score}/${n.totaal}`));
      tr.appendChild(el("td", "rechts c " + cKlasse(c), cijferTekst(c)));
      tr.appendChild(el("td", "uitleg", tijd(x.ingeleverd)));
      const duur = x.ingeleverd && x.gestart ? Math.max(1, Math.round((x.ingeleverd - x.gestart) / 60000)) : null;
      tr.appendChild(el("td", "uitleg", duur ? `${duur} min` : ""));
      const td = el("td");
      if (x.weg) { const s = el("span", "tag bijna", `⚠ ${x.weg}× weg`); s.title = `Tijdens de toets ${x.weg}× naar een ander tabblad/scherm, samen ${x.wegSec || 0} sec.`; td.appendChild(s); }
      const bijna = n.regels.filter(r => r.status === "bijna" && !r.gecorrigeerd).length;
      if (bijna) td.appendChild(el("span", "tag", `${bijna} bijna`));
      if (Object.keys(x.correcties || {}).length) td.appendChild(el("span", "tag", "✎ aangepast"));
      tr.appendChild(td);
      tr.addEventListener("click", () => openModaal(x.id, modaalLijst));
      tabel.appendChild(tr);
    });
    const scores = rijen.map(r => cijfer(r.n.score, r.n.totaal));
    const gem = scores.reduce((a, b) => a + b, 0) / scores.length;
    const tf = el("tr"); tf.appendChild(el("td", "uitleg", "Gemiddeld")); tf.appendChild(el("td"));
    tf.appendChild(el("td", "rechts c", cijferTekst(Math.round(gem * 10) / 10))); tabel.appendChild(tf);
  }
  const gedaan = new Set(w.map(x => x.acct));
  const nog = accounts.filter(a => !gedaan.has(a.acct)).map(a => a.naam).sort((a, b) => a.localeCompare(b, "nl"));
  $("dNogNiet").textContent = accounts.length ? (nog.length ? `Nog niet ingeleverd (${nog.length}): ${nog.join(", ")}` : "Iedereen met een login heeft ingeleverd.") : "";
}

$("dOpen").addEventListener("change", async e => {
  try { await bewaarInstelling(klas, huidig, { open: e.target.checked, ...(inst[huidig] ? {} : { terugkoppeling: "score", soepel: true, uit: [] }) }); }
  catch (er) { e.target.checked = !e.target.checked; toonFout(er); }
});
$("dTerug").addEventListener("change", async e => { try { await bewaarInstelling(klas, huidig, { terugkoppeling: e.target.value }); } catch (er) { toonFout(er); } });
$("dSoepel").addEventListener("change", async e => { try { await bewaarInstelling(klas, huidig, { soepel: e.target.checked }); } catch (er) { toonFout(er); } });

// ------------------------- ANTWOORDEN (modaal) -------------------------
function openModaal(id, lijst) {
  modaalLijst = lijst || [id]; modaalIdx = Math.max(0, modaalLijst.indexOf(id));
  $("aModaal").hidden = false;
  tekenModaal();
}
function tekenModaal() {
  const id = modaalLijst[modaalIdx];
  const x = werk.find(w => w.id === id);
  if (!x) { $("aModaal").hidden = true; return; }
  const t = haalToets(data, x.toets), i = instVan(x.toets);
  const n = nakijken(t, x, i), c = cijfer(n.score, n.totaal);
  $("aTitel").textContent = `${x.leerling} · ${t.naam} groep ${t.groep}`;
  $("aInfo").textContent = `${n.score} van ${n.totaal} goed · cijfer ${cijferTekst(c)} · ingeleverd ${tijd(x.ingeleverd)}` +
    (x.weg ? ` · ⚠ ${x.weg}× weggeklikt (${x.wegSec || 0} sec)` : "");
  const tab = $("aTabel"); tab.innerHTML = "";
  const hr = el("tr"); ["", "Antwoord leerling", "Goed antwoord", ""].forEach(h => hr.appendChild(el("th", "", h))); tab.appendChild(hr);
  n.regels.forEach(r => {
    const tr = el("tr", "antw-regel " + (r.goed ? "goed" : "fout"));
    tr.appendChild(el("td", "", `${CATEGORIE[r.item.cat] ? CATEGORIE[r.item.cat][0] : ""} ${r.item.label}`));
    const g = el("td", "", r.gegeven || "—"); if (!r.gegeven) g.className = "uitleg";
    if (r.status === "bijna") g.appendChild(el("span", "tag bijna", "bijna"));
    tr.appendChild(g);
    tr.appendChild(el("td", "uitleg", r.item.antwoord));
    const s = el("td", "status", (r.goed ? "✓ goed" : "✗ fout") + (r.gecorrigeerd ? " ✎" : ""));
    s.title = "Klik om om te zetten";
    s.addEventListener("click", async () => {
      const corr = { ...(x.correcties || {}) };
      const nieuw = !r.goed;
      if (nieuw === r.auto) delete corr[r.item.id]; else corr[r.item.id] = nieuw;
      try { await bewaarCorrecties(klas, x.id, corr); } catch (e) { toonFout(e); }
    });
    tr.appendChild(s);
    tab.appendChild(tr);
  });
  $("aVorige").disabled = modaalIdx === 0;
  $("aVolgende").disabled = modaalIdx >= modaalLijst.length - 1;
  $("aWis").dataset.zeker = ""; $("aWis").textContent = "Wis poging (opnieuw laten maken)";
}
$("aSluit").addEventListener("click", () => $("aModaal").hidden = true);
$("aModaal").addEventListener("click", e => { if (e.target === $("aModaal")) $("aModaal").hidden = true; });
$("aVorige").addEventListener("click", () => { if (modaalIdx > 0) { modaalIdx--; tekenModaal(); } });
$("aVolgende").addEventListener("click", () => { if (modaalIdx < modaalLijst.length - 1) { modaalIdx++; tekenModaal(); } });
$("aWis").addEventListener("click", async () => {
  const b = $("aWis");
  if (b.dataset.zeker !== "1") { b.dataset.zeker = "1"; b.textContent = "Zeker weten? Klik nog een keer"; return; }
  const id = modaalLijst[modaalIdx];
  try { await wisTopoWerk(klas, id); $("aModaal").hidden = true; } catch (e) { toonFout(e, "Wissen"); }
});

// ------------------------------ EXPORT --------------------------------
function download(naam, rijen) {
  const csv = "﻿" + rijen.map(r => r.map(v => {
    const s = v == null ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(";")).join("\r\n");
  const a = el("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = naam; document.body.appendChild(a); a.click(); a.remove();
}
$("dExport").addEventListener("click", () => {
  const t = haalToets(data, huidig), i = instVan(huidig);
  const items = t.categorieen.flatMap(c => c.items).filter(x => !(i.uit || []).includes(x.id));
  const kop = ["Naam", "Goed", "Totaal", "Cijfer", "Ingeleverd", ...items.map(x => `${x.label} ${x.antwoord}`)];
  const rijen = werkVan(huidig).sort((a, b) => a.leerling.localeCompare(b.leerling, "nl")).map(x => {
    const n = nakijken(t, x, i), per = new Map(n.regels.map(r => [r.item.id, r]));
    return [x.leerling, n.score, n.totaal, cijferTekst(cijfer(n.score, n.totaal)), tijd(x.ingeleverd),
      ...items.map(it => { const r = per.get(it.id); return r ? `${r.goed ? "✓" : "✗"} ${r.gegeven}` : ""; })];
  });
  download(`topo-${huidig}-${klas}.csv`, [kop, ...rijen]);
});

// ----------------------------- OVERZICHT ------------------------------
function matrix() {
  const ids = alleToetsIds(data).filter(id => werkVan(id).length);
  const namen = new Map();
  accounts.forEach(a => namen.set(a.acct, a.naam));
  werk.forEach(w => { if (!namen.has(w.acct)) namen.set(w.acct, w.leerling); });
  const lijst = [...namen.entries()].sort((a, b) => a[1].localeCompare(b[1], "nl"));
  return { ids, lijst };
}
function tekenOverzicht() {
  const { ids, lijst } = matrix();
  const tab = $("oTabel"); tab.innerHTML = "";
  if (!ids.length) { tab.appendChild(el("tr")).appendChild(el("td", "uitleg", "Nog geen ingeleverde toetsen.")); return; }
  const hr = el("tr"); hr.appendChild(el("th", "", "Naam"));
  ids.forEach(id => { const p = splitsId(id); hr.appendChild(el("th", "", `${data[p.slug].naam} ${p.groep}`)); });
  tab.appendChild(hr);
  lijst.forEach(([acct, naam]) => {
    const tr = el("tr"); tr.appendChild(el("td", "", naam));
    ids.forEach(id => {
      const x = werk.find(w => w.toets === id && w.acct === acct);
      if (!x) { tr.appendChild(el("td", "uitleg", "·")); return; }
      const n = nakijken(haalToets(data, id), x, instVan(id)), c = cijfer(n.score, n.totaal);
      const td = el("td", "c " + cKlasse(c), cijferTekst(c)); td.title = `${n.score}/${n.totaal}`; td.style.cursor = "pointer";
      td.addEventListener("click", () => openModaal(x.id, [x.id]));
      tr.appendChild(td);
    });
    tab.appendChild(tr);
  });
}
$("oExport").addEventListener("click", () => {
  const { ids, lijst } = matrix();
  const kop = ["Naam", ...ids.map(id => toetsNaam(data, id))];
  const rijen = lijst.map(([acct, naam]) => [naam, ...ids.map(id => {
    const x = werk.find(w => w.toets === id && w.acct === acct);
    if (!x) return "";
    const n = nakijken(haalToets(data, id), x, instVan(id));
    return cijferTekst(cijfer(n.score, n.totaal));
  })]);
  download(`topo-overzicht-${klas}.csv`, [kop, ...rijen]);
});

// ----------------------------- LEERLINGEN -----------------------------
function tekenLeerlingen() {
  const tab = $("lTabel"); tab.innerHTML = "";
  if (!accounts.length) { tab.appendChild(el("tr")).appendChild(el("td", "uitleg", "Nog niemand heeft een login gemaakt.")); return; }
  const hr = el("tr"); ["Naam", "Code", "Topotoetsen gemaakt", ""].forEach(h => hr.appendChild(el("th", "", h))); tab.appendChild(hr);
  [...accounts].sort((a, b) => a.naam.localeCompare(b.naam, "nl")).forEach(a => {
    const tr = el("tr");
    tr.appendChild(el("td", "", a.naam));
    tr.appendChild(el("td", "c", a.pin));
    tr.appendChild(el("td", "", String(werk.filter(w => w.acct === a.acct).length)));
    const td = el("td"), b = el("button", "knop grijs klein", "Verwijder");
    b.addEventListener("click", async () => {
      if (b.dataset.zeker !== "1") { b.dataset.zeker = "1"; b.textContent = "Zeker? Ook plus-werk gaat weg"; b.className = "knop rood klein"; return; }
      b.disabled = true;
      try { await verwijderAccount(klas, a.acct, a.naamKey); } catch (e) { toonFout(e, "Verwijderen"); b.disabled = false; }
    });
    td.appendChild(b); tr.appendChild(td); tab.appendChild(tr);
  });
}

// ----------------------------- NIEUWE KLAS ----------------------------
const nieuweCode = () => "linde-" + Array.from({ length: 4 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join("");
$("nieuweKlasKnop").addEventListener("click", () => {
  $("kNaam").value = ""; $("kCode").value = nieuweCode(); $("kMelding").textContent = "";
  $("kModaal").hidden = false; $("kNaam").focus();
});
$("kAnnuleer").addEventListener("click", () => $("kModaal").hidden = true);
$("kOpslaan").addEventListener("click", async () => {
  const naam = $("kNaam").value.trim(), code = $("kCode").value.trim().toLowerCase();
  if (!naam) return $("kMelding").textContent = "Geef de klas een naam.";
  if (!/^[a-z0-9-]{4,30}$/.test(code)) return $("kMelding").textContent = "Klascode: 4–30 tekens, alleen kleine letters, cijfers en -.";
  try { await nieuweKlas(code, naam); $("kModaal").hidden = true; await laadKlassen(code); }
  catch (e) { $("kMelding").textContent = e.message === "bestaat" ? "Deze klascode bestaat al." : "Aanmaken lukte niet (" + (e.code || e.message) + ")."; }
});
