// =====================================================================
//  Topo Toets · stap-voor-stapweergave (vooral voor telefoons)
//  Eén vraag tegelijk: de kaart zoomt naar de pin, het invulveld staat
//  vast onderaan (boven het toetsenbord). De gewone vragenlijst blijft
//  de bron: dit is alleen een andere manier om dezelfde velden te vullen.
// =====================================================================
import { el } from "./topo.js?v=4";

const LS = "topo-weergave";
const CAT = { steden: "Plaats", wateren: "Water", gebieden: "Gebied", provincies: "Provincie" };

export const klein = () => matchMedia("(max-width: 760px), (max-height: 520px)").matches;
export function stapAan() {
  let v = null; try { v = localStorage.getItem(LS); } catch (e) {}
  return v ? v === "stap" : klein();
}
export function zetWeergave(stap) { try { localStorage.setItem(LS, stap ? "stap" : "lijst"); } catch (e) {} }

// cfg: { titel, groep, kaartHouder, form, pins, items, acties(), scoreTekst(), onTerug(), onLijst(), leerkaart, startId }
export function startStap(cfg) {
  const { kaartHouder, form, pins, items } = cfg;
  const wrap = kaartHouder.querySelector(".kaart-wrap");
  const img = wrap.querySelector("img");
  const blindSrc = img.src;
  const invoerVan = id => form.querySelector(`input[data-id="${id}"]`);
  const rijVan = id => { const i = invoerVan(id); return i && i.closest(".vraag"); };

  // ---------- opbouw ----------
  const root = el("div", "stap");
  const kop = el("div", "stap-kop");
  const terug = knop("stap-knop", "←", "Terug");
  const titel = el("div", "stap-titel");
  titel.append(el("b", "", cfg.titel), el("span", "groep-label" + (cfg.groep === 6 ? " g6" : ""), "Gr " + cfg.groep));
  const teller = el("div", "stap-teller");
  const lkKnop = cfg.leerkaart ? knop("stap-knop", "👀", "Leerkaart met namen") : null;
  const menuKnop = knop("stap-knop stap-menu", "☰", "Overzicht van alle vragen");
  kop.append(terug, titel, teller); if (lkKnop) kop.append(lkKnop); kop.append(menuKnop);

  const vp = el("div", "stap-kaart");
  vp.appendChild(wrap);
  const zoomBox = el("div", "stap-zoom");
  const zIn = knop("", "+", "Inzoomen"), zUit = knop("", "−", "Uitzoomen"), zHeel = knop("", "⤢", "Hele kaart");
  zoomBox.append(zIn, zUit, zHeel);
  vp.appendChild(zoomBox);

  const paneel = el("div", "stap-paneel");
  const info = el("div", "stap-info");
  const nr = el("span", "nr"), cat = el("span", "stap-cat"), status = el("span", "stap-status");
  info.append(nr, cat, status);
  const rij = el("div", "stap-invoer");
  const vorige = knop("stap-pijl", "◀", "Vorige vraag");
  const veld = el("input");
  veld.type = "text"; veld.id = "stapVeld";
  [["autocomplete", "off"], ["autocorrect", "off"], ["autocapitalize", "off"], ["spellcheck", "false"], ["enterkeyhint", "next"]]
    .forEach(([a, b]) => veld.setAttribute(a, b));
  const volgende = knop("stap-pijl", "▶", "Volgende vraag");
  rij.append(vorige, veld, volgende);
  paneel.append(info, rij);

  const over = el("div", "stap-overzicht"); over.hidden = true;
  const overDoos = el("div", "doos");
  over.appendChild(overDoos);

  root.append(kop, vp, paneel, over);
  document.body.appendChild(root);
  document.documentElement.classList.add("stap-open");

  // ---------- kaart: zoomen en schuiven ----------
  let cw = 0, ch = 0, baseW = 0, baseH = 0, s = 1, tx = 0, ty = 0, minS = 1, cur = cfg.startId || items[0].id;
  const doelS = () => Math.min(3, Math.max(1, 820 / (cw || 400)));

  function zet(ns, ntx, nty, anim) {
    s = Math.min(6, Math.max(minS, ns));
    const w = baseW * s, h = baseH * s;
    tx = w <= cw ? (cw - w) / 2 : Math.min(0, Math.max(cw - w, ntx));
    ty = h <= ch ? (ch - h) / 2 : Math.min(0, Math.max(ch - h, nty));
    wrap.style.transition = anim ? "transform .35s ease" : "none";
    wrap.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    wrap.style.setProperty("--ps", (Math.min(1, 0.62 + 0.2 * s) / s).toFixed(3));
  }
  function centreer(id, anim, zoomIn = true) {
    const it = items.find(i => i.id === id); if (!it) return;
    const ns = zoomIn ? Math.max(s, doelS()) : s;
    zet(ns, cw / 2 - it.x * baseW * ns, ch / 2 - it.y * baseH * ns, anim);
  }
  function layout() {
    cw = vp.clientWidth; ch = vp.clientHeight;
    root.classList.toggle("laag", ch < 340);
    if (!img.naturalWidth || !cw || !ch) return;
    const ratio = img.naturalWidth / img.naturalHeight;
    baseW = cw; baseH = cw / ratio;
    wrap.style.width = baseW + "px"; wrap.style.height = baseH + "px";
    minS = Math.min(1, ch / baseH);
    centreer(cur, false, false);
  }
  if (!img.complete) img.addEventListener("load", () => { layout(); centreer(cur, false); }, { once: true });

  // vingers: één vinger schuift, twee vingers zoomen
  const ptrs = new Map();
  let gebaar = null, geschoven = false;
  vp.addEventListener("pointerdown", e => {
    if (e.target.closest(".stap-zoom")) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    geschoven = false;
    begin();
  });
  function begin() {
    const p = [...ptrs.values()];
    const r = vp.getBoundingClientRect();
    if (p.length === 1) gebaar = { soort: "schuif", x0: p[0].x, y0: p[0].y, tx0: tx, ty0: ty };
    else if (p.length >= 2) {
      const mx = (p[0].x + p[1].x) / 2 - r.left, my = (p[0].y + p[1].y) / 2 - r.top;
      gebaar = { soort: "knijp", d0: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, s0: s,
        kx: (mx - tx) / s, ky: (my - ty) / s };
    }
  }
  const beweeg = e => {
    if (!ptrs.has(e.pointerId) || !gebaar) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...ptrs.values()];
    if (gebaar.soort === "schuif" && p.length === 1) {
      const dx = p[0].x - gebaar.x0, dy = p[0].y - gebaar.y0;
      if (Math.hypot(dx, dy) > 6) geschoven = true;
      if (geschoven) zet(s, gebaar.tx0 + dx, gebaar.ty0 + dy, false);
    } else if (gebaar.soort === "knijp" && p.length >= 2) {
      geschoven = true;
      const r = vp.getBoundingClientRect();
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const mx = (p[0].x + p[1].x) / 2 - r.left, my = (p[0].y + p[1].y) / 2 - r.top;
      const ns = Math.min(6, Math.max(minS, gebaar.s0 * d / gebaar.d0));
      zet(ns, mx - gebaar.kx * ns, my - gebaar.ky * ns, false);
    }
  };
  const los = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size) begin(); else gebaar = null;
  };
  window.addEventListener("pointermove", beweeg);
  window.addEventListener("pointerup", los);
  window.addEventListener("pointercancel", los);
  vp.addEventListener("wheel", e => {
    e.preventDefault();
    const r = vp.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const ns = Math.min(6, Math.max(minS, s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    zet(ns, mx - (mx - tx) / s * ns, my - (my - ty) / s * ns, false);
  }, { passive: false });
  // tik op een pin = naar die vraag (en niet de lijst-actie van de pagina)
  vp.addEventListener("click", e => {
    const p = e.target.closest(".pin");
    if (!p) return;
    e.stopPropagation(); e.preventDefault();
    if (geschoven) return;
    ga(p.dataset.id, true);
  }, true);
  const zoomRond = f => { const ns = Math.min(6, Math.max(minS, s * f)); zet(ns, cw / 2 - (cw / 2 - tx) / s * ns, ch / 2 - (ch / 2 - ty) / s * ns, true); };
  zIn.addEventListener("click", () => zoomRond(1.5));
  zUit.addEventListener("click", () => zoomRond(1 / 1.5));
  zHeel.addEventListener("click", () => zet(minS, 0, 0, true));

  // ---------- schermhoogte volgen (toetsenbord!) ----------
  const vv = window.visualViewport;
  let raf = 0;
  function pas() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (vv) { root.style.height = vv.height + "px"; root.style.top = vv.offsetTop + "px"; }
      else root.style.height = window.innerHeight + "px";
      layout();
    });
  }
  vv && vv.addEventListener("resize", pas);
  vv && vv.addEventListener("scroll", pas);
  window.addEventListener("resize", pas);

  // ---------- vragen ----------
  function ververs() {
    const rij = rijVan(cur), inp = invoerVan(cur);
    const it = items.find(i => i.id === cur);
    const idx = items.indexOf(it);
    nr.className = "nr " + it.cat; nr.textContent = it.label;
    cat.textContent = `${CAT[it.cat] || ""} · vraag ${idx + 1} van ${items.length}`;
    veld.value = inp ? inp.value : "";
    veld.readOnly = !inp || inp.readOnly;
    const st = rij ? ["goed", "bijna", "fout"].find(k => rij.classList.contains(k)) : null;
    veld.className = st || "";
    const juist = rij && rij.querySelector(".juist");
    status.textContent = st === "goed" ? "✓ goed" : juist ? juist.textContent : "";
    status.className = "stap-status " + (st || "");
    pins.forEach((p, k) => p.classList.toggle("actief", k === cur));
    const ingevuld = items.filter(i => { const x = invoerVan(i.id); return x && x.value.trim(); }).length;
    teller.textContent = `${ingevuld}/${items.length}`;
    teller.title = `${ingevuld} van de ${items.length} ingevuld`;
    vorige.disabled = idx === 0;
    const laatste = idx === items.length - 1;
    volgende.textContent = laatste ? "Klaar" : "▶";
    volgende.classList.toggle("klaar", laatste);
    veld.setAttribute("enterkeyhint", laatste ? "done" : "next");
    if (!over.hidden) tekenOverzicht();
  }
  function ga(id, focus) {
    if (!items.some(i => i.id === id)) return;
    cur = id;
    ververs();
    centreer(id, true);
    if (focus && !veld.readOnly) veld.focus({ preventScroll: true });
  }
  function stap(d) {
    const idx = items.findIndex(i => i.id === cur) + d;
    if (idx >= items.length) { veld.blur(); toonOverzicht(); return; }
    if (idx >= 0) ga(items[idx].id, document.activeElement === veld);
  }
  veld.addEventListener("input", () => {
    const inp = invoerVan(cur);
    if (!inp || inp.readOnly) return;
    inp.value = veld.value;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    const ingevuld = items.filter(i => { const x = invoerVan(i.id); return x && x.value.trim(); }).length;
    teller.textContent = `${ingevuld}/${items.length}`;
  });
  veld.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); stap(1); } });
  veld.addEventListener("focus", () => setTimeout(pas, 60));
  // knoppen mogen de focus niet stelen (anders klapt het toetsenbord dicht)
  [vorige, volgende].forEach(b => b.addEventListener("pointerdown", e => e.preventDefault()));
  vorige.addEventListener("click", () => stap(-1));
  volgende.addEventListener("click", () => stap(1));
  terug.addEventListener("click", () => cfg.onTerug && cfg.onTerug());
  menuKnop.addEventListener("click", () => { veld.blur(); over.hidden ? toonOverzicht() : (over.hidden = true); });

  // leerkaart (oefenen): zelfde kaart, zelfde zoom, maar met namen
  let lk = false;
  if (lkKnop) lkKnop.addEventListener("click", () => {
    lk = !lk;
    img.src = lk ? cfg.leerkaart : blindSrc;
    root.classList.toggle("leerkaart-aan", lk);
    lkKnop.classList.toggle("aan", lk);
  });

  // ---------- overzicht ----------
  function tekenOverzicht() {
    overDoos.innerHTML = "";
    const kopRij = el("div", "rij"); kopRij.style.justifyContent = "space-between";
    kopRij.append(el("h2", "", "Overzicht"));
    const sluitKnop = knop("knop grijs klein", "Verder ✕"); sluitKnop.addEventListener("click", () => over.hidden = true);
    kopRij.append(sluitKnop);
    overDoos.appendChild(kopRij);
    const sc = cfg.scoreTekst && cfg.scoreTekst();
    const ingevuld = items.filter(i => { const x = invoerVan(i.id); return x && x.value.trim(); }).length;
    overDoos.appendChild(el("p", "stap-score", sc || `${ingevuld} van de ${items.length} ingevuld. Tik op een nummer om ernaartoe te gaan.`));
    const chips = el("div", "stap-chips");
    items.forEach(i => {
      const x = invoerVan(i.id), r = rijVan(i.id);
      const c = knop("stap-chip " + i.cat, i.label);
      if (x && x.value.trim()) c.classList.add("ingevuld");
      ["goed", "bijna", "fout"].forEach(k => { if (r && r.classList.contains(k)) c.classList.add(k); });
      if (i.id === cur) c.classList.add("huidig");
      c.addEventListener("click", () => { over.hidden = true; ga(i.id, false); });
      chips.appendChild(c);
    });
    overDoos.appendChild(chips);
    const acties = el("div", "stap-acties");
    (cfg.acties ? cfg.acties() : []).forEach(a => {
      const b = knop("knop " + (a.klasse || ""), a.tekst);
      b.addEventListener("click", () => { over.hidden = true; a.actie(); });
      acties.appendChild(b);
    });
    overDoos.appendChild(acties);
    if (cfg.onLijst) {
      const l = knop("stap-link", "📋 Liever alle vragen onder elkaar");
      l.addEventListener("click", () => cfg.onLijst());
      overDoos.appendChild(l);
    }
  }
  function toonOverzicht() { tekenOverzicht(); over.hidden = false; }
  over.addEventListener("click", e => { if (e.target === over) over.hidden = true; });

  function sluit() {
    window.removeEventListener("pointermove", beweeg);
    window.removeEventListener("pointerup", los);
    window.removeEventListener("pointercancel", los);
    vv && vv.removeEventListener("resize", pas);
    vv && vv.removeEventListener("scroll", pas);
    window.removeEventListener("resize", pas);
    img.src = blindSrc;
    wrap.style.cssText = "";
    pins.forEach(p => p.classList.remove("actief"));
    kaartHouder.appendChild(wrap);
    root.remove();
    document.documentElement.classList.remove("stap-open");
  }

  pas();
  ververs();
  setTimeout(() => { layout(); centreer(cur, false); }, 30);
  return { ververs, ga, toonOverzicht, sluit, get huidig() { return cur; } };
}

function knop(cls, tekst, titel) {
  const b = el("button", cls, tekst);
  b.type = "button";
  if (titel) { b.title = titel; b.setAttribute("aria-label", titel); }
  return b;
}
