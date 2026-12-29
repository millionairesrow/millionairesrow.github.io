/* Millionaires Row leaderboard: the same layout, motion and rules as the Delta leaderboard, in Millionaires Row colors.
   Sales come from the team's tracker sheet (Sales tab).
   - On claude.ai: a person who can edit this page and has Google Sheets connected copies the sheet into the page's shared data
     about once a minute while the page is open; everyone else reads that shared data live.
   - On the team website: firebase-shim.js signs the person in and reads the sheet itself (window.MR_FB). */
(() => {
'use strict';
const FB = window.MR_FB || null;          // set on the team website only
const SHEET = '1P6D-739i9IEGRm9vpL9Vdii4tSpriQ09aGS1ZZzD1oM';
const SYNC_IN = { spreadsheetId: SHEET, range: 'Sales!A1:I5000' };
const PIN_HASH = 'f90ad2543ce415f7';      // the access code is kept as a fingerprint, not as the digits
const CFG = {
  tz: 'America/New_York',
  dayEndsAt: 3,                           // hour (Eastern) when a business day closes
  blocks: ['7–10 AM', '10 AM–1 PM', '1–4 PM', '4–7 PM', '7–10 PM', '10 PM–1 AM', '1–3 AM', '3–7 AM'],   // the last one shows only when it holds a sale
  fresh: FB ? 150000 : 12 * 60000,        // the feed counts as live while its last sync is younger than this, ms
  speed: 30,                              // auto-scroll, px per second
  // Badges. One per agent: the first rule that fits wins.
  rainBig: 3000,                          // a new deal at or above this rains bombs for 3 seconds
  rainGood: 2000,                         // a new deal at or above this rains money bags
  fire: 10000,                            // AP in the day (daily board) or the week (weekly board)
  hat: 3,                                 // sales in the day
  clubs: [                                // AP in the period (monthly board), highest first
    { min: 300000, e: '🔷', label: 'Blue Diamond', cls: 'blue' },
    { min: 150000, e: '💎', label: 'Diamond Club', cls: 'dia' },
    { min: 100000, e: '🏆', label: 'Platinum Club', cls: 'plat' },
    { min: 50000, e: '🥇', label: 'Gold', cls: 'gold' },
  ],
};
const COLS = [
  { k: 'daily', t: 'Daily', legend: ['🚀🔥 $20K+ day', '🚀 $10K+ day', '🎩 3+ deals in a day'] },
  { k: 'weekly', t: 'Weekly', legend: ['💣 $50K+ week', '⚔️ $25K+ week', '🔥 $10K+ week'] },
  { k: 'monthly', t: 'Monthly', legend: ['🥇 $50K Gold', '🏆 $100K Platinum Club', '💎 $150K Diamond Club', '🔷 $300K Blue Diamond'] },
];

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = n => (n < 0 ? '-$' : '$') + Math.abs(Math.ceil(n - 1e-9)).toLocaleString('en-US');   // always rounded up to whole dollars
const int = n => Math.round(n).toLocaleString('en-US');
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
const pinPrint = s => { let a = 0x811c9dc5, b = 0x9747b28c; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0; } return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0'); };
const setHTML = (id, html) => { const el = $(id); if (el._h === html) return false; el._h = html; el.innerHTML = html; return true; };

/* ---------- dates: wall-clock time in the team's zone; the business day runs until 3 AM Eastern, so "today" does too ---------- */
function nowNaive() { const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: CFG.tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date()).forEach(p => o[p.type] = p.value); return Date.UTC(+o.year, o.month - 1, +o.day, (+o.hour) % 24, +o.minute, +o.second); }
const iso = d => d.toISOString().slice(0, 10);
const bizDate = ms => iso(new Date(ms - CFG.dayEndsAt * 36e5));
const todayISO = () => bizDate(nowNaive());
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
const md = s => (+s.slice(5, 7)) + '/' + (+s.slice(8));
const fmtTime = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });
/* the period on screen: the business month that holds today, cut into its weeks */
function period() { const t = todayISO(), start = monthStart(t), end = monthEnd(t), weeks = []; let s = start; while (s <= end) { const e = weekEnd(s) < end ? weekEnd(s) : end; weeks.push({ n: weeks.length + 1, s, e }); s = addDays(e, 1); } return { start, end, weeks, today: t }; }

/* ---------- state ---------- */
const view = { tab: 'daily', day: null, week: null, find: null, findName: '', auto: store.get('mrlb-auto') !== '0' };
const S = { sales: [], docs: {}, loaded: false, noDb: false, dbErr: '', timedOut: false, canEdit: false, db: null, mcp: null, sync: { state: 'off' }, checked: 0 };
let unlocked = false, seenDay = '';

/* ---------- reading the numbers ---------- */
function mkSale(o) { const t = Date.parse(o.t + 'Z'), d = bizDate(t), cal = iso(new Date(t)); return { id: String(o.i), t, d, posted: fmt(cal, { weekday: 'short' }) + ' ' + md(cal) + ' ' + fmtTime(t), rep: clean(o.r) || 'Unknown', alp: +o.a || 0 }; }
function rank(sales, s, e) {
  const reps = new Map(); let total = 0, n = 0;
  for (const x of sales) { if (x.d < s || x.d > e) continue; n++; total += x.alp; const k = x.rep.toLowerCase(); let r = reps.get(k); if (!r) reps.set(k, r = { key: k, name: x.rep, alp: 0, n: 0 }); r.alp += x.alp; r.n++; r.name = x.rep; }
  const by = (a, b) => b.alp - a.alp || b.n - a.n || a.name.localeCompare(b.name);
  return { total, n, agents: [...reps.values()].sort(by) };
}
function badgeOf(col, a) {
  if (col === 'monthly') return CFG.clubs.find(c => a.alp >= c.min) || null;
  if (col === 'weekly' && a.alp >= 50000) return { e: '💣', label: '$50K+ week' };
  if (col === 'weekly' && a.alp >= 25000) return { e: '⚔️', label: '$25K+ week' };
  if (col === 'daily' && a.alp >= CFG.fire * 2) return { e: '🚀🔥', label: '$20K+ day' };
  if (a.alp >= CFG.fire) return col === 'daily' ? { e: '🚀', label: '$10K+ day' } : { e: '🔥', label: '$10K+ week' };
  if (col === 'daily' && a.n >= CFG.hat) return { e: '🎩', label: CFG.hat + '+ deals today' };
  return null;
}
const itemsOf = (col, k) => k.agents.map(a => ({ key: a.key, name: a.name, alp: a.alp, n: a.n, b: badgeOf(col, a) }));

/* ---------- production by time block (daily board) ---------- */
const blockOfHour = h => h >= 7 && h < 22 ? Math.floor((h - 7) / 3) : h >= 22 || h === 0 ? 5 : h < 3 ? 6 : 7;
function drawHours(sales, d) {
  const sums = new Array(CFG.blocks.length).fill(0); let total = 0;
  for (const x of sales) { if (x.d !== d) continue; sums[blockOfHour(new Date(x.t).getUTCHours())] += x.alp; total += x.alp; }
  const best = Math.max(...sums), top = Math.max(best, 1), nowB = d === todayISO() ? blockOfHour(new Date(nowNaive()).getUTCHours()) : -1;
  sums.forEach((v, i) => { const row = $('hb-' + i); if (i >= 7) row.hidden = !v; row.classList.toggle('best', v > 0 && v === best); row.classList.toggle('now', i === nowB);
    $('hb-' + i + '-bar').style.width = (Math.max(0, v) / top * 100).toFixed(1) + '%'; $('hb-' + i + '-v').textContent = usd(v); $('hb-' + i + '-p').textContent = total > 0 ? (v / total * 100).toFixed(1) + '%' : '–'; });
  $('hb-date').textContent = fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }) + (d === todayISO() ? ' · today' : '');
  $('hb-total-v').textContent = usd(total); $('hb-total-p').textContent = total > 0 ? '100%' : '–';
}

/* ---------- motion helpers ---------- */
function pop(el) { if (reduce.matches) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
const shownVal = new Map();
function tween(id, to, f) {
  const el = $(id), from = shownVal.get(id); if (from === to) return; shownVal.set(id, to);
  if (reduce.matches || (from === undefined && to === 0)) { el.textContent = f(to); return; }
  const a = from || 0, t0 = performance.now(), dur = from === undefined ? 1400 : 900;
  const run = now => { if (shownVal.get(id) !== to) return; const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4); el.textContent = f(a + (to - a) * e); if (p < 1) requestAnimationFrame(run); };
  requestAnimationFrame(run);
  setTimeout(() => { if (shownVal.get(id) === to) el.textContent = f(to); }, dur + 400);   // lands even if the tab was asleep
  if (from !== undefined) pop(el);
}
const toasts = []; let toasting = false;
function nextToast() {
  const x = toasts.shift(), el = $('toast'); if (!x) { toasting = false; return; } toasting = true;
  el.innerHTML = `<span class="tag">NEW DEAL</span><div><div class="tn">${esc(x.rep)}</div><div class="tt">${esc(x.posted)}</div></div><span class="ta num">${usd(x.alp)}</span>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); burst();
  setTimeout(nextToast, reduce.matches ? 3000 : 4700);
}

/* ---------- emoji rain for a big deal: a few sprites for 3 seconds, then the canvas is switched off ---------- */
const rainCv = $('rain'), rg = rainCv.getContext('2d'), sprites = {};
let drops = [], rainT0 = 0, raining = false;
function sprite(e) { if (!sprites[e]) { const c = document.createElement('canvas'); c.width = c.height = 72; const x = c.getContext('2d'); x.font = '52px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 36, 40); sprites[e] = c; } return sprites[e]; }
function rain(e) {
  if (reduce.matches || document.hidden) return;
  const w = innerWidth, h = innerHeight, r = Math.min(1.5, devicePixelRatio || 1), img = sprite(e);
  rainCv.width = w * r; rainCv.height = h * r; rg.setTransform(r, 0, 0, r, 0, 0); drops = [];
  for (let i = 0, n = Math.max(12, Math.min(30, Math.round(w / 48))); i < n; i++) { const size = 30 + Math.random() * 26; drops.push({ img, x: Math.random() * w, y: -size - Math.random() * h * 0.7, v: h * (0.55 + Math.random() * 0.4), size, sway: Math.random() * 6.28, rot: (Math.random() - 0.5) * 0.6 }); }
  rainT0 = performance.now(); rainCv.style.display = 'block';
  if (!raining) { raining = true; requestAnimationFrame(rainFrame); }
}
function rainFrame(now) {
  const t = (now - rainT0) / 1000, w = innerWidth, h = innerHeight; rg.clearRect(0, 0, w, h);
  if (t > 3) { raining = false; rainCv.style.display = 'none'; drops = []; return; }
  rg.globalAlpha = t > 2.5 ? (3 - t) / 0.5 : 1;
  for (const d of drops) { const y = d.y + d.v * t, x = d.x + Math.sin(d.sway + t * 2) * 14; if (y < -d.size || y > h + d.size) continue; rg.save(); rg.translate(x, y); rg.rotate(d.rot + Math.sin(d.sway + t * 3) * 0.2); rg.drawImage(d.img, -d.size / 2, -d.size / 2, d.size, d.size); rg.restore(); }
  requestAnimationFrame(rainFrame);
}

/* ---------- drawing ---------- */
const colState = {}, scrollers = {};
function drawList(k, range, rk, msg) {
  const el = $('list-' + k), st = colState[k] || (colState[k] = {}), key = range.s + '|' + range.e, items = rk ? itemsOf(k, rk) : [];
  const sig = msg ? 'msg:' + msg : key + '|f:' + (view.find || '') + '#' + items.map(a => a.key + ':' + a.alp + ':' + a.n).join(',');
  if (st.sig === sig) return;
  const fresh = st.key !== key || !st.prev, top = items.length ? Math.max(items[0].alp, 1) : 1;
  el.innerHTML = msg || !items.length ? `<div class="empty">${esc(msg || (k === 'daily' ? 'No deals posted for this day yet.' : k === 'weekly' ? 'No deals posted for this week yet.' : 'No deals posted yet.'))}</div>` : items.map((a, i) =>
    `<div class="row${i < 3 ? ' p' + (i + 1) : ''}${!fresh && st.prev.get(a.key) !== a.alp ? ' hit' : ''}${view.find && a.key === view.find ? ' found' : ''}" style="--w:${Math.max(0, a.alp / top * 100).toFixed(1)}%;--i:${i}">
 <span class="rk num">${i + 1}</span>
 <div class="who"><div class="name">${esc(a.name)}${a.b ? `<span class="bdg" role="img" aria-label="${esc(a.b.label)}" title="${esc(a.b.label)}">${a.b.e}</span>` : ''}</div>${a.b && a.b.cls ? `<div class="team"><span class="club ${a.b.cls}">${esc(a.b.label)}</span></div>` : ''}</div>
 <span class="r num">${a.n}</span>
 <span class="r num avg">${usd(a.alp / a.n)}</span>
 <span class="r num alp">${usd(a.alp)}</span>
 </div>`).join('');
  el.classList.toggle('enter', fresh && !msg);
  if (fresh) { el.scrollTop = 0; const s = scrollers[k]; if (s) { s.pos = 0; s.phase = 'top'; s.t = 0; } }
  st.sig = sig; st.key = msg ? null : key; st.prev = msg ? null : new Map(items.map(a => [a.key, a.alp]));
}

/* ---------- find an agent ---------- */
let allAgents = [], needFocus = false;
function drawSpot(ranks) {
  const el = $('spot'); if (!view.find || !ranks) { el.hidden = true; return; }
  const who = ranks.monthly.agents.find(a => a.key === view.find);
  $('spotName').textContent = who ? who.name : view.findName; $('spotTeam').textContent = 'Millionaires Row';
  setHTML('spotCells', COLS.map(c => { const list = ranks[c.k].agents, i = list.findIndex(a => a.key === view.find), a = list[i];
    return `<div class="cell"><div class="k">${c.t}</div>${a
      ? `<div class="v num"><b>#${i + 1}</b><small> of ${list.length}</small> · ${usd(a.alp)}</div><div class="s">${a.n} sale${a.n === 1 ? '' : 's'} · ${usd(a.alp / a.n)} avg</div>`
      : `<div class="v"><small>No deals yet</small></div><div class="s">&nbsp;</div>`}</div>`; }).join(''));
  el.hidden = false;
}
function focusFound() { for (const c of COLS) { const el = $('list-' + c.k), row = el.querySelector('.row.found'); if (!row) continue; el.scrollTop = Math.max(0, row.offsetTop - (el.clientHeight - row.offsetHeight) / 2); scrollers[c.k].pos = el.scrollTop; } }
function pickAgent(a) { view.find = a ? a.key : null; view.findName = a ? a.name : ''; $('find').value = ''; $('findList').hidden = true; needFocus = true; paint(); }
const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function mark(name, q) { const i = q ? name.toLowerCase().indexOf(q) : -1; return i < 0 ? esc(name) : esc(name.slice(0, i)) + '<b>' + esc(name.slice(i, i + q.length)) + '</b>' + esc(name.slice(i + q.length)); }
let hits = [], hitIdx = 0;
function drawMatches() {
  // Suggestions as you type, any letter case: names that start with it first, then any word that does, then anywhere in the name.
  const q = norm($('find').value), box = $('findList'), scored = [];
  for (const a of allAgents) { const n = norm(a.name), r = !q ? 3 : n.startsWith(q) ? 0 : n.split(/\s+/).some(w => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : -1; if (r >= 0) scored.push([r, a]); }
  scored.sort((x, y) => x[0] - y[0] || y[1].alp - x[1].alp);
  hits = scored.slice(0, 8).map(x => x[1]); hitIdx = Math.max(0, Math.min(hitIdx, hits.length - 1));
  box.innerHTML = hits.length ? hits.map((a, i) => `<button type="button" data-key="${esc(a.key)}"${i === hitIdx ? ' class="on"' : ''}><div class="nm">${mark(a.name, q)}</div><div class="tm">${usd(a.alp)} this month</div></button>`).join('') : `<div class="none">${allAgents.length ? 'No agent with a deal matches that.' : 'The board is still loading.'}</div>`;
  box.hidden = false; return hits;
}

/* ---------- new deals: a pop-up for each, sparks, and emoji rain for a big one (never on a first load) ---------- */
let known = null, armed = false, ready = false;
function spotNew(sales) {
  const keys = new Set(sales.map(x => x.id)), fresh = known && ready ? sales.filter(x => !known.has(x.id)) : [];
  known = keys; if (sales.length && !armed) { armed = true; setTimeout(() => { ready = true; }, 6000); }
  if (!fresh.length) return;
  for (const x of fresh.slice(-4)) toasts.push(x);
  if (!toasting) nextToast();
  const best = Math.max(...fresh.map(x => x.alp));
  if (best >= CFG.rainBig) rain('💣'); else if (best >= CFG.rainGood) rain('💰');
}

function drawStatus() {
  const chip = $('chip'), fresh = S.checked && Date.now() - S.checked < CFG.fresh, bad = S.noDb || S.dbErr || (S.sync.state === 'error' && !fresh);
  chip.className = 'chip' + (S.loaded && fresh ? ' live' : S.loaded ? ' feed' : '');
  $('chipText').textContent = S.noDb ? 'Signed out' : !S.loaded ? 'Connecting' : fresh ? 'Live' : bad ? 'Offline' : 'Waiting';
  const stamp = S.checked ? 'Synced ' + new Date(S.checked).toLocaleTimeString('en-US', { timeZone: CFG.tz, hour: 'numeric', minute: '2-digit', second: '2-digit' }) : S.sync.state === 'error' ? (S.sync.msg || 'The sheet could not be read') : S.loaded ? 'Waiting for the sheet' : '';
  if ($('stamp').textContent !== stamp) { $('stamp').textContent = stamp; if (S.checked) pop($('stamp')); }
}

function paint() {
  if (!unlocked) return;
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === view.tab));
  for (const c of COLS) $('col-' + c.k).classList.toggle('on', c.k === view.tab);
  $('auto').setAttribute('aria-pressed', String(view.auto));
  drawStatus();

  // pickers
  const per = period(), today = per.today, d = view.day && view.day >= per.start && view.day <= today ? view.day : today;
  const weekOf = x => per.weeks.find(w => x >= w.s && x <= w.e) || per.weeks[per.weeks.length - 1], w = per.weeks.find(x => x.n === view.week) || weekOf(today);
  const R = { daily: { s: d, e: d }, weekly: { s: w.s, e: w.e }, monthly: { s: per.start, e: per.end } };
  $('per').textContent = fmt(per.start, { month: 'short', day: 'numeric' }) + ' – ' + fmt(per.end, { month: 'short', day: 'numeric' });
  setHTML('pick-daily', `<button class="step" type="button" data-day="-1" aria-label="Previous day" ${d <= per.start ? 'disabled' : ''}>‹</button><span class="lbl">${esc(fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }))}${d === today ? '<em>Today</em>' : ''}</span><button class="step" type="button" data-day="1" aria-label="Next day" ${d >= today ? 'disabled' : ''}>›</button>`);
  setHTML('pick-weekly', `<button class="step" type="button" data-week="-1" aria-label="Previous week" ${w.n <= 1 ? 'disabled' : ''}>‹</button><span class="lbl">Week ${w.n} · ${md(w.s)} – ${md(w.e)}${w.n === weekOf(today).n ? '<em>Now</em>' : ''}</span><button class="step" type="button" data-week="1" aria-label="Next week" ${w.n >= per.weeks.length ? 'disabled' : ''}>›</button>`);
  setHTML('pick-monthly', `<span class="lbl">${md(per.start)} – ${md(per.end)}</span>`);
  paint.d = d; paint.w = w; paint.per = per;

  if (!S.loaded) {
    const msg = S.noDb ? 'Sign in to load the board.' : !S.timedOut ? 'Loading the board…' : 'Cannot reach the leaderboard feed. Check your connection, then select Refresh.';
    for (const c of COLS) drawList(c.k, R[c.k], null, c.k === 'daily' ? msg : '—');
    drawHours([], d); drawSpot(null); return;
  }
  const ranks = {};
  for (const c of COLS) { const k = ranks[c.k] = rank(S.sales, R[c.k].s, R[c.k].e);
    tween('alp-' + c.k, Math.ceil(k.total), usd); tween('n-' + c.k, k.n, int); tween('avg-' + c.k, k.n ? Math.ceil(k.total / k.n) : 0, usd); tween('ag-' + c.k, k.agents.length, int);
    drawList(c.k, R[c.k], k); }
  drawHours(S.sales, d);
  allAgents = ranks.monthly.agents;
  drawSpot(ranks);
  if (view.find && needFocus) focusFound();
  needFocus = false;

  // ticker
  const recent = S.sales.slice(-14).reverse();
  const one = recent.map(x => `<span class="tk"><b class="num">${usd(x.alp)}</b>${esc(x.rep)}<i>${esc(x.posted)}</i></span>`).join('');
  if (recent.length && setHTML('ticker', one + one)) $('ticker').style.setProperty('--dur', Math.max(30, recent.length * 5) + 's');
  spotNew(S.sales);
}

/* ---------- embers, sparks and the self-scrolling lists ---------- */
const fx = $('fx'), g = fx.getContext('2d'), P = [];
let W = 0, H = 0, lastT = 0;
function sizeFx() { const r = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; fx.width = W * r; fx.height = H * r; g.setTransform(r, 0, 0, r, 0, 0); }
const ember = y => ({ x: Math.random() * W, y, vx: (Math.random() - .5) * 8, vy: -(8 + Math.random() * 22), r: .6 + Math.random() * 1.7, a: .12 + Math.random() * .4, tw: Math.random() * 6.28, life: Infinity });
function burst() { if (reduce.matches) return; for (let i = 0; i < 90; i++) { const an = Math.random() * 6.28, sp = 60 + Math.random() * 360; P.push({ x: W / 2 + (Math.random() - .5) * 240, y: 130, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 120, r: 1 + Math.random() * 2.4, a: 1, tw: 0, life: 1.1 + Math.random() * .9, g: 520, white: Math.random() < .25 }); } }
function frame(now) {
  const dt = Math.min(100, now - (lastT || now)) / 1000; lastT = now;
  if (!reduce.matches) {
    g.clearRect(0, 0, W, H);
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.tw += dt * 2;
      if (p.g) { p.vy += p.g * dt; p.life -= dt; if (p.life <= 0) { P.splice(i, 1); continue; } } else if (p.y < -10) Object.assign(p, ember(H + 10));
      const a = p.g ? Math.min(1, p.life) : p.a * (.6 + .4 * Math.sin(p.tw));
      g.fillStyle = p.white ? `rgba(255,255,255,${a})` : `rgba(140,190,255,${a})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.28); g.fill(); }
    if (view.auto && unlocked && !view.find) for (const k in scrollers) { const s = scrollers[k], el = s.el; if (!el.offsetParent) continue;
      const max = el.scrollHeight - el.clientHeight; if (max < 4) { s.phase = 'top'; s.t = 0; continue; }
      if (now < s.hold) { s.pos = el.scrollTop; continue; }   // someone is scrolling by hand
      s.t += dt;
      if (s.phase === 'top') { if (s.t > 4) { s.phase = 'down'; s.pos = el.scrollTop; } }
      else if (s.phase === 'down') { s.pos = Math.min(max, s.pos + CFG.speed * dt); el.scrollTop = s.pos; if (s.pos >= max - .5) { s.phase = 'end'; s.t = 0; } }
      else if (s.phase === 'end') { if (s.t > 3) { s.phase = 'back'; s.t = 0; el.scrollTo({ top: 0, behavior: 'smooth' }); } }
      else if (s.t > 2.5) { el.scrollTop = 0; s.pos = 0; s.phase = 'top'; s.t = 0; } }
  }
  requestAnimationFrame(frame);
}

/* ---------- build the boards ---------- */
$('cols').innerHTML = COLS.map(c => `
<section class="col" id="col-${c.k}" aria-label="${c.t} leaderboard">
 <div class="col-head"><h2>${c.t}</h2><div class="pick" id="pick-${c.k}"></div></div>
 <div class="prod"><div class="k">Total production</div><div class="v num" id="alp-${c.k}">—</div></div>
 <div class="stats">
  <div class="stat"><div class="k">Total sales</div><div class="v num" id="n-${c.k}">—</div></div>
  <div class="stat"><div class="k">Avg AP / sale</div><div class="v num" id="avg-${c.k}">—</div></div>
  <div class="stat"><div class="k">Agents w/ a deal</div><div class="v num" id="ag-${c.k}">—</div></div>
 </div>
 <div class="hdr"><span>#</span><span>Agent</span><span class="r">Sales</span><span class="r avg">Avg</span><span class="r">AP</span></div>
 <div class="list" id="list-${c.k}" tabindex="0" aria-label="${c.t} ranking"></div>
 <div class="legend" id="legend-${c.k}">${c.legend.map(x => `<span>${x}</span>`).join('')}</div>
</section>`).join('');
$('hours').innerHTML = `<div class="hb title"><span class="lab">Daily by time block</span><span class="when" id="hb-date"></span></div>`
  + CFG.blocks.map((b, i) => `<div class="hb" id="hb-${i}"${i >= 7 ? ' hidden' : ''}><div class="fig"><span class="lab">${b}</span><span class="p num" id="hb-${i}-p">–</span></div><span class="v num" id="hb-${i}-v">$0</span><span class="bar"><i id="hb-${i}-bar"></i></span></div>`).join('')
  + `<div class="hb total"><div class="fig"><span class="lab">Grand total</span><span class="p num" id="hb-total-p">–</span></div><span class="v num" id="hb-total-v">$0</span></div>`;
for (const c of COLS) { const el = $('list-' + c.k), s = scrollers[c.k] = { el, pos: 0, phase: 'top', t: 0, hold: 0 }; for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) el.addEventListener(ev, () => { s.hold = performance.now() + 6000; }, { passive: true }); }

/* ---------- the sheet ---------- */
function parseSheet(vals) { const out = [], p2 = n => String(n).padStart(2, '0'); for (const r of vals) { if (!Array.isArray(r)) continue; const id = String(r[0] || '').trim(); if (!/^S-\d+/i.test(id)) continue;
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(String(r[1] || '').trim()); if (!m) continue; let Hh = +m[4]; if (m[7]) Hh = Hh % 12 + (/pm/i.test(m[7]) ? 12 : 0);
    let amt = parseFloat(String(r[4] == null ? '' : r[4]).replace(/[^0-9.]/g, '')); if (!(amt > 0)) continue;
    const base = Math.floor(amt); for (const x of String(r[6] || '').match(/\d[\d,]*\.\d+/g) || []) { const v = parseFloat(x.replace(/,/g, '')); if (Math.floor(v) === base || Math.round(v) === base) { amt = Math.max(amt, v); break; } }
    out.push({ i: id, t: m[3] + '-' + p2(m[1]) + '-' + p2(m[2]) + 'T' + p2(Hh) + ':' + m[5] + ':' + (m[6] || '00'), r: clean(r[2]) || 'Unknown', a: Math.ceil(amt - 1e-9), n: clean(r[5]).slice(0, 60) }); } return out; }
/* on the team website the data layer reads the sheet and hands the rows to parseSheet */
if (FB) { FB.parse = parseSheet; FB.noContent = true; FB.onSync = s => { S.sync = s || { state: 'off' }; if (s && s.state === 'ok') S.checked = s.at || Date.now(); drawStatus(); }; }
/* on claude.ai a person who can edit the page copies the sheet into the shared data */
const sig = rows => (rows || []).map(o => [o.i, o.t, o.r, o.a, o.n].join('\u241f')).join('\n');
const payloadVals = res => { let v = res && res.payload; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && Array.isArray(v.values) ? v.values : null; };
let syncing = false, queued = null, lastStamp = 0;
async function applySheet(vals) {
  if (syncing || !S.loaded) { queued = vals; if (!syncing) setTimeout(() => { const v = queued; queued = null; if (v) applySheet(v); }, 1200); return; }
  syncing = true; try { const rows = parseSheet(vals); if (!rows.length) { S.sync = { state: 'error', msg: 'The Sales tab came back empty' }; return; }
    const by = {}; rows.forEach(o => { const k = o.t.slice(0, 7); (by[k] = by[k] || []).push(o); }); let changed = 0;
    for (const k of Object.keys(by)) if (sig((S.docs[k] || {}).rows) !== sig(by[k])) { await S.db.doc('sales/' + k).set({ rows: by[k] }); changed++; }
    for (const k of Object.keys(S.docs)) if (!by[k] && (S.docs[k].rows || []).length) { await S.db.doc('sales/' + k).set({ rows: [] }); changed++; }
    if (changed || Date.now() - lastStamp > 4 * 60000) { lastStamp = Date.now(); await S.db.doc('meta/sync').set({ at: lastStamp, n: rows.length }); }
    S.sync = { state: 'ok' }; }
  catch (e) { try { console.error('sheet save failed', e && (e.stack || e.code || e)); } catch (x) { } S.sync = { state: 'error', msg: 'The sheet was read, but it could not be saved here' }; }
  finally { syncing = false; drawStatus(); if (queued) { const v = queued; queued = null; applySheet(v); } }
}
function syncErr(e) { const c = e && e.code, m = { needs_reauth: 'Reconnect Google Sheets in your Claude settings', server_not_connected: 'Connect Google Sheets in your Claude settings', selection_required: 'Choose your Google Sheets connection when Claude asks', not_in_manifest: 'Select Refresh and allow Google Sheets', approval_required: 'Select Refresh and allow Google Sheets', consent_required: 'Select Refresh and allow Google Sheets', blocked_by_policy: 'Your Claude settings block Google Sheets here', tool_error: 'Your Google account could not open the tracker sheet' };
  S.sync = { state: 'error', msg: m[c] || 'The sheet could not be reached' }; drawStatus(); }
function startSync() { S.sync = { state: 'connecting' }; try { S.mcp.watchTool('Google Sheets', 'get_values', SYNC_IN, ev => { if (ev.type === 'data') { const v = payloadVals(ev.result); if (v) applySheet(v); else { S.sync = { state: 'error', msg: 'The sheet answered in a form this page did not expect' }; drawStatus(); } } else syncErr(ev.error); }, { refetchInterval: 60000 }); } catch (e) { syncErr(e); } }
async function refresh() {
  const b = $('refresh'); if (b.classList.contains('busy')) return; b.classList.add('busy');
  try { if (FB && FB.poll) await FB.poll(); else if (S.canEdit && S.mcp) { const v = payloadVals(await S.mcp.callTool('Google Sheets', 'get_values', SYNC_IN, { cache: { refresh: true } })); if (!v) throw { code: 'unexpected' }; await applySheet(v); } else await new Promise(r => setTimeout(r, 600)); }
  catch (e) { syncErr(e); }
  finally { b.classList.remove('busy'); paint(); }
}

/* ---------- controls ---------- */
function clock() {
  $('clock').textContent = new Date().toLocaleTimeString('en-US', { timeZone: CFG.tz, hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' ET';
  const t = todayISO(); if (t !== seenDay) { seenDay = t; paint(); } else if (new Date().getSeconds() % 10 === 0) drawStatus();
}
function unlock() { unlocked = true; $('gate').hidden = true; $('app').hidden = false; sizeFx(); paint(); }
function lock() { unlocked = false; store.del('mrlb-pin'); $('app').hidden = true; $('gate').hidden = false; $('pin').value = ''; $('pinMsg').textContent = ''; try { $('pin').focus(); } catch (e) { } }
function wire() {
  $('gateForm').addEventListener('submit', e => { e.preventDefault(); const v = $('pin').value.trim();
    if (pinPrint('mr-row|' + v) === PIN_HASH) { store.set('mrlb-pin', PIN_HASH); unlock(); }
    else { $('pinMsg').textContent = v.length < 4 ? 'Enter all 4 digits.' : 'That code is not right. Try again.'; $('pin').value = ''; const c = document.querySelector('.gate-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); $('pin').focus(); } });
  $('pin').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); $('pinMsg').textContent = ''; });
  $('lock').addEventListener('click', lock);
  $('refresh').addEventListener('click', refresh);
  $('auto').addEventListener('click', () => { view.auto = !view.auto; store.set('mrlb-auto', view.auto ? '1' : '0'); paint(); });
  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => { view.tab = b.dataset.tab; paint(); });
  $('cols').addEventListener('click', e => { const b = e.target.closest('.step'); if (!b || b.disabled) return;
    if (b.dataset.day) { view.day = addDays(paint.d, +b.dataset.day); if (view.day >= paint.per.today) view.day = null; }
    else if (b.dataset.week) { const n = paint.w.n + (+b.dataset.week); view.week = paint.per.weeks.some(w => w.n === n) ? n : null; }
    paint(); });
  const find = $('find'), box = $('findList');
  find.addEventListener('input', () => { hitIdx = 0; drawMatches(); });
  find.addEventListener('focus', () => { hitIdx = 0; drawMatches(); });
  find.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hitIdx += e.key === 'ArrowDown' ? 1 : -1; drawMatches(); } else if (e.key === 'Enter') { e.preventDefault(); if (box.hidden) drawMatches(); if (hits[hitIdx]) pickAgent(hits[hitIdx]); } else if (e.key === 'Escape') { box.hidden = true; find.blur(); } });
  find.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 180));
  box.addEventListener('pointerdown', e => { const b = e.target.closest('button[data-key]'); if (!b) return; e.preventDefault(); const a = allAgents.find(x => x.key === b.dataset.key); if (a) pickAgent(a); });
  $('spotX').addEventListener('click', () => pickAgent(null));
  addEventListener('resize', sizeFx);
}

/* ---------- start ---------- */
function onSales(rows) { S.sales = rows; S.loaded = true; paint(); }
function subscribe() { const err = e => { S.dbErr = (e && e.code) || 'unavailable'; drawStatus(); };
  S.db.collection('sales').onSnapshot(q => { const rows = []; S.docs = {}; q.docs.forEach(d => { const b = d.data() || {}; S.docs[d.id] = b; (b.rows || []).forEach(o => rows.push(mkSale(o))); }); rows.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)); onSales(rows); }, err);
  if (!FB) S.db.doc('meta/sync').onSnapshot(d => { const b = d.exists ? d.data() || {} : {}; S.checked = +b.at || 0; drawStatus(); }, err); }
async function init() {
  wire(); sizeFx(); for (let i = 0; i < 54; i++) P.push(ember(Math.random() * H)); requestAnimationFrame(frame);
  setInterval(clock, 1000); clock();
  if (store.get('mrlb-pin') === PIN_HASH) unlock(); else setTimeout(() => { try { $('pin').focus(); } catch (e) { } }, 50);
  const use = n => { try { return window.claude && window.claude.use ? Promise.resolve(window.claude.use(n)).catch(() => null) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } };
  const [db, user, mcp] = await Promise.all(['db', 'user', 'mcp'].map(use));
  S.db = db; S.mcp = mcp; if (user) { try { S.canEdit = !!(await user.canEdit()); } catch (e) { } }
  if (FB && FB.sync) FB.onSync(FB.sync);
  if (!db) { S.noDb = true; paint(); return; }
  setTimeout(() => { if (!S.loaded) { S.timedOut = true; paint(); } }, 10000);
  subscribe(); if (!FB && S.canEdit && mcp) startSync(); drawStatus();
}
init();
})();
