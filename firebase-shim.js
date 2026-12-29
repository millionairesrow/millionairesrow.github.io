// MILLIONAIRES ROW Sales Hub: Google sign-in, access gate and data layer on Firebase.
// The hub page (index.html) asks for four things: a database, the signed-in user, a sheet
// connector and a way to save files. This file provides them from Firebase and the
// published tracker link, and keeps everyone out until the admin has approved them.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, collection, onSnapshot, getDoc, getDocs, setDoc, updateDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const FB = window.MR_FB || (window.MR_FB = { q: [] });
const cfg = window.MR_FIREBASE_CONFIG || {};

/* ---------- the gate: sign-in and waiting-for-approval screens ---------- */
const css = `
.gate{position:fixed;inset:0;z-index:200;display:grid;place-items:center;padding:20px;background:radial-gradient(90% 70% at 50% 0%,#12205e 0%,#04030a 60%,#020003 100%);color:#e9edff;font-family:"Hanken Grotesk",system-ui,Arial,sans-serif;overflow:auto}
.gate .gbox{width:100%;max-width:420px;text-align:center;background:rgba(10,13,32,.86);border:1px solid rgba(96,124,220,.35);border-radius:28px;padding:30px 26px 26px;box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 60px rgba(47,88,255,.25)}
.gate img.glogo{width:210px;max-width:70%;mix-blend-mode:screen;margin:0 auto 6px;display:block}
.gate h1{font-family:"Chakra Petch","Arial Narrow",sans-serif;font-size:22px;letter-spacing:.06em;text-transform:uppercase;margin:6px 0 4px}
.gate p{color:#a9b4de;font-size:14.5px;line-height:1.5;margin:8px 0}
.gate p b{color:#e9edff}
.gate button{font:inherit;cursor:pointer;border-radius:999px}
.gate .gbtn{display:block;width:100%;margin-top:16px;padding:14px 18px;font-weight:700;font-size:16px;color:#fff;border:1px solid #4a70ff;background:linear-gradient(180deg,#4a70ff,#2447e6);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 0 22px rgba(47,88,255,.5)}
.gate .gbtn[disabled]{opacity:.55;cursor:default}
.gate .glink{margin-top:14px;background:none;border:0;color:#8fa0d8;font-size:13px;text-decoration:underline}
.gate .gerr{color:#ff9aa5}
.gate .gdot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#2fd08a;margin-right:8px;animation:gpulse 1.4s ease-in-out infinite}
@keyframes gpulse{50%{opacity:.35}}
`;
const h = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const k in attrs || {}) { if (k === 'class') n.className = attrs[k]; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] != null) n.setAttribute(k, attrs[k]); } kids.flat().forEach(c => { if (c != null) n.append(c.nodeType ? c : document.createTextNode(String(c))); }); return n; };
document.head.append(h('style', {}, css));
const gate = h('div', { class: 'gate', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sign in' });
document.body.append(gate);
function show(...kids) { gate.hidden = false; gate.style.display = ''; gate.replaceChildren(h('div', { class: 'gbox' }, h('img', { class: 'glogo', src: 'logo.png', alt: 'MILLIONAIRES ROW' }), ...kids)); }
function hideGate() { gate.style.display = 'none'; gate.replaceChildren(); }

const configured = cfg && cfg.apiKey && !/PASTE|YOUR_/i.test(String(cfg.apiKey)) && cfg.projectId;
if (!configured) {
  show(h('h1', {}, 'Setup is not finished'), h('p', {}, 'This hub has not been connected to its Firebase project yet. The file firebase-config.js still needs the project settings.'));
  throw new Error('firebase-config.js is not filled in');
}

const app = initializeApp(cfg);
const auth = getAuth(app);
const fs = getFirestore(app);
let me = null, isAdmin = false, entered = false, stopWait = null;

function signInScreen(msg) {
  const btn = h('button', { class: 'gbtn', type: 'button', onclick: async () => {
    btn.disabled = true; btn.textContent = 'Opening Google…';
    try { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); await signInWithPopup(auth, p); }
    catch (e) {
      const c = e && e.code;
      signInScreen(c === 'auth/popup-blocked' ? 'Your browser blocked the Google window. Allow pop-ups for this page and press the button again.'
        : c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request' ? 'The Google window was closed before sign-in finished.'
        : c === 'auth/unauthorized-domain' ? 'This web address has not been added to the hub’s list of allowed sign-in addresses yet. Tell the admin.'
        : 'Google sign-in did not go through. If you opened this from inside another app, open it in Safari or Chrome and try again.');
    }
  } }, 'Continue with Google');
  show(h('h1', {}, 'Sales Hub'), h('p', {}, 'Sign in with your Google account to open the team hub.'), msg ? h('p', { class: 'gerr', role: 'alert' }, msg) : null, btn,
    h('p', { style: 'font-size:12.5px;margin-top:14px' }, 'If the Google window does not open, open this page in Safari or Chrome instead of inside another app.'));
}
const outBtn = () => h('button', { class: 'glink', type: 'button', onclick: () => FB.signOut() }, 'Sign out and use a different Google account');

function pendingScreen(requested, err) {
  const who = h('p', {}, 'Signed in as ', h('b', {}, me.email || me.displayName || 'your Google account'), '.');
  if (requested) { show(h('h1', {}, 'Request sent'), who, h('p', {}, h('span', { class: 'gdot' }), 'Waiting for the admin to approve you. This page opens by itself as soon as they do.'), outBtn()); return; }
  const btn = h('button', { class: 'gbtn', type: 'button', onclick: async () => {
    btn.disabled = true;
    try { await setDoc(doc(fs, 'mine', me.uid), { requestedAt: new Date().toISOString() }, { merge: true }); pendingScreen(true); }
    catch (e) { pendingScreen(false, 'The request could not be sent. Check your connection and try again.'); }
  } }, 'Request access');
  show(h('h1', {}, 'Almost in'), who, h('p', {}, 'The hub is for the MILLIONAIRES ROW team. Ask for access and the admin will link your account to your name on the tracker.'), err ? h('p', { class: 'gerr', role: 'alert' }, err) : null, btn, outBtn());
}

FB.signOut = async () => { try { await signOut(auth); } catch (e) {} location.reload(); };

onAuthStateChanged(auth, async u => {
  if (entered) { if (!u) location.reload(); return; }
  if (stopWait) { stopWait(); stopWait = null; }
  me = u;
  if (!u) { signInScreen(); return; }
  show(h('h1', {}, 'Sales Hub'), h('p', {}, 'Checking your access…'));
  // Only the admin is allowed to read this spot, so being able to read it is what makes this person the admin.
  // (The admin's address lives in the Firestore rules, not in this public file.)
  try { await getDoc(doc(fs, 'mine', 'admin-check')); isAdmin = true; } catch (e) { isAdmin = false; }
  if (me !== u) return;
  setDoc(doc(fs, 'profiles', u.uid), { name: u.displayName || '', email: u.email || '', avatarUrl: u.photoURL || '', seenAt: new Date().toISOString() }, { merge: true }).catch(() => {});
  if (isAdmin) { enter(); return; }
  let asked = false;
  try { const s = await getDoc(doc(fs, 'mine', u.uid)); asked = s.exists() && !!(s.data() || {}).requestedAt; } catch (e) {}
  let first = true;
  stopWait = onSnapshot(doc(fs, 'members', u.uid), s => {
    if (s.exists()) { if (stopWait) { stopWait(); stopWait = null; } enter(); }
    else if (first) pendingScreen(asked);
    first = false;
  }, () => { if (first) pendingScreen(asked, null); first = false; });
});

/* ---------- data layer handed to the hub page ---------- */
const clean = d => JSON.parse(JSON.stringify(d));
const fail = e => { const c = e && e.code; throw Object.assign(new Error((e && e.message) || 'failed'), { code: c === 'permission-denied' ? 'invalid_argument' : c === 'resource-exhausted' ? 'quota_exceeded' : c || 'unavailable' }); };
const wrap = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: s.metadata || {} });
function mkDoc(path) {
  const ref = doc(fs, ...path.split('/'));
  return { id: ref.id, path,
    get: () => getDoc(ref).then(wrap, fail),
    set: d => setDoc(ref, clean(d)).then(() => {}, fail),
    update: d => updateDoc(ref, clean(d)).then(() => {}, fail),
    delete: () => deleteDoc(ref).then(() => {}, fail),
    onSnapshot: (next, err) => onSnapshot(ref, s => next(wrap(s)), e => { if (err) err(e); }) };
}
function mkCol(path) {
  if (path === 'sales') return salesCol;
  const ref = collection(fs, path);
  return { path, doc: id => mkDoc(path + '/' + id),
    get: () => getDocs(ref).then(q => ({ docs: q.docs.map(wrap) }), fail),
    onSnapshot: (next, err) => onSnapshot(ref, q => next({ docs: q.docs.map(wrap), metadata: q.metadata || {} }), e => { if (err) err(e); }) };
}

/* ---------- sales: read straight from the published Sales tab, about once a minute ---------- */
const salesSubs = new Set();
let salesDocs = null, salesSig = null, csvUrl = '', pollBusy = false;
const salesSnap = () => ({ docs: salesDocs || [], metadata: { fromCache: false } });
const salesCol = { path: 'sales', doc: id => mkDoc('sales/' + id), get: async () => salesSnap(),
  onSnapshot: next => { salesSubs.add(next); if (salesDocs) setTimeout(() => next(salesSnap()), 0); return () => salesSubs.delete(next); } };
function setSales(rows) { const sig = JSON.stringify(rows); if (salesDocs && sig === salesSig) return; salesSig = sig; salesDocs = rows.length ? [{ id: 'all', exists: true, data: () => ({ rows }), metadata: {} }] : []; salesSubs.forEach(f => f(salesSnap())); }
function setSync(s) { FB.sync = s; if (FB.onSync) { try { FB.onSync(s); } catch (e) {} } }
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch; }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const okUrl = u => /^https:\/\/docs\.google\.com\/spreadsheets\//.test(u);
async function poll() {
  if (pollBusy) return; pollBusy = true;
  try {
    if (!csvUrl) { setSales([]); setSync({ state: 'off', msg: 'No tracker link saved yet. Paste the published link to the Sales tab below.' }); return; }
    if (!okUrl(csvUrl)) { if (!salesDocs) setSales([]); setSync({ state: 'error', msg: 'The saved tracker link is not a Google Sheets link. Paste the published link to the Sales tab below.' }); return; }
    const res = await fetch(csvUrl + (csvUrl.includes('?') ? '&' : '?') + 'hubt=' + Date.now(), { cache: 'no-store', credentials: 'omit' });
    if (!res.ok) throw new Error('http ' + res.status);
    const text = await res.text();
    if (/^\s*</.test(text)) throw new Error('not csv');
    const rows = FB.parse ? FB.parse(parseCSV(text)) : [];
    if (!rows.length) { if (!salesDocs) setSales([]); setSync({ state: 'error', msg: 'The tracker link opened, but no sales were found in it. Check that the link is for the Sales tab and the format is comma-separated values (.csv).' }); return; }
    setSales(rows); setSync({ state: 'ok', at: Date.now(), n: rows.length });
  } catch (e) {
    if (!salesDocs) setSales([]);
    setSync({ state: 'error', at: (FB.sync || {}).at, msg: 'The tracker link could not be read just now. The hub tries again in about a minute.' });
  } finally { pollBusy = false; }
}
FB.poll = poll;

/* ---------- admin only: keep the approved-members list in step with the roster ---------- */
function keepMembers() {
  let roster = null, members = null, timer = null;
  const run = () => { clearTimeout(timer); timer = setTimeout(() => {
    if (!roster || !members) return;
    roster.forEach((rep, uid) => { if (!members.has(uid)) setDoc(doc(fs, 'members', uid), { rep, at: new Date().toISOString() }).catch(() => {}); });
    members.forEach(uid => { if (!roster.has(uid)) deleteDoc(doc(fs, 'members', uid)).catch(() => {}); });
  }, 400); };
  onSnapshot(collection(fs, 'roster'), q => { roster = new Map(); q.docs.forEach(d => { const v = d.data() || {}; if (v.uid) roster.set(v.uid, v.rep || ''); }); run(); }, () => {});
  onSnapshot(collection(fs, 'members'), q => { members = new Set(q.docs.map(d => d.id)); run(); }, () => {});
}

/* ---------- Resources: the pages' code and the scripts are kept in the database, so only approved, signed-in people can load them ---------- */
async function loadContent() {
  const st = { res: false, scripts: false };
  for (const [id, key, there] of [['scripts', 'scripts', () => !!window.MR_SCRIPTS], ['resources', 'res', () => !!window.MR_RES]]) {
    try {
      const snap = await getDoc(doc(fs, 'content', id));
      const d = snap.exists() ? (snap.data() || {}) : {};
      if (d.js) { const el = document.createElement('script'); el.textContent = String(d.js); document.head.appendChild(el); st[key] = there(); st[key + 'At'] = d.at || ''; }
    } catch (e) { st.err = true; }
  }
  FB.res = st;
  if (st.res && FB.onRes) { try { FB.onRes(); } catch (e) {} }
  return st;
}

function enter() {
  if (entered) return; entered = true;
  const user = {
    me: async () => ({ id: me.uid, name: me.displayName || '', email: me.email || null, avatarUrl: me.photoURL || '', canEdit: isAdmin, isOwner: isAdmin }),
    id: async () => me.uid, canEdit: async () => isAdmin, isOwner: async () => isAdmin,
    // the Training tab sends this to the Training Master sheet's script, which checks it with Google before answering
    token: async fresh => me.getIdToken(!!fresh),
    profiles: async ids => { const out = {}; await Promise.all([].concat(ids).map(async i => { try { const s = await getDoc(doc(fs, 'profiles', i)); if (s.exists()) { const d = s.data() || {}; out[i] = { id: i, name: d.name || '', email: d.email || '', avatarUrl: d.avatarUrl || '' }; } } catch (e) {} })); return out; },
  };
  const downloads = { save: async ({ filename, data }) => { const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); const a = h('a', { href: url, download: filename || 'download' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 15000); return { status: 'saved' }; } };
  const ns = { db: { doc: mkDoc, collection: mkCol }, user, mcp: null, downloads };
  FB.use = n => Promise.resolve(ns[n] || null);
  const open = () => { window.claude.use = FB.use; (FB.q || []).splice(0).forEach(([n, r]) => r(ns[n] || null)); };
  // Load the Resources pages first, so a new agent's To-Do's hold applies from the first screen, but never wait more than 5 seconds for them.
  if (FB.noContent) open();   // a page that has no Resources section (the leaderboard) opens straight away
  else Promise.race([loadContent(), new Promise(r => setTimeout(r, 5000))]).then(open, open);
  onSnapshot(doc(fs, 'config', 'main'), s => { const u = String(((s.exists() && s.data()) || {}).csv || '').trim(); if (u !== csvUrl || !salesDocs) { csvUrl = u; poll(); } }, () => { if (!salesDocs) { setSales([]); setSync({ state: 'error', msg: 'The hub settings could not be read. Reload the page to try again.' }); } });
  setInterval(() => { if (!document.hidden) poll(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  if (isAdmin) keepMembers();
  hideGate();
}
