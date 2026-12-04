import { laadToetsen, haalToets, PROVINCIES, toetsId, splitsId, nakijken, tekenKaart, kaartUrl,
         alleItems, $, el } from "./topo.js?v=4";
import { startStap, stapAan, zetWeergave } from "./stap.js?v=4";

let data = null, groep = 5, toets = null, pins = null, stap = null;
function sluitStap() { if (stap) { stap.sluit(); stap = null; } }

function toonLijst() {
  sluitStap();
  $("sKies").hidden = false; $("sOefen").hidden = true;
  const lijst = $("lijst"); lijst.innerHTML = "";
  PROVINCIES.forEach(slug => {
    const id = toetsId(slug, groep);
    const t = haalToets(data, id);
    if (!t) return;
    const k = el("button", "toetskaart"); k.type = "button";
    const th = el("div", "thumb"); th.style.backgroundImage = `url('${kaartUrl(id)}')`;
    const info = el("div", "info");
    info.append(el("div", "titel", t.naam), el("div", "status", `${alleItems(t).length} vragen`));
    k.append(th, info);
    k.addEventListener("click", () => start(id));
    lijst.appendChild(k);
  });
  const url = new URL(location); url.searchParams.delete("t"); history.replaceState(null, "", url);
}

$("groep").addEventListener("click", e => {
  const b = e.target.closest("button[data-g]"); if (!b) return;
  groep = Number(b.dataset.g);
  [...$("groep").children].forEach(x => x.classList.toggle("actief", x === b));
  toonLijst();
});
$("terug").addEventListener("click", toonLijst);

function start(id) {
  sluitStap();
  toets = haalToets(data, id);
  if (!toets) return toonLijst();
  $("sKies").hidden = true; $("sOefen").hidden = false;
  $("titel").textContent = toets.naam;
  $("groepLabel").textContent = "Groep " + toets.groep;
  $("groepLabel").className = "groep-label" + (toets.groep === 6 ? " g6" : "");
  ({ pins } = tekenKaart($("kaart"), toets, { onPin: item => {
    const i = document.querySelector(`#vragen input[data-id="${item.id}"]`);
    if (i) { i.focus({ preventScroll: true }); i.scrollIntoView({ behavior: "smooth", block: "center" }); }
  } }));
  const form = $("vragen"); form.innerHTML = "";
  toets.categorieen.forEach(c => {
    const blok = el("div", "cat-blok");
    const t = el("div", "cat-titel"); t.append(el("span", "cat-stip " + c.key), document.createTextNode(c.titel));
    blok.appendChild(t);
    c.items.forEach(item => {
      const rij = el("div", "vraag"); rij.dataset.id = item.id;
      const nr = el("div", "nr " + c.key, item.label);
      const inp = el("input"); inp.type = "text"; inp.dataset.id = item.id;
      ["spellcheck", "autocorrect", "autocapitalize", "autocomplete"].forEach(a => inp.setAttribute(a, a === "spellcheck" ? "false" : "off"));
      nr.addEventListener("click", () => inp.focus());
      inp.addEventListener("focus", () => pins.forEach((p, k) => p.classList.toggle("actief", k === item.id)));
      inp.addEventListener("blur", () => pins.forEach(p => p.classList.remove("actief")));
      inp.addEventListener("keydown", e => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        const alle = [...form.querySelectorAll("input:not([readonly])")];
        const v = alle[alle.indexOf(inp) + 1]; if (v) v.focus(); else $("nakijkKnop").focus();
      });
      rij.append(nr, inp);
      blok.appendChild(rij);
    });
    form.appendChild(blok);
  });
  $("scoreBalk").hidden = true; $("foutKnop").hidden = true;
  const url = new URL(location); url.searchParams.set("t", id); history.replaceState(null, "", url);
  window.scrollTo(0, 0);
  if (stapAan()) openStap();
}

function openStap() {
  if (!toets || $("sOefen").hidden) return;
  sluitStap();
  const items = alleItems(toets);
  stap = startStap({
    titel: toets.naam, groep: toets.groep, kaartHouder: $("kaart"), form: $("vragen"), pins, items,
    leerkaart: kaartUrl(toets.id, "label"),
    onTerug: toonLijst,
    onLijst: () => { zetWeergave(false); sluitStap(); },
    scoreTekst: () => $("scoreBalk").hidden ? null : $("scoreBalk").textContent,
    acties: () => {
      const a = [{ tekst: "Nakijken", klasse: "groen groot", actie: () => { $("nakijkKnop").click(); stap.ververs(); stap.toonOverzicht(); } }];
      if (!$("foutKnop").hidden) a.push({ tekst: "Foute opnieuw", actie: () => {
        $("foutKnop").click();
        const leeg = items.find(i => { const x = document.querySelector(`#vragen input[data-id="${i.id}"]`); return x && !x.readOnly; });
        if (leeg) stap.ga(leeg.id, false); else stap.ververs();
      } });
      a.push({ tekst: "Alles opnieuw", klasse: "grijs", actie: () => start(toets.id) });
      return a;
    }
  });
}
$("weergaveKnop").addEventListener("click", () => { zetWeergave(true); openStap(); });

$("nakijkKnop").addEventListener("click", () => {
  const antwoorden = {};
  document.querySelectorAll("#vragen input").forEach(i => antwoorden[i.dataset.id] = i.value);
  const n = nakijken(toets, { antwoorden }, { soepel: false });
  n.regels.forEach(r => {
    const rij = document.querySelector(`.vraag[data-id="${r.item.id}"]`);
    rij.classList.remove("goed", "fout", "bijna");
    rij.querySelectorAll(".juist").forEach(x => x.remove());
    const p = pins.get(r.item.id); p.classList.remove("goed", "fout");
    if (r.status === "goed") { rij.classList.add("goed"); p.classList.add("goed"); rij.querySelector("input").readOnly = true; }
    else {
      rij.classList.add(r.status === "bijna" ? "bijna" : "fout"); p.classList.add("fout");
      rij.appendChild(el("div", "juist", r.status === "bijna" ? `Bijna! Het is: ${r.item.antwoord}` : `Het is: ${r.item.antwoord}`));
    }
  });
  const sb = $("scoreBalk"); sb.hidden = false; sb.innerHTML = "";
  const pct = n.totaal ? n.score / n.totaal : 0;
  sb.append(el("b", "", `${n.score} van de ${n.totaal} goed ${pct === 1 ? "🏆 Alles goed!" : pct >= .8 ? "👍" : "💪 Blijf oefenen!"}`));
  $("foutKnop").hidden = pct === 1;
  if (!stap) sb.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

$("foutKnop").addEventListener("click", () => {
  document.querySelectorAll(".vraag.fout, .vraag.bijna").forEach(rij => {
    rij.classList.remove("fout", "bijna"); rij.querySelectorAll(".juist").forEach(x => x.remove());
    const i = rij.querySelector("input"); i.value = ""; pins.get(i.dataset.id).classList.remove("fout");
  });
  $("foutKnop").hidden = true; $("scoreBalk").hidden = true;
  const eerste = document.querySelector("#vragen input:not([readonly])"); if (eerste && !stap) eerste.focus();
});
$("opnieuwKnop").addEventListener("click", () => start(toets.id));

$("leerkaartKnop").addEventListener("click", () => {
  $("lkImg").src = kaartUrl(toets.id, "label");
  $("lkTitel").textContent = `Leerkaart ${toets.naam} · groep ${toets.groep}`;
  $("leerkaart").hidden = false;
});
$("lkSluit").addEventListener("click", () => $("leerkaart").hidden = true);
$("leerkaart").addEventListener("click", e => { if (e.target === $("leerkaart")) $("leerkaart").hidden = true; });

(async () => {
  data = await laadToetsen();
  const t = new URLSearchParams(location.search).get("t");
  const p = splitsId(t);
  if (p) {
    groep = p.groep;
    [...$("groep").children].forEach(x => x.classList.toggle("actief", Number(x.dataset.g) === groep));
    start(t);
  } else toonLijst();
})();
