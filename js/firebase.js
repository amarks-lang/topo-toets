// =====================================================================
//  Topo Toets · koppeling met Firebase
//  Gebruikt hetzelfde Firebase-project als de plus-opdrachten, zodat
//  klascode en leerling-logins (naam + 4 cijfers) hetzelfde zijn.
//  Met ?demo=1 in de adresbalk draait alles alleen in deze browser.
// =====================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyD2FUMSdvKbaAdVuiBAIRZxXsdMSy7QQVk",
  authDomain: "plusopdrachten.firebaseapp.com",
  projectId: "plusopdrachten",
  storageBucket: "plusopdrachten.firebasestorage.app",
  messagingSenderId: "681793459434",
  appId: "1:681793459434:web:ed97b639b8f16f4a69b393"
};

// Leerkrachten die mogen nakijken. Zet hetzelfde adres in firestore.rules.
export const LEERKRACHTEN = ["a.marks@levwn.nl"];

// ---------------------------------------------------------------------
const demoParam = (() => { try { return new URLSearchParams(location.search).get("demo") === "1"; } catch (e) { return false; } })();
export const DEMO = demoParam || !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith("VUL");
const V = "10.12.2";
let fs, au, db, auth;

async function laadFirebase() {
  if (db) return;
  const appMod = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  au = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
  const app = appMod.initializeApp(firebaseConfig);
  db = fs.getFirestore(app);
  auth = au.getAuth(app);
}

// ------------------------------ HULP --------------------------------
export const naamSleutel = n => (n || "").toLowerCase().normalize("NFKC")
  .replace(/[^\p{L}\p{N} .'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 30);
export const netteNaam = n => { const s = (n || "").replace(/\s+/g, " ").trim().slice(0, 30); return s.charAt(0).toUpperCase() + s.slice(1); };
export const geldigePin = p => /^[0-9]{4}$/.test(p || "");

// Zelfde account-id als bij de plus-opdrachten: hash van klas + naam + code.
export async function accountId(klas, naam, pin) {
  const data = new TextEncoder().encode(`${klas}|${naamSleutel(naam)}|${pin}`);
  const h = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
export const werkId = (toets, acct) => `${toets}__${acct}`;

const ms = t => t && t.toMillis ? t.toMillis() : (t ?? null);
const netjes = (id, d) => d ? { id, ...d, ingeleverd: ms(d.ingeleverd), bijgewerkt: ms(d.bijgewerkt) } : null;

// ---------------------------- DEMO-opslag ----------------------------
const DK = "topo-demo-db1";
const luisteraars = new Set();
function dDb() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(DK)); } catch (e) {}
  if (!d) { d = { klassen: { demo: { naam: "Demoklas 5/6" } }, namen: {}, accounts: {}, werk: {}, toetsen: {}, topo: {} }; dSchrijf(d, true); }
  return d;
}
function dSchrijf(d, stil) {
  try { localStorage.setItem(DK, JSON.stringify(d)); } catch (e) {}
  if (!stil) luisteraars.forEach(f => f());
}
try { window.addEventListener("storage", e => { if (e.key === DK) luisteraars.forEach(f => f()); }); } catch (e) {}
const inKlas = (obj, klas) => Object.entries(obj).filter(([k]) => k.startsWith(klas + "/")).map(([k, v]) => [k.slice(klas.length + 1), v]);
function demoVolg(f) { luisteraars.add(f); f(); return () => luisteraars.delete(f); }

// ----------------------------- LEERLING ------------------------------
async function leerlingStart() {
  if (DEMO) return;
  await laadFirebase();
  await auth.authStateReady();
  if (!auth.currentUser) await au.signInAnonymously(auth);
}

export async function haalKlas(code) {
  if (DEMO) return dDb().klassen[code] || null;
  await leerlingStart();
  const s = await fs.getDoc(fs.doc(db, "klassen", code));
  return s.exists() ? s.data() : null;
}

export async function registreer(klas, naam, pin) {
  const key = naamSleutel(naam), nette = netteNaam(naam);
  const acct = await accountId(klas, naam, pin);
  const account = { naam: nette, naamKey: key, pin, aangemaakt: Date.now() };
  if (DEMO) {
    const d = dDb();
    if (d.namen[klas + "/" + key]) throw new Error("naam-bezet");
    d.namen[klas + "/" + key] = { naam: nette };
    d.accounts[klas + "/" + acct] = account;
    dSchrijf(d);
    return { acct, naam: nette };
  }
  await leerlingStart();
  const naamRef = fs.doc(db, "klassen", klas, "namen", key);
  if ((await fs.getDoc(naamRef)).exists()) throw new Error("naam-bezet");
  const b = fs.writeBatch(db);
  b.set(naamRef, { naam: nette });
  b.set(fs.doc(db, "klassen", klas, "accounts", acct), account);
  try { await b.commit(); }
  catch (e) { if (e.code === "permission-denied") throw new Error("naam-bezet"); throw e; }
  return { acct, naam: nette };
}

export async function login(klas, naam, pin) {
  const acct = await accountId(klas, naam, pin);
  if (DEMO) { const a = dDb().accounts[klas + "/" + acct]; return a ? { acct, naam: a.naam } : null; }
  await leerlingStart();
  const s = await fs.getDoc(fs.doc(db, "klassen", klas, "accounts", acct));
  return s.exists() ? { acct, naam: s.data().naam } : null;
}

// Toetsen die de leerkracht heeft opengezet: [{id, open, uit, soepel, terugkoppeling}]
export async function openToetsen(klas) {
  if (DEMO) return inKlas(dDb().toetsen, klas).map(([id, t]) => ({ id, ...t })).filter(t => t.open);
  await leerlingStart();
  const s = await fs.getDocs(fs.query(fs.collection(db, "klassen", klas, "topoToetsen"), fs.where("open", "==", true)));
  return s.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function haalToetsInstelling(klas, toets) {
  if (DEMO) { const t = dDb().toetsen[klas + "/" + toets]; return t ? { id: toets, ...t } : null; }
  await leerlingStart();
  const s = await fs.getDoc(fs.doc(db, "klassen", klas, "topoToetsen", toets));
  return s.exists() ? { id: toets, ...s.data() } : null;
}

export async function haalMijnWerk(klas, toets, acct) {
  const id = werkId(toets, acct);
  if (DEMO) return netjes(id, dDb().topo[klas + "/" + id]);
  await leerlingStart();
  const s = await fs.getDoc(fs.doc(db, "klassen", klas, "topoWerk", id));
  return s.exists() ? netjes(id, s.data()) : null;
}

// Eén keer inleveren. Gooit Error("dicht") als de toets niet (meer) open staat,
// Error("al-ingeleverd") als er al iets ligt.
export async function leverIn(klas, toets, acct, data) {
  const id = werkId(toets, acct);
  const doc = { acct, toets, leerling: data.leerling, antwoorden: data.antwoorden,
    score: data.score, totaal: data.totaal, gestart: data.gestart, weg: data.weg, wegSec: data.wegSec };
  if (DEMO) {
    const d = dDb(), k = klas + "/" + id;
    if (d.topo[k]) throw new Error("al-ingeleverd");
    const t = d.toetsen[klas + "/" + toets];
    if (!t || !t.open) throw new Error("dicht");
    d.topo[k] = { ...doc, ingeleverd: Date.now() };
    dSchrijf(d);
    return;
  }
  await leerlingStart();
  const ref = fs.doc(db, "klassen", klas, "topoWerk", id);
  try {
    await fs.setDoc(ref, { ...doc, ingeleverd: fs.serverTimestamp() });
  } catch (e) {
    if (e.code === "permission-denied") {
      const s = await fs.getDoc(ref).catch(() => null);
      if (s && s.exists()) throw new Error("al-ingeleverd");
      throw new Error("dicht");
    }
    throw e;
  }
}

// ----------------------------- LEERKRACHT ----------------------------
export async function volgLeerkracht(cb) {
  if (DEMO) { cb({ email: LEERKRACHTEN[0], demo: true }); return; }
  await laadFirebase();
  au.onAuthStateChanged(auth, u => cb(u && !u.isAnonymous ? u : null));
}
export async function loginLeerkracht() {
  await laadFirebase();
  const p = new au.GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account", hd: "levwn.nl" });
  await au.signInWithPopup(auth, p);
}
export async function logoutLeerkracht() { if (!DEMO) await au.signOut(auth); }
export const isLeerkracht = u => !!u && LEERKRACHTEN.map(e => e.toLowerCase()).includes((u.email || "").toLowerCase());

export async function lijstKlassen() {
  if (DEMO) return Object.entries(dDb().klassen).map(([code, k]) => ({ code, ...k }));
  const s = await fs.getDocs(fs.collection(db, "klassen"));
  return s.docs.map(d => ({ code: d.id, ...d.data() }));
}
export async function nieuweKlas(code, naam) {
  if (DEMO) { const d = dDb(); d.klassen[code] = { naam }; dSchrijf(d); return; }
  const ref = fs.doc(db, "klassen", code);
  if ((await fs.getDoc(ref)).exists()) throw new Error("bestaat");
  await fs.setDoc(ref, { naam });
}

export async function volgInstellingen(klas, cb) {
  if (DEMO) return demoVolg(() => cb(Object.fromEntries(inKlas(dDb().toetsen, klas))));
  await laadFirebase();
  return fs.onSnapshot(fs.collection(db, "klassen", klas, "topoToetsen"),
    s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()]))));
}
export async function bewaarInstelling(klas, toets, data) {
  if (DEMO) { const d = dDb(), k = klas + "/" + toets; d.toetsen[k] = { ...(d.toetsen[k] || {}), ...data }; dSchrijf(d); return; }
  await fs.setDoc(fs.doc(db, "klassen", klas, "topoToetsen", toets), { ...data, bijgewerkt: fs.serverTimestamp() }, { merge: true });
}

export async function volgTopoWerk(klas, cb) {
  if (DEMO) return demoVolg(() => cb(inKlas(dDb().topo, klas).map(([id, w]) => netjes(id, w))));
  await laadFirebase();
  return fs.onSnapshot(fs.collection(db, "klassen", klas, "topoWerk"), s => cb(s.docs.map(d => netjes(d.id, d.data()))));
}
export async function bewaarCorrecties(klas, id, correcties) {
  if (DEMO) { const d = dDb(), k = klas + "/" + id; if (d.topo[k]) { d.topo[k].correcties = correcties; dSchrijf(d); } return; }
  await fs.updateDoc(fs.doc(db, "klassen", klas, "topoWerk", id), { correcties });
}
export async function wisTopoWerk(klas, id) {
  if (DEMO) { const d = dDb(); delete d.topo[klas + "/" + id]; dSchrijf(d); return; }
  await fs.deleteDoc(fs.doc(db, "klassen", klas, "topoWerk", id));
}

export async function volgAccounts(klas, cb) {
  if (DEMO) return demoVolg(() => cb(inKlas(dDb().accounts, klas).map(([acct, a]) => ({ acct, ...a }))));
  await laadFirebase();
  return fs.onSnapshot(fs.collection(db, "klassen", klas, "accounts"), s => cb(s.docs.map(d => ({ acct: d.id, ...d.data() }))));
}

// Account verwijderen met al het werk (topo én plus-opdrachten). Daarna is de naam weer vrij.
export async function verwijderAccount(klas, acct, naamKey) {
  if (DEMO) {
    const d = dDb(); delete d.accounts[klas + "/" + acct]; delete d.namen[klas + "/" + naamKey];
    Object.keys(d.topo).forEach(k => { if (k.startsWith(klas + "/") && d.topo[k].acct === acct) delete d.topo[k]; });
    dSchrijf(d); return;
  }
  const b = fs.writeBatch(db);
  for (const col of ["topoWerk", "werk"]) {
    const q = await fs.getDocs(fs.query(fs.collection(db, "klassen", klas, col), fs.where("acct", "==", acct)));
    q.docs.forEach(w => b.delete(w.ref));
  }
  b.delete(fs.doc(db, "klassen", klas, "accounts", acct));
  b.delete(fs.doc(db, "klassen", klas, "namen", naamKey));
  await b.commit();
}
