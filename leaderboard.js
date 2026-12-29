/* Millionaires Row leaderboard: Daily, Weekly and Monthly boards side by side.
   Sales come from the team's tracker sheet (Sales tab).
   - On claude.ai: a person who can edit this page and has Google Sheets connected copies the sheet into the page's shared data
     about once a minute while the page is open; everyone else reads that shared data live.
   - On the team website: firebase-shim.js signs the person in and reads the sheet itself (window.MR_FB). */
(() => {
'use strict';
const TZ = 'America/New_York';
const SHEET = '1P6D-739i9IEGRm9vpL9Vdii4tSpriQ09aGS1ZZzD1oM';
const SYNC_IN = { spreadsheetId: SHEET, range: 'Sales!A1:I5000' };
const SHIFT = 3 * 3600e3;                 // a business day ends at 3:00 AM Eastern
const PIN_HASH = 'f90ad2543ce415f7';      // the access code is kept as a fingerprint, not as the digits
const BLOCKS = [['Before noon', 0, 12], ['12 – 2', 12, 14], ['2 – 4', 14, 16], ['4 – 6', 16, 18], ['6 – 8', 18, 20], ['8 – 10', 20, 22], ['After 10', 22, 27]];
const TABS = ['day', 'week', 'month'], NAMES = { day: 'Daily', week: 'Weekly', month: 'Monthly' };
const GLIDE = 14;                         // how fast the lists scroll by themselves, in pixels a second
const FB = window.MR_FB || null;          // set on the team website only

/* ---------- dates: wall-clock time in the team's zone ---------- */
function nowNaive() { const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date()).forEach(p => o[p.type] = p.value); return Date.UTC(+o.year, o.month - 1, +o.day, (+o.hour) % 24, +o.minute, +o.second); }
const iso = d => d.toISOString().slice(0, 10);
const bizDate = ms => iso(new Date(ms - SHIFT));
const today = () => bizDate(nowNaive());
const D = s => new Date(s + 'T00:00:00Z');
const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
/* Business calendar, the same one the Sales Hub uses. A month normally runs from the 1st to its last day and a week Monday to Sunday.
   FISCAL lists months that start early; WEEK_EARLY lists weeks that start before their Monday.
   2027 started on Sunday, Dec 27, 2026: that day opens January (Dec 27 to Jan 31) and the first week (Dec 27 to Jan 3). */
const FISCAL = { '2027-01': '2026-12-27' }, WEEK_EARLY = { '2026-12-28': '2026-12-27' }, FS = Object.entries(FISCAL), WE = Object.entries(WEEK_EARLY);
const calEnd = s => { const d = D(s.slice(0, 8) + '01'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return iso(d); };
const mkOf = s => { for (const [k, a] of FS) if (s >= a && s < k + '-01') return k; return s.slice(0, 7); };
const monthStart = s => { const k = mkOf(s); return FISCAL[k] || k + '-01'; };
const monthEnd = s => { const k = mkOf(s), e = calEnd(k + '-01'); for (const [, a] of FS) if (a > k + '-01' && a <= e) return addDays(a, -1); return e; };
const monday = s => addDays(s, -((D(s).getUTCDay() + 6) % 7));
const weekStart = s => { for (const [m, a] of WE) if (s >= a && s < m) return a; const m = monday(s); return WEEK_EARLY[m] || m; };
const weekEnd = s => { const a = weekStart(s); for (const [m, e] of WE) { if (a === e) return addDays(m, 6); if (e > a && e <= addDays(a, 6)) return addDays(e, -1); } return addDays(a, 6); };
const fmt = (s, o) => D(s).toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, o));
const fmtShort = s => fmt(s, { month: 'short', day: 'numeric' });
const fmtDay = s => fmt(s, { weekday: 'short', month: 'short', day: 'numeric' });
const fmtTime = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });
const fmtReal = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id);
const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const k in attrs || {}) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') n.className = v; else n.setAttribute(k, v); } kids.flat().forEach(c => { if (c != null && c !== false) n.append(c); }); return n; };
const usd = n => '$' + Math.ceil(n - 1e-9).toLocaleString('en-US');
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const keyOf = s => clean(s).toLowerCase();
const calm = () => { try { return matchMedia('(prefers-reduced-motion:reduce)').matches; } catch (e) { return false; } };
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
const pinPrint = s => { let a = 0x811c9dc5, b = 0x9747b28c; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0; } return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0'); };

/* ---------- state ---------- */
const S = { sales: [], docs: {}, loaded: false, noDb: false, dbErr: '', slow: false, spot: '', canEdit: false, db: null, mcp: null,
  sync: { state: 'off' }, checked: 0, open: false, seen: null, popQ: [], popping: false, popReady: false, popArm: false };

/* ---------- reading the numbers ---------- */
function mkSale(o) { const t = Date.parse(o.t + 'Z'); return { id: String(o.i), t, d: bizDate(t), rep: clean(o.r) || 'Unknown', k: keyOf(o.r) || 'unknown', amt: +o.a || 0, note: clean(o.n).slice(0, 40) }; }
function agents() { const m = new Map(); for (const s of S.sales) m.set(s.k, s.rep); return [...m].map(([k, rep]) => ({ k, rep })).sort((a, b) => a.rep.localeCompare(b.rep)); }
function range(tab) { const t = today(); if (tab === 'day') return { a: t, b: t, label: fmtDay(t) }; if (tab === 'week') { const a = weekStart(t), b = weekEnd(a); return { a, b, label: fmtShort(a) + ' – ' + fmtShort(b) }; } const a = monthStart(t), b = monthEnd(t); return { a, b, label: fmt(mkOf(t) + '-01', { month: 'long' }) + ' · ' + fmtShort(a) + ' – ' + fmtShort(b) }; }
function board(tab) {
  const r = range(tab), sales = S.sales.filter(s => s.d >= r.a && s.d <= r.b), by = new Map();
  for (const s of sales) { let o = by.get(s.k); if (!o) by.set(s.k, o = { k: s.k, rep: s.rep, total: 0, n: 0, last: 0 }); o.rep = s.rep; o.total += s.amt; o.n++; o.last = Math.max(o.last, s.t); }
  const ranked = [...by.values()].sort((a, b) => b.total - a.total || b.n - a.n || a.rep.localeCompare(b.rep)); ranked.forEach((o, i) => o.rank = i + 1);
  const all = agents(), rest = all.filter(a => !by.has(a.k)).map(a => ({ k: a.k, rep: a.rep, total: 0, n: 0, last: 0, rank: 0 }));
  const total = sales.reduce((x, s) => x + s.amt, 0);
  return { r, sales, ranked, rows: ranked.concat(rest), total, count: sales.length, avg: sales.length ? total / sales.length : 0, agentCount: all.length };
}

/* ---------- drawing ---------- */
const boxes = () => TABS.map(t => $('rows-' + t)).filter(Boolean);
function rowFor(box, k) { const map = box._map || (box._map = new Map()); let n = map.get(k); if (n) return n; const rk = el('span', { class: 'rk' }), name = el('b', {}), nm = el('span', { class: 'nm' }, name), sl = el('span', { class: 'sl' }), pr = el('span', { class: 'pr' }); n = el('li', { class: 'row', 'data-k': k }, rk, nm, sl, pr); n._p = { rk, name, nm, sl, pr }; map.set(k, n); return n; }
function drawList(box, B) {
  const before = new Map(), flip = !calm() && box.children.length > 0, map = box._map || (box._map = new Map());
  if (flip) for (const n of box.children) before.set(n, n.offsetTop);
  const want = [];
  B.rows.forEach(o => { const n = rowFor(box, o.k), p = n._p; want.push(n);
    n.className = 'row' + (o.rank && o.rank <= 3 ? ' r' + o.rank : '') + (o.rank ? '' : ' zero') + (S.spot === o.k ? ' me' : '') + (n.classList.contains('flash') ? ' flash' : '');
    p.rk.textContent = o.rank || '–'; p.name.textContent = o.rep;
    p.sl.textContent = o.n || '–'; p.pr.textContent = o.n ? usd(o.total) : '–';
    n.setAttribute('aria-label', o.rank ? 'Rank ' + o.rank + ', ' + o.rep + ', ' + usd(o.total) + ' from ' + plural(o.n, 'sale') : o.rep + ', no sales in this period');
  });
  const keep = new Set(want); for (const n of [...map.values()]) if (!keep.has(n)) map.delete(n.getAttribute('data-k'));
  if (!want.length) box.replaceChildren(el('li', { class: 'empty' }, S.loaded ? 'No sales on the tracker yet.' : S.noDb ? 'Sign in to load the sales.' : S.slow ? 'Still loading the sales. This can take a moment.' : 'Loading the sales…'));
  else if (box.children.length !== want.length || want.some((n, i) => box.children[i] !== n)) box.replaceChildren(...want);
  if (flip) for (const n of box.children) { const was = before.get(n); if (was == null) continue; const dy = was - n.offsetTop; if (!dy) continue; n.style.transition = 'none'; n.style.transform = 'translateY(' + dy + 'px)'; requestAnimationFrame(() => { n.style.transition = 'transform .6s cubic-bezier(.2,.7,.2,1)'; n.style.transform = ''; }); }
}
function drawBoards() {
  const tri = $('tri'); if (!tri.children.length) { tri.replaceChildren(...TABS.map(t => el('article', { class: 'lane', 'aria-label': NAMES[t] + ' board' },
    el('header', {}, el('b', {}, NAMES[t]), el('span', { id: 'c-' + t + '-range' })),
    el('div', { class: 'ctot' }, el('b', { class: 'num', id: 'c-' + t + '-total' }), el('div', { class: 'cline' }, ...[['count', 'sales'], ['avg', 'avg AP per sale'], ['agents', 'agents with a deal']].map(([id, label]) => el('span', {}, el('b', { class: 'num', id: 'c-' + t + '-' + id }), el('small', {}, label))))),
    el('ol', { class: 'rows', id: 'rows-' + t, tabindex: '0', 'aria-label': NAMES[t] + ' ranking' })))); boxes().forEach(wireBox); }
  TABS.forEach(t => { const B = board(t); $('c-' + t + '-range').textContent = B.r.label; $('c-' + t + '-total').textContent = usd(B.total);
    $('c-' + t + '-count').textContent = B.count; $('c-' + t + '-avg').textContent = usd(B.avg); $('c-' + t + '-agents').textContent = B.ranked.length + ' of ' + B.agentCount; drawList($('rows-' + t), B); });
}
function drawSpot() {
  const all = TABS.map(t => board(t).rows.find(x => x.k === S.spot)), o = S.spot && all[2], box = $('spot'); box.hidden = !o; if (!o) return;
  $('sp-name').textContent = o.rep;
  $('sp-parts').replaceChildren(...TABS.map((t, i) => { const x = all[i]; return el('span', {}, el('small', {}, NAMES[t]), el('b', { class: 'num' }, x && x.rank ? '#' + x.rank : '–'), el('i', { class: 'num' }, x && x.n ? usd(x.total) : 'no sales')); }));
}
function drawBlocks() {
  const t = today(), td = S.sales.filter(s => s.d === t), sums = BLOCKS.map(() => [0, 0]), hr = ms => { const h = new Date(ms).getUTCHours(); return h < 3 ? h + 24 : h; };
  td.forEach(s => { const h = hr(s.t), i = BLOCKS.findIndex(b => h >= b[1] && h < b[2]); if (i >= 0) { sums[i][0] += s.amt; sums[i][1]++; } });
  const max = Math.max(1, ...sums.map(x => x[0])), nowH = hr(nowNaive()), cur = BLOCKS.findIndex(b => nowH >= b[1] && nowH < b[2]), grid = $('bgrid');
  if (grid.children.length !== BLOCKS.length) grid.replaceChildren(...BLOCKS.map(b => { const v = el('span', { class: 'v' }), f = el('i', {}), n = el('div', { class: 'blk' }, v, el('span', { class: 'col' }, f), el('small', {}, b[0])); n._p = { v, f }; return n; }));
  [...grid.children].forEach((n, i) => { const [amt, cnt] = sums[i]; n.className = 'blk' + (i === cur ? ' now' : '') + (amt ? '' : ' zero'); n._p.v.textContent = amt ? usd(amt) : '–'; n._p.f.style.height = (amt ? Math.max(6, amt / max * 100) : 0) + '%'; n.setAttribute('aria-label', BLOCKS[i][0] + ': ' + usd(amt) + ' from ' + plural(cnt, 'sale')); });
  const best = sums.reduce((x, v, i) => v[0] > sums[x][0] ? i : x, 0); $('b-sub').textContent = td.length ? 'Best block: ' + BLOCKS[best][0] + ' · ' + usd(sums[best][0]) : fmtDay(t) + ' · no sales yet';
}
let tickSig = '';
function drawTicker() {
  const last = S.sales.slice(-14).reverse(), sig = last.map(s => s.id).join(','); if (sig === tickSig) return; tickSig = sig; const run = $('tick');
  if (!last.length) { run.replaceChildren(el('span', {}, el('small', {}, 'Deals show up here as they post in GroupMe.'))); run.style.animation = 'none'; return; }
  const item = s => el('span', {}, el('b', {}, s.rep), el('i', {}, usd(s.amt)), el('small', {}, (s.note ? s.note + ' · ' : '') + (s.d === today() ? '' : fmtShort(s.d) + ' ') + fmtTime(s.t)));
  run.style.animation = ''; run.style.setProperty('--tick', Math.max(40, last.length * 7) + 's'); run.replaceChildren(...last.map(item), ...last.map(item));
}
function drawLive() {
  const dot = $('dot'), txt = $('liveTxt'), sub = $('liveSub'), btn = $('syncBtn'), s = S.sync, age = S.checked ? Date.now() - S.checked : Infinity;
  btn.hidden = !(S.canEdit && S.mcp);
  if (S.noDb) { dot.className = 'dot warn'; txt.textContent = 'Not connected'; sub.textContent = 'Sign in to load sales'; return; }
  if (S.dbErr) { dot.className = 'dot warn'; txt.textContent = 'Connection problem'; sub.textContent = 'Reload the page to try again'; return; }
  if (!S.loaded) { dot.className = 'dot'; txt.textContent = 'Connecting'; sub.textContent = ''; return; }
  if ((S.canEdit || FB) && s.state === 'error' && !(age < 12 * 60e3)) { dot.className = 'dot warn'; txt.textContent = 'Sheet not syncing'; sub.textContent = s.msg || ''; return; }
  const fresh = age < 12 * 60e3; dot.className = 'dot ' + (fresh ? 'ok' : 'warn'); txt.textContent = fresh ? 'Live' : 'Waiting for the sheet';
  sub.textContent = S.checked ? 'Sheet checked ' + fmtReal(S.checked) : s.state === 'connecting' ? 'Reading the sheet…' : 'Sheet not checked yet';
}
function drawClock() { $('clock').textContent = fmtDay(today()) + ' · ' + fmtTime(nowNaive()) + ' ET'; }
function draw() {
  if (!S.open) return; if (S.spot && S.loaded && !S.sales.some(s => s.k === S.spot)) S.spot = '';
  const list = $('agentNames'), names = agents(); if (list.children.length !== names.length) list.replaceChildren(...names.map(a => el('option', { value: a.rep })));
  drawBoards(); drawSpot(); drawBlocks(); drawTicker(); drawLive(); drawClock();
}

/* ---------- new deals ---------- */
function onSales(rows) {
  const seen = S.seen || new Set(), now = nowNaive(), fresh = S.popReady ? rows.filter(s => !seen.has(s.id) && now - s.t < 20 * 60e3 && s.t - now < 5 * 60e3) : [];   // only deals that just posted, never a first load
  if (rows.length && !S.popArm) { S.popArm = true; setTimeout(() => { S.popReady = true; }, 6000); }
  S.sales = rows; S.loaded = true; S.seen = new Set(rows.map(s => s.id));
  draw();
  const t = today(); fresh.filter(s => s.d === t).slice(-4).forEach(s => { S.popQ.push(s); if (!calm()) boxes().forEach(box => { const n = box._map && box._map.get(s.k); if (n) { n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 2600); } }); });
  pump();
}
function pump() { if (S.popping || !S.popQ.length || !S.open) return; const s = S.popQ.shift(), box = $('pop'); S.popping = true;
  box.replaceChildren(...[el('small', {}, 'NEW DEAL'), el('b', {}, s.rep), el('span', {}, usd(s.amt)), s.note ? el('em', {}, s.note) : null].filter(Boolean)); box.hidden = false;
  setTimeout(() => { box.hidden = true; S.popping = false; setTimeout(pump, 400); }, 5200); }
let noteT = 0; function note(msg) { const n = $('note'); n.textContent = msg; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => n.hidden = true, 6000); }

/* ---------- the slow scroll: each list glides down by itself, rests at the bottom, slides back to the top, rests, and goes again ---------- */
let pauseUntil = 0, glideT = 0;
const hold = ms => { pauseUntil = Date.now() + ms; };
function glide(t) { requestAnimationFrame(glide); const dt = Math.min(120, t - (glideT || t)); glideT = t;
  if (!S.open || calm() || document.hidden || S.spot || Date.now() < pauseUntil) return;
  boxes().forEach(box => { const max = box.scrollHeight - box.clientHeight; if (max < 8) return; const now = Date.now(), g = box._g || (box._g = { pos: box.scrollTop, wait: now + 4000 });
    if (now < g.wait) return; if (Math.abs(box.scrollTop - g.pos) > 3) g.pos = box.scrollTop;   // someone moved it: carry on from there
    g.pos = Math.min(max, g.pos + GLIDE * dt / 1000); box.scrollTop = g.pos;
    if (g.pos >= max - .5) { g.wait = now + 3000 + 1800 + 4000; setTimeout(() => { box.scrollTo({ top: 0, behavior: 'smooth' }); g.pos = 0; }, 3000); } }); }
function wireBox(box) { ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(ev => box.addEventListener(ev, () => hold(20000), { passive: true })); }

/* ---------- search and spotlight ---------- */
let spotT = 0;
function setSpot(k) { S.spot = k || ''; clearTimeout(spotT); if (S.spot) spotT = setTimeout(() => { $('q').value = ''; setSpot(''); }, 90000); draw();
  if (S.spot) boxes().forEach(box => { const n = box._map && box._map.get(S.spot); if (n) box.scrollTo({ top: Math.max(0, n.offsetTop - box.clientHeight / 2 + n.offsetHeight / 2), behavior: calm() ? 'auto' : 'smooth' }); }); }
function search(q) { const s = keyOf(q); if (!s) { setSpot(''); return; } const rows = board('month').rows, hit = rows.find(o => keyOf(o.rep) === s) || rows.find(o => keyOf(o.rep).startsWith(s)) || rows.find(o => keyOf(o.rep).includes(s)); if (hit) setSpot(hit.k); else { S.spot = ''; draw(); } }

/* ---------- the sheet ---------- */
function parseSheet(vals) { const out = [], p2 = n => String(n).padStart(2, '0'); for (const r of vals) { if (!Array.isArray(r)) continue; const id = String(r[0] || '').trim(); if (!/^S-\d+/i.test(id)) continue;
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(String(r[1] || '').trim()); if (!m) continue; let H = +m[4]; if (m[7]) H = H % 12 + (/pm/i.test(m[7]) ? 12 : 0);
    let amt = parseFloat(String(r[4] == null ? '' : r[4]).replace(/[^0-9.]/g, '')); if (!(amt > 0)) continue;
    const base = Math.floor(amt); for (const x of String(r[6] || '').match(/\d[\d,]*\.\d+/g) || []) { const v = parseFloat(x.replace(/,/g, '')); if (Math.floor(v) === base || Math.round(v) === base) { amt = Math.max(amt, v); break; } }
    out.push({ i: id, t: m[3] + '-' + p2(m[1]) + '-' + p2(m[2]) + 'T' + p2(H) + ':' + m[5] + ':' + (m[6] || '00'), r: clean(r[2]) || 'Unknown', a: Math.ceil(amt - 1e-9), n: clean(r[5]).slice(0, 60) }); } return out; }
/* on the team website the data layer reads the sheet and hands the rows to parseSheet */
if (FB) { FB.parse = parseSheet; FB.noContent = true; FB.onSync = s => { S.sync = s || { state: 'off' }; if (s && s.state === 'ok') S.checked = s.at || Date.now(); if (S.open) drawLive(); }; }
/* on claude.ai a person who can edit the page copies the sheet into the shared data */
const sig = rows => (rows || []).map(o => [o.i, o.t, o.r, o.a, o.n].join('\u241f')).join('\n');
const payloadVals = res => { let v = res && res.payload; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && Array.isArray(v.values) ? v.values : null; };
let syncing = false, queued = null, lastStamp = 0;
async function applySheet(vals) {
  if (syncing || !S.loaded) { queued = vals; if (!syncing) setTimeout(() => { const v = queued; queued = null; if (v) applySheet(v); }, 1200); return; }
  syncing = true; try { const rows = parseSheet(vals); if (!rows.length) { S.sync = { state: 'error', msg: 'The Sales tab came back empty, so nothing was changed.' }; return; }
    const by = {}; rows.forEach(o => { const k = o.t.slice(0, 7); (by[k] = by[k] || []).push(o); }); let changed = 0;
    for (const k of Object.keys(by)) if (sig((S.docs[k] || {}).rows) !== sig(by[k])) { await S.db.doc('sales/' + k).set({ rows: by[k] }); changed++; }
    for (const k of Object.keys(S.docs)) if (!by[k] && (S.docs[k].rows || []).length) { await S.db.doc('sales/' + k).set({ rows: [] }); changed++; }
    if (changed || Date.now() - lastStamp > 4 * 60e3) { lastStamp = Date.now(); await S.db.doc('meta/sync').set({ at: lastStamp, n: rows.length }); }
    S.sync = { state: 'ok' }; }
  catch (e) { try { console.error('sheet save failed', e && (e.stack || e.code || e)); } catch (x) { } S.sync = { state: 'error', msg: 'The sheet was read, but it could not be saved here.' }; }
  finally { syncing = false; drawLive(); if (queued) { const v = queued; queued = null; applySheet(v); } }
}
function syncErr(e) { const c = e && e.code, m = { needs_reauth: 'Reconnect Google Sheets in your Claude settings', server_not_connected: 'Connect Google Sheets in your Claude settings', selection_required: 'Choose your Google Sheets connection when Claude asks', not_in_manifest: 'Press Sync now and allow Google Sheets', approval_required: 'Press Sync now and allow Google Sheets', consent_required: 'Press Sync now and allow Google Sheets', blocked_by_policy: 'Your Claude settings block Google Sheets here', tool_error: 'Your Google account could not open the tracker sheet' };
  S.sync = { state: 'error', msg: m[c] || 'The sheet could not be reached. Trying again in a minute.' }; drawLive(); }
function startSync() { S.sync = { state: 'connecting' }; try { S.mcp.watchTool('Google Sheets', 'get_values', SYNC_IN, ev => { if (ev.type === 'data') { const v = payloadVals(ev.result); if (v) applySheet(v); else { S.sync = { state: 'error', msg: 'The sheet answered in a form this page did not expect.' }; drawLive(); } } else syncErr(ev.error); }, { refetchInterval: 60000 }); } catch (e) { syncErr(e); } }
async function syncNow() { if (!S.mcp) return; S.sync = { state: 'connecting' }; drawLive(); try { const v = payloadVals(await S.mcp.callTool('Google Sheets', 'get_values', SYNC_IN, { cache: { refresh: true } })); if (!v) throw { code: 'unexpected' }; await applySheet(v); note('Sheet checked.'); } catch (e) { syncErr(e); } }

/* ---------- start ---------- */
function subscribe() { const err = e => { S.dbErr = (e && e.code) || 'unavailable'; drawLive(); };
  S.db.collection('sales').onSnapshot(q => { const rows = []; S.docs = {}; q.docs.forEach(d => { const b = d.data() || {}; S.docs[d.id] = b; (b.rows || []).forEach(o => rows.push(mkSale(o))); }); rows.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)); onSales(rows); }, err);
  if (!FB) S.db.doc('meta/sync').onSnapshot(d => { const b = d.exists ? d.data() || {} : {}; S.checked = +b.at || 0; drawLive(); }, err); }
function unlock() { S.open = true; $('gate').hidden = true; $('app').hidden = false; draw(); pump(); }
function wire() {
  $('gateForm').addEventListener('submit', e => { e.preventDefault(); const v = $('pin').value.trim(); if (pinPrint('mr-row|' + v) === PIN_HASH) { store.set('mrlb-pin', PIN_HASH); unlock(); } else { $('pinMsg').textContent = v.length < 4 ? 'Enter all 4 digits.' : 'That code is not right. Try again.'; $('pin').value = ''; const b = $('gateForm'); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); $('pin').focus(); } });
  $('pin').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); $('pinMsg').textContent = ''; });
  $('q').addEventListener('input', e => search(e.target.value));
  $('sp-x').addEventListener('click', () => { $('q').value = ''; setSpot(''); });
  $('syncBtn').addEventListener('click', syncNow);
  if (innerWidth < 700) $('q').placeholder = 'Find agent';
  requestAnimationFrame(glide); setInterval(() => { if (S.open) { drawClock(); drawLive(); } }, 15000); setInterval(draw, 60000);
}
async function init() {
  wire(); if (store.get('mrlb-pin') === PIN_HASH) unlock(); else setTimeout(() => { try { $('pin').focus(); } catch (e) { } }, 50);
  const use = n => { try { return window.claude && window.claude.use ? Promise.resolve(window.claude.use(n)).catch(() => null) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } };
  const [db, user, mcp] = await Promise.all(['db', 'user', 'mcp'].map(use));
  S.db = db; S.mcp = mcp; if (user) { try { S.canEdit = !!(await user.canEdit()); } catch (e) { } }
  if (FB && FB.sync) FB.onSync(FB.sync);
  if (!db) { S.noDb = true; draw(); drawLive(); return; }
  setTimeout(() => { if (!S.loaded) { S.slow = true; draw(); } }, 10000);
  subscribe(); if (!FB && S.canEdit && mcp) startSync(); drawLive();
}
init();
})();
