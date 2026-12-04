import { DEMO, haalKlas, registreer, login, geldigePin, openToetsen, haalToetsInstelling,
         haalMijnWerk, leverIn } from "./firebase.js?v=4";
import { laadToetsen, haalToets, filterToets, alleItems, nakijken, cijfer, cijferTekst,
         tekenKaart, kaartUrl, splitsId, $, el } from "./topo.js?v=4";
import { startStap, stapAan, zetWeergave } from "./stap.js?v=4";

const SK = "topo-sessie";
let data = null;
let sessie = null;          // { klas, acct, naam }
let nieuw = false;
let huidig = null;          // { toets, inst, pins, modus: 'maken'|'uitslag', werk }
let concept = null;         // { antwoorden, gestart, weg, wegSec }
let wegSinds = null;
let stap = null;            // stap-voor-stapweergave (telefoon)

if (DEMO) {
  $("demoBand").hidden = false;
  document.querySelectorAll("a[href$='.html']").forEach(a => a.href += "?demo=1");
}

function sluitStap() { if (stap) { stap.sluit(); stap = null; } }
function toon(id) {
  if (id !== "sToets") sluitStap();
  ["sLogin", "sKies", "sToets", "sKlaar"].forEach(s => $(s).hidden = s !== id);
  window.scrollTo(0, 0);
}

// ------------------------------- LOGIN -------------------------------
function zetNieuw(aan) {
  nieuw = aan;
  $("pin2Veld").hidden = !aan;
  $("nieuwUitleg").hidden = !aan;
  $("loginKnop").textContent = aan ? "Login maken" : "Inloggen";
  $("nieuwKnop").textContent = aan ? "Ik heb al een login" : "Ik heb nog geen login";
  $("loginMelding").textContent = "";
}
$("nieuwKnop").addEventListener("click", () => zetNieuw(!nieuw));

async function doeLogin() {
  const m = $("loginMelding"); m.textContent = "";
  const klas = $("klas").value.trim().toLowerCase();
  const naam = $("naam").value.trim();
  const pin = $("pin").value.trim();
  if (!klas) return m.textContent = "Vul de klascode in.";
  if (!naam) return m.textContent = "Vul je voornaam in.";
  if (!geldigePin(pin)) return m.textContent = "Je geheime code bestaat uit 4 cijfers.";
  if (nieuw && $("pin2").value.trim() !== pin) return m.textContent = "De twee codes zijn niet hetzelfde.";
  $("loginKnop").disabled = true;
  try {
    const k = await haalKlas(klas);
    if (!k) { m.textContent = "Deze klascode bestaat niet. Kijk nog eens goed."; return; }
    let r;
    if (nieuw) {
      try { r = await registreer(klas, naam, pin); }
      catch (e) {
        if (e.message === "naam-bezet") { m.textContent = "Deze naam bestaat al in je klas. Heb je al een login? Klik dan op 'Ik heb al een login'. Of zet de eerste letter van je achternaam erachter."; return; }
        throw e;
      }
    } else {
      r = await login(klas, naam, pin);
      if (!r) { m.textContent = "Naam of code klopt niet. Probeer het nog eens of vraag je juf of meester."; return; }
    }
    sessie = { klas, acct: r.acct, naam: r.naam };
    try { sessionStorage.setItem(SK, JSON.stringify(sessie)); localStorage.setItem("topo-klas", klas); } catch (e) {}
    await naarLijst();
  } catch (e) {
    console.error(e);
    m.textContent = "Er ging iets mis met de verbinding. Probeer het nog eens.";
  } finally { $("loginKnop").disabled = false; }
}
$("loginKnop").addEventListener("click", doeLogin);
["klas", "naam", "pin", "pin2"].forEach(id => $(id).addEventListener("keydown", e => { if (e.key === "Enter") doeLogin(); }));

$("uitlog").addEventListener("click", () => {
  try { sessionStorage.removeItem(SK); } catch (e) {}
  sessie = null; $("pin").value = ""; $("pin2").value = ""; $("naam").value = "";
  zetKop(); toon("sLogin");
});

function zetKop() {
  $("wie").textContent = sessie ? sessie.naam : "";
  $("uitlog").hidden = !sessie;
}

// ---------------------------- TOETS KIEZEN ---------------------------
async function naarLijst() {
  zetKop();
  $("hoi").textContent = `Hoi ${sessie.naam}!`;
  toon("sKies");
  const lijst = $("toetsLijst");
  lijst.innerHTML = "<p class='uitleg'>Even laden…</p>";
  let open = [];
  try { open = await openToetsen(sessie.klas); }
  catch (e) { console.error(e); lijst.innerHTML = "<p class='melding fout'>Laden lukt niet. Is er internet?</p>"; return; }
  open = open.filter(t => haalToets(data, t.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  lijst.innerHTML = "";
  $("geenToets").hidden = open.length > 0;
  for (const inst of open) {
    const toets = haalToets(data, inst.id);
    const kaart = el("button", "toetskaart");
    kaart.type = "button";
    const thumb = el("div", "thumb"); thumb.style.backgroundImage = `url('${kaartUrl(inst.id)}')`;
    const info = el("div", "info");
    info.appendChild(el("div", "titel", toets.naam));
    const gl = el("span", "groep-label" + (toets.groep === 6 ? " g6" : ""), "Groep " + toets.groep);
    info.appendChild(gl);
    const st = el("div", "status", `${alleItems(toets, inst.uit).length} vragen`);
    info.appendChild(st);
    kaart.append(thumb, info);
    lijst.appendChild(kaart);
    haalMijnWerk(sessie.klas, inst.id, sessie.acct).then(werk => {
      if (!werk) { kaart.addEventListener("click", () => startToets(inst)); return; }
      kaart.classList.add("klaar");
      st.className = "status ok";
      const t = inst.terugkoppeling || "score";
      if (t === "geen") st.textContent = "✓ Ingeleverd";
      else {
        const n = nakijken(toets, werk, inst);
        st.textContent = `✓ Ingeleverd · ${n.score} van de ${n.totaal} goed`;
      }
      if (t === "alles") { kaart.style.cursor = "pointer"; kaart.addEventListener("click", () => toonUitslag(inst, werk)); }
    }).catch(() => kaart.addEventListener("click", () => startToets(inst)));
  }
}
$("verversKnop").addEventListener("click", naarLijst);
$("naarLijst").addEventListener("click", naarLijst);
$("terug").addEventListener("click", () => { stopWegMeten(); naarLijst(); });

// ---------------------------- TOETS MAKEN ----------------------------
const conceptSleutel = id => `topo-concept|${sessie.klas}|${sessie.acct}|${id}`;
function bewaarConcept() {
  if (!huidig || huidig.modus !== "maken") return;
  try { localStorage.setItem(conceptSleutel(huidig.toets.id), JSON.stringify(concept)); } catch (e) {}
}

function startToets(inst) {
  const volledig = haalToets(data, inst.id);
  const toets = filterToets(volledig, inst.uit);
  try { concept = JSON.parse(localStorage.getItem(conceptSleutel(inst.id))); } catch (e) { concept = null; }
  if (!concept) concept = { antwoorden: {}, gestart: Date.now(), weg: 0, wegSec: 0 };
  huidig = { toets, volledig, inst, modus: "maken" };
  tekenToets();
  startWegMeten();
  toon("sToets");
  const eerste = $("vragen").querySelector("input");
  if (eerste && !stapAan()) setTimeout(() => eerste.focus({ preventScroll: true }), 50);
}

function toonUitslag(inst, werk) {
  const volledig = haalToets(data, inst.id);
  const toets = filterToets(volledig, inst.uit);
  huidig = { toets, volledig, inst, modus: "uitslag", werk };
  tekenToets();
  toon("sToets");
}

function tekenToets() {
  sluitStap();
  const { toets, modus } = huidig;
  $("toetsTitel").textContent = toets.naam;
  $("toetsGroep").textContent = "Groep " + toets.groep;
  $("toetsGroep").className = "groep-label" + (toets.groep === 6 ? " g6" : "");
  const { pins } = tekenKaart($("kaart"), toets, { onPin: item => {
    const inp = document.querySelector(`#vragen input[data-id="${item.id}"]`);
    if (inp) { inp.focus({ preventScroll: true }); inp.scrollIntoView({ behavior: "smooth", block: "center" }); }
  } });
  huidig.pins = pins;

  const form = $("vragen"); form.innerHTML = "";
  const uitslag = modus === "uitslag" ? nakijken(huidig.volledig, huidig.werk, huidig.inst) : null;
  const perId = new Map(uitslag ? uitslag.regels.map(r => [r.item.id, r]) : []);
  toets.categorieen.forEach(c => {
    const blok = el("div", "cat-blok");
    const t = el("div", "cat-titel"); t.append(el("span", "cat-stip " + c.key), document.createTextNode(c.titel));
    blok.appendChild(t);
    c.items.forEach(item => {
      const rij = el("div", "vraag");
      const nr = el("div", "nr " + c.key, item.label);
      nr.addEventListener("click", () => inp.focus());
      const inp = el("input");
      inp.type = "text"; inp.dataset.id = item.id;
      inp.setAttribute("spellcheck", "false"); inp.setAttribute("autocorrect", "off");
      inp.setAttribute("autocapitalize", "off"); inp.setAttribute("autocomplete", "off");
      inp.setAttribute("aria-label", `${c.titel} ${item.label}`);
      rij.append(nr, inp);
      if (modus === "maken") {
        inp.value = concept.antwoorden[item.id] || "";
        inp.addEventListener("focus", () => markeer(item.id));
        inp.addEventListener("blur", () => markeer(null));
        inp.addEventListener("input", () => { concept.antwoorden[item.id] = inp.value; bewaarConcept(); werkVoortgangBij(); });
        inp.addEventListener("keydown", e => {
          if (e.key === "Enter") {
            e.preventDefault();
            const alle = [...form.querySelectorAll("input")];
            const volgende = alle[alle.indexOf(inp) + 1];
            if (volgende) volgende.focus(); else $("inleverKnop").focus();
          }
        });
      } else {
        const r = perId.get(item.id);
        inp.value = r ? r.gegeven : "";
        inp.readOnly = true;
        const goed = r && r.goed;
        rij.classList.add(goed ? "goed" : "fout");
        const p = pins.get(item.id); if (p) p.classList.add(goed ? "goed" : "fout");
        if (!goed) rij.appendChild(el("div", "juist", "Goed antwoord: " + item.antwoord));
      }
      blok.appendChild(rij);
    });
    form.appendChild(blok);
  });

  $("actie").hidden = modus !== "maken";
  $("voortgang").hidden = modus !== "maken";
  $("uitslagKop").hidden = modus !== "uitslag";
  if (modus === "uitslag") {
    $("uitslagKop").innerHTML = "";
    $("uitslagKop").append(el("b", "", `Je had ${uitslag.score} van de ${uitslag.totaal} goed.`));
    $("uitslagKop").style.marginBottom = "12px";
  }
  werkVoortgangBij();
  if (stapAan()) setTimeout(openStap, 0);
}

function openStap() {
  if (!huidig || $("sToets").hidden) return;
  sluitStap();
  const items = alleItems(huidig.toets);
  const leeg = items.find(i => !((concept && concept.antwoorden[i.id]) || "").trim());
  stap = startStap({
    titel: huidig.toets.naam, groep: huidig.toets.groep,
    kaartHouder: $("kaart"), form: $("vragen"), pins: huidig.pins, items,
    startId: huidig.modus === "maken" && leeg ? leeg.id : items[0].id,
    onTerug: () => $("terug").click(),
    onLijst: () => { zetWeergave(false); sluitStap(); },
    acties: () => huidig.modus === "maken" ? [{ tekst: "Inleveren ✓", klasse: "groen groot", actie: () => $("inleverKnop").click() }] : [],
    scoreTekst: () => huidig.modus === "uitslag" ? $("uitslagKop").textContent : null
  });
}
$("weergaveKnop").addEventListener("click", () => { zetWeergave(true); openStap(); });

function markeer(id) {
  if (!huidig || !huidig.pins) return;
  huidig.pins.forEach((p, k) => p.classList.toggle("actief", k === id));
}

function werkVoortgangBij() {
  if (!huidig || huidig.modus !== "maken") return;
  const items = alleItems(huidig.toets);
  let n = 0;
  items.forEach(i => {
    const v = (concept.antwoorden[i.id] || "").trim();
    if (v) n++;
    const p = huidig.pins.get(i.id); if (p) p.classList.toggle("ingevuld", !!v);
  });
  $("vTekst").textContent = `${n} van de ${items.length} ingevuld`;
  $("vBalk").style.width = (items.length ? 100 * n / items.length : 0) + "%";
}

// ------------- weggeklikt? (tabblad gewisseld tijdens de toets) -------------
function opZicht() {
  if (!huidig || huidig.modus !== "maken") return;
  if (document.visibilityState === "hidden") { concept.weg++; wegSinds = Date.now(); }
  else if (wegSinds) { concept.wegSec += Math.round((Date.now() - wegSinds) / 1000); wegSinds = null; }
  bewaarConcept();
}
function startWegMeten() { document.addEventListener("visibilitychange", opZicht); }
function stopWegMeten() { document.removeEventListener("visibilitychange", opZicht); wegSinds = null; }

// ------------------------------ INLEVEREN ----------------------------
function vraag(titel, tekst) {
  return new Promise(res => {
    $("mTitel").textContent = titel; $("mTekst").textContent = tekst;
    $("modaal").hidden = false; $("mJa").focus();
    const klaar = v => { $("modaal").hidden = true; $("mJa").onclick = $("mNee").onclick = null; res(v); };
    $("mJa").onclick = () => klaar(true);
    $("mNee").onclick = () => klaar(false);
  });
}

$("inleverKnop").addEventListener("click", async () => {
  if (!huidig || huidig.modus !== "maken") return;
  const items = alleItems(huidig.toets);
  const leeg = items.filter(i => !(concept.antwoorden[i.id] || "").trim()).length;
  const ok = await vraag("Toets inleveren?",
    (leeg ? `Je hebt nog ${leeg} ${leeg === 1 ? "vraag" : "vragen"} niet ingevuld. ` : "Je hebt alles ingevuld. ") +
    "Na het inleveren kun je niets meer veranderen.");
  if (!ok) return;
  const knop = $("inleverKnop"); knop.disabled = true; knop.textContent = "Bezig…";
  const antwoorden = {};
  items.forEach(i => antwoorden[i.id] = (concept.antwoorden[i.id] || "").trim().slice(0, 60));
  const werk = { antwoorden };
  const n = nakijken(huidig.volledig, werk, huidig.inst);
  try {
    await leverIn(sessie.klas, huidig.toets.id, sessie.acct, {
      leerling: sessie.naam, antwoorden, score: n.score, totaal: n.totaal,
      gestart: concept.gestart || Date.now(), weg: concept.weg || 0, wegSec: concept.wegSec || 0
    });
    try { localStorage.removeItem(conceptSleutel(huidig.toets.id)); } catch (e) {}
    stopWegMeten();
    toonKlaar(n, werk);
  } catch (e) {
    console.error(e);
    if (e.message === "al-ingeleverd") {
      alertje("Deze toets heb je al ingeleverd.", naarLijst);
    } else if (e.message === "dicht") {
      alertje("De toets is gesloten door je juf of meester. Je antwoorden zijn bewaard op deze computer. Als de toets weer open is, kun je inleveren.");
    } else {
      alertje("Inleveren lukte niet. Controleer de internetverbinding en probeer het nog eens. Je antwoorden zijn bewaard.");
    }
  } finally { knop.disabled = false; knop.textContent = "Inleveren ✓"; }
});

function alertje(tekst, daarna) {
  $("mTitel").textContent = "Let op"; $("mTekst").textContent = tekst;
  $("mNee").hidden = true; $("mJa").textContent = "Oké";
  $("modaal").hidden = false;
  $("mJa").onclick = () => {
    $("modaal").hidden = true; $("mNee").hidden = false; $("mJa").textContent = "Ja, inleveren";
    if (daarna) { stopWegMeten(); daarna(); }
  };
}

function toonKlaar(n, werk) {
  const t = huidig.inst.terugkoppeling || "score";
  const box = $("klaarScore"); box.innerHTML = "";
  if (t === "geen") {
    $("klaarUitleg").textContent = "Je juf of meester kijkt je toets na.";
  } else {
    box.appendChild(el("div", "groot-cijfer", `${n.score} / ${n.totaal}`));
    box.appendChild(el("p", "", "vragen goed"));
    $("klaarUitleg").textContent = "Je juf of meester kijkt nog na, dus je score kan nog een beetje veranderen.";
  }
  $("bekijkUitslag").hidden = t !== "alles";
  const inst = huidig.inst;
  $("bekijkUitslag").onclick = () => toonUitslag(inst, werk);
  toon("sKlaar");
}

// -------------------------------- START -------------------------------
(async function start() {
  data = await laadToetsen();
  try { sessie = JSON.parse(sessionStorage.getItem(SK)); } catch (e) { sessie = null; }
  const params = new URLSearchParams(location.search);
  $("klas").value = params.get("klas") || (() => { try { return localStorage.getItem("topo-klas") || ""; } catch (e) { return ""; } })() || (DEMO ? "demo" : "");
  if (sessie && sessie.klas && sessie.acct) { naarLijst(); }
  else { zetKop(); toon("sLogin"); }
})();
