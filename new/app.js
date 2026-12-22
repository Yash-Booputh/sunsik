// Trial of the new Products pages (22 Dec 2026): list + search + scan, product page, one form for Edit and Add.
// READ ONLY: only the functions in READ can be called. What is saved here stays in this browser (localStorage sunsik-try) and is shown on top of the real data.
import { till } from '../till.js?v=110';
import { COLORS } from '../cats.js?v=110';
import { scanCamera, onUsbScan, scanTips, clean, codeKey, checkCode, beep, readySound } from './scan.js?v=4';
const URL_ = 'https://eslhfandovtvvugltujn.supabase.co', KEY = 'sb_publishable_po-vEhyYJqYv3h8Oa-SMSg_XpKTcnlZ';
const READ = new Set(['search_index', 'search_pics', 'product_full', 'cat_tree', 'cat_products', 'cat_of', 'shop_changes_list']);
const $ = id => document.getElementById(id), view = $('view');
const SHOPS = { SIGTR: 'Indira Gandhi Rd', SQTRI: 'Anand Square', '9Mile': '9th Mille', '8Mile': '8th Mille', SSSWH: 'Warehouse' }, SHORT = { SIGTR: 'Indira', SQTRI: 'Anand', '9Mile': '9th Mille', '8Mile': '8th Mille', SSSWH: 'Warehouse' };   // Odoo's own codes; SSSWH = the warehouse behind the shops

/* ---------- small helpers ---------- */
// h('div', {class:'x', onclick:f}, child, ...): text always goes in as text, never as HTML
function h(tag, at = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) { if (v == null || v === false) continue; if (k.startsWith('on')) n[k] = v; else if (k === 'class') n.className = v; else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c); return n;
}
const icon = id => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + id); s.append(u); return s; };
const num = n => Math.round(Number(n) || 0).toLocaleString('en-GB').replace('-', '\u2212'), one = (n, w) => num(n) + ' ' + w + (n === 1 ? '' : 's');
const price = v => { if (v == null) return 'No price'; const r = Math.round(v * 100) / 100, near = Math.round(r); return 'Rs ' + (Math.abs(r - near) < 0.015 ? near.toLocaleString('en-GB') : r.toFixed(2)); };
const plain = v => { const r = Math.round(v * 100) / 100; return String(Math.abs(r - Math.round(r)) < 0.015 ? Math.round(r) : r); };
const day = s => s ? new Date(s.length > 10 ? s : s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Indian/Mauritius' }) : '';
const muDay = (back = 0) => new Date(Date.now() + 4 * 36e5 - back * 864e5).toISOString().slice(0, 10);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 3200); }
const photo = (url, cls = 'ph') => { const none = () => h('span', { class: cls }, icon('img')); if (!/^(https:\/\/|data:image\/)/.test(url || '')) return none(); const i = h('img', { class: cls, src: url, alt: '', loading: 'lazy' }); i.onerror = () => i.replaceWith(none()); return i; };
// The big box for a photo when there is none.
const noPhoto = (t = 'No photo yet') => h('span', { class: 'ph empty-ph' }, icon('img'), t), bigPhoto = url => url ? photo(url) : noPhoto();
// Grey moving shapes in the form of what is coming.
const bone = (w, ht, cls = '') => { const b = h('span', { class: 'bone ' + cls, 'aria-hidden': 'true' }); b.style.width = typeof w === 'number' ? w + 'px' : w; b.style.height = ht + 'px'; return b; };
const skeleton = (n, two) => Array.from({ length: n }, (_, i) => h('div', { class: 'row' + (two ? ' two' : ''), 'aria-hidden': 'true' }, bone(two ? 52 : 60, two ? 52 : 60), h('span', {}, bone(['82%', '64%', '74%'][i % 3], 16), bone('45%', 12, 'gap')), bone(46, 16)));
const skelProduct = () => [h('div', { class: 'top' }, bone(70, 18)), h('div', { class: 'hero' }, bone(112, 112), h('div', {}, bone('85%', 22), bone('45%', 26, 'gap'))), h('div', { class: 'card pad' }, [1, 2, 3, 4].map(() => h('div', { class: 'bones' }, bone('40%', 16), bone(50, 16))))];
const skelForm = () => [h('div', { class: 'top' }, bone(70, 18)), bone('55%', 28), ...[1, 2, 3, 4, 5].map(() => h('div', { class: 'f' }, bone('30%', 14), bone('100%', 50, 'gap')))];

/* ---------- login (the same login as the main site) and reading ---------- */
let session = load('sunsik', null), refreshing = null;
class Fail extends Error { constructor(m, s) { super(m); this.status = s; } }
async function send(path, body, auth = true) {
  let r; try { r = await fetch(URL_ + path, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(20000), headers: { apikey: KEY, 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + session.access_token } : {}) } }); } catch (e) { throw new Fail(e?.name === 'TimeoutError' ? 'slow' : 'offline', e?.name === 'TimeoutError' ? -1 : 0); }
  const t = await r.text(); let b = null; try { b = t ? JSON.parse(t) : null; } catch { /* not JSON */ }
  if (!r.ok) throw Object.assign(new Fail(b?.message || b?.msg || 'Error ' + r.status, r.status), { from: path.split('/').pop().split('?')[0] }); return b;
}
async function renew() {
  const work = async () => {
    const s = load('sunsik', null); if (s && s.access_token !== session.access_token && s.expires_at - Date.now() > 60000) { session = s; return; }
    try { const n = await send('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token }, false); session = { access_token: n.access_token, refresh_token: n.refresh_token, expires_at: Date.now() + n.expires_in * 1000, user: n.user.id }; store('sunsik', session); }
    catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { session = null; draw(); throw new Fail('Please log in again.', 401); } throw e; }
  };
  return refreshing ??= (navigator.locks ? navigator.locks.request('sunsik-login', work) : work()).finally(() => { refreshing = null; });
}
async function rpc(name, args = {}) {
  if (!READ.has(name)) throw new Fail('The trial page only reads.', 1);
  if (!session) throw new Fail('Please log in again.', 401); if (session.expires_at - Date.now() < 60000) await renew();
  try { return await send('/rest/v1/rpc/' + name, args); } catch (e) { if (e.status !== 401) throw e; await renew(); return send('/rest/v1/rpc/' + name, args); }
}
// What went wrong, in plain words, with the steps that really help.
const why = e => e.status === 0 ? ['Oops, no internet', ['Check that Wi-Fi or mobile data is on.', 'If it is on, turn it off and on again.', 'This page opens by itself when the internet is back.']]
  : e.status === -1 ? ['Oops, the internet is very slow', ['Move closer to the Wi-Fi, or change to mobile data.', 'Then press Try again.']]
  : e.status === 404 ? ['Oops, this is not here', [e.message, 'Go back and search for it by name or barcode.']]
  : e.status === 401 || e.status === 403 ? ['Please log in again', ['Open the main site and log in.', 'Then come back to this page.']]
  : ['Oops, something went wrong', ['Wait one minute, then press Try again.', 'If it happens again, take a screenshot of this page and send it to Yash.']];
const errCode = e => [e.status > 0 ? 'Error ' + e.status : '', e.from, e.status > 0 && e.status !== 404 ? e.message : '', new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Indian/Mauritius' })].filter(Boolean).join(', ');
let retryOnline = null;
function oops(e, retry) {
  const [title, steps] = why(e); if (e.status === 0) retryOnline = retry;
  return h('div', { class: 'oops', role: 'alert' }, h('h2', {}, title), h('ol', {}, steps.map(t => h('li', {}, t))), e.status === 401 || e.status === 403 ? h('a', { class: 'btn pri', href: '../' }, 'Open the main site') : h('button', { class: 'btn pri', type: 'button', onclick: retry }, 'Try again'), e.status > 0 && h('p', { class: 'soft small' }, errCode(e)));
}
const netBar = () => { $('net').hidden = navigator.onLine !== false; };
addEventListener('offline', netBar); addEventListener('online', () => { netBar(); toast('The internet is back.'); const f = retryOnline; retryOnline = null; f?.(); });
for (const ev of ['error', 'unhandledrejection']) addEventListener(ev, e => { const x = e.reason || e.error; if (x) toast(x.status === 0 ? 'Oops, no internet. Try again in a moment.' : 'Oops, something went wrong. Close this page and open it again.'); });

/* ---------- the products: one list in this browser, used by the search, the lists and the scanner ---------- */
let all = [], byId = new Map(), byCode = new Map(), loading = null, ready = false;
const pics = new Map();
let mine = load('sunsik-try', { ch: {}, made: [], next: 1 });   // what was saved in the trial
mine.cats ||= { made: [], ch: {} };
const keep = () => { if (!store('sunsik-try', mine)) { for (const c of Object.values(mine.ch)) delete c.photo; for (const m of mine.made) delete m.photo; store('sunsik-try', mine); } };
function build(rows) {
  all = rows.map(([id, name, old, barcode, pr, total, q12, image, kind]) => ({ id, name, old, barcode: clean(barcode), price: pr == null ? null : +pr, total: total || 0, q12: q12 || 0, image: !!image, archived: kind === 'archived', copy: kind === 'copy' }));
  over(); ready = true;
}
function over() {   // put the trial changes on top, then make the ways to find a product
  for (const m of mine.made) if (!all.some(p => p.id === m.id)) all.unshift({ id: m.id, name: '', total: 0, q12: 0, isNew: true });
  all = all.filter(p => !p.isNew || mine.made.some(m => m.id === p.id));
  byId = new Map(); byCode = new Map();
  for (const p of all) {
    const c = p.isNew ? mine.made.find(m => m.id === p.id) : mine.ch[p.id]; p.o ||= { ...p };
    Object.assign(p, p.o, c ? { ...('name' in c && { name: c.name }), ...('price' in c && { price: c.price }), ...('barcode' in c && { barcode: c.barcode }), ...('archived' in c && { archived: c.archived }), ...(c.photo && { image: true }), changed: true } : { changed: false });
    if (c?.qty) p.total = p.o.total + Object.entries(c.qty).reduce((t, [s, n]) => t + n - (c.qtyWas?.[s] || 0), 0);
    if (c?.photo) pics.set(p.id, c.photo);
    p.hay = [p.name, p.old, p.barcode, p.id > 0 ? p.id : '', p.price == null ? '' : plain(p.price)].join(' ').toLowerCase(); p.low = p.name.toLowerCase();
    byId.set(p.id, p); if (p.barcode) { const k = codeKey(p.barcode), was = byCode.get(k); if (!was || (was.archived && !p.archived)) byCode.set(k, p); }
  }
}
function getAll() {
  if (!ready) { const c = load('sunsik-qidx2', null); if (c?.user === session?.user && c.rows) build(c.rows); }   // the list the main site keeps: shown at once, then a fresh one
  return loading ??= rpc('search_index').then(r => { build(r.rows); }).finally(() => { setTimeout(() => { loading = null; }, 60000); });
}
async function getPics(ids) {
  const want = ids.filter(id => !pics.has(id) && byId.get(id)?.image).slice(0, 60); if (!want.length) return;
  want.forEach(id => pics.set(id, null)); try { const r = await rpc('search_pics', { p_ids: want }); want.forEach(id => pics.set(id, r[id] || null)); } catch { want.forEach(id => pics.delete(id)); }
}
let tree = null, rawTree = null; const catIds = new Map();
async function getTree() { if (!rawTree) rawTree = (await rpc('cat_tree', { p_kind: 'pos' })).nodes; return tree || plant(); }
function plant() {   // our categories: what the database has + what was changed in the trial
  const nodes = [...rawTree.map(n => ({ ...n, ...(mine.cats.ch[n.id] || {}) })).filter(n => !n.gone), ...mine.cats.made.map(n => ({ ...n, n: 0 }))], by = new Map(nodes.map(n => [n.id, { ...n, kids: [] }]));
  for (const c of [...Object.values(mine.ch), ...mine.made]) if (c.cat) { if (by.has(c.cat)) by.get(c.cat).n = (by.get(c.cat).n || 0) + 1; if (c.catWas && by.has(c.catWas)) by.get(c.catWas).n--; }
  for (const n of by.values()) if (n.parent && by.has(n.parent)) by.get(n.parent).kids.push(n);
  const sum = n => n.sum = Math.max(0, n.n || 0) + n.kids.reduce((t, k) => t + sum(k), 0), path = (n, up, d) => { n.path = up ? up + ' \u203a ' + n.name : n.name; n.top = up ? up.split(' \u203a ')[0] : n.name; n.depth = d; n.kids.forEach(k => path(k, n.path, d + 1)); };
  const tops = [...by.values()].filter(n => !n.parent || !by.has(n.parent)); tops.forEach(n => { sum(n); path(n, '', 1); });
  return tree = { by, tops };
}
const under = (id, top) => { for (let n = tree.by.get(id); n; n = tree.by.get(n.parent)) if (n.id === top) return true; return false; };
async function readIds(id) {   // the products the database has in a category and everything under it, 200 at a time
  if (catIds.has(id)) return catIds.get(id); const out = new Set(); let n = 1;
  for (let from = 0; from < n; from += 200) { const r = await rpc('cat_products', { p_kind: 'pos', p_mode: 'in', p_node: id, p_sub: true, p_from: from, p_limit: 200 }); n = r.count; r.rows.forEach(x => out.add(x.id)); if (!r.rows.length) break; }
  catIds.set(id, out); return out;
}
async function inCat(id) {   // the same, when categories were moved in the trial
  const up = new Map(rawTree.map(n => [n.id, n.parent])), inside = new Set(rawTree.map(n => n.id).filter(x => under(x, id))), out = new Set();
  for (const x of inside) if (!inside.has(up.get(x))) (await readIds(x)).forEach(i => out.add(i));
  for (const x of up.keys()) if (!inside.has(x) && inside.has(up.get(x))) (await readIds(x)).forEach(i => out.delete(i)); return out;
}
const catChange = id => (id < 0 ? mine.made.find(m => m.id === id) : mine.ch[id])?.cat;
const ofCat = (set, id) => all.filter(p => { const c = catChange(p.id); return c ? under(c, id) : set.has(p.id); });
const bySold = (a, b) => (b.isNew || 0) - (a.isNew || 0) || b.q12 - a.q12 || b.id - a.id;
// The picture of a category on its till colour.
const catPic = (n, cls = 'ph') => { const x = photo(n.image, cls + ' cat'); x.style.background = COLORS[n.color]?.[0] || '#fff'; return x; };

/* ---------- moving between pages (the Back button of the phone works everywhere, and goes back to the same place in the list) ---------- */
const spots = new Map(); let here = '', cameFrom = '', drawNo = 0, drawing = false;
history.scrollRestoration = 'manual';
const go = to => { location.hash = to; }, swap = to => { spots.set(here, scrollY); history.replaceState(null, '', '#' + to); draw(); };
addEventListener('scroll', () => { if (here && !drawing) spots.set(here, scrollY); }, { passive: true });
addEventListener('hashchange', () => draw());
// A finger that stops a rolling page must not open anything. Only that is stopped: a finger that moves a little or a page that has just been drawn is a normal tap (the phone itself already gives no click after a real scroll).
let rolling = 0, touch = null;
addEventListener('scroll', () => { if (!drawing) rolling = performance.now(); }, { capture: true, passive: true });
addEventListener('scrollend', () => { rolling = 0; }, { capture: true, passive: true });
addEventListener('pointerdown', e => { touch = e.pointerType === 'touch' ? { stop: rolling > 0 && performance.now() - rolling < 120, page: here } : null; }, { capture: true, passive: true });
addEventListener('click', e => { if (!e.isTrusted || !touch || e.detail === 0) return; if (touch.stop || touch.page !== here) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
const NAV = [['products', 'box', 'Products'], ['cats', 'cat', 'Categories'], ['add', 'plus', 'Add'], ['stock', 'stock', 'Stock'], ['activity', 'act', 'Activity']];
function nav(on) {
  $('nav').hidden = !on; $('nav').replaceChildren(...NAV.map(([k, i, t]) => h('button', { type: 'button', class: k === 'add' ? 'add' : null, 'aria-current': k === on ? 'page' : null, onclick: () => k === 'add' ? go('/add' + (here.startsWith('/cats/') ? '?cat=' + here.slice(6) : list.cat && here.startsWith('/products') ? '?cat=' + list.cat : '')) : k === 'products' ? (list.reset(), list.was.delete('/products'), here === '/products' ? draw() : go('/products')) : go('/' + k) }, k === 'add' ? h('span', {}, icon(i)) : icon(i), t)));
}
async function draw() {
  const no = ++drawNo, route = location.hash.slice(1) || '/products', [path, qs] = route.split('?'), part = path.split('/'), args = new URLSearchParams(qs || '');
  document.querySelectorAll('dialog[open]').forEach(d => { if (!d.classList.contains('scan')) { d.close(); d.remove(); } });
  if (here.startsWith('/products')) list.keep();
  cameFrom = here === route ? cameFrom : here; here = route; form = null; drawing = true; retryOnline = null;
  if (!session) { nav(''); $('nav').hidden = true; view.replaceChildren(h('div', { class: 'empty' }, h('h1', {}, 'Log in first'), h('p', { class: 'soft' }, 'Log in on the main site, then come back to this page.'), h('a', { class: 'btn pri', href: '../' }, 'Open the main site'))); return; }
  const live = () => no === drawNo;
  try {
    if (part[1] === 'p') await productPage(+part[2], live);
    else if (part[1] === 'edit') await formPage(+part[2], args, live);
    else if (part[1] === 'add') await formPage(0, args, live);
    else if (part[1] === 'cats') await catsPage(+part[2] || 0, live);
    else if (part[1] === 'cat') await catForm(+part[2] || 0, args, live);
    else if (part[1] === 'stock') await stockPage(args.get('g') || 'below', live);
    else if (part[1] === 'vat') vatPage();
    else if (part[1] === 'activity') await activityPage(live);
    else await listPage(live, args);
  } catch (e) { if (live()) { drawing = false; view.replaceChildren(oops(e, draw)); } }
  if (live()) { scrollTo(0, spots.get(here) || 0); requestAnimationFrame(() => requestAnimationFrame(() => { if (live()) { drawing = false; rolling = 0; } })); }
}

/* ---------- a window from the bottom ---------- */
function sheet(kids, cls = '') { const d = h('dialog', { class: 'sheet ' + cls }, kids); d.onclick = e => { if (e.target === d) d.close(); }; d.addEventListener('close', () => d.remove()); document.body.append(d); d.tabIndex = -1; d.showModal(); d.focus(); return d; }
function options(title, list, cur) { return new Promise(ok => { let r = null; const d = sheet([h('h2', {}, title), ...list.map(([v, t]) => h('button', { type: 'button', class: 'catrow', 'aria-current': v === cur ? 'true' : null, onclick: () => { r = v; d.close(); } }, t))]); d.addEventListener('close', () => ok(r)); }); }
function ask(title, lines, yes, no = 'Go back', red) {
  return new Promise(ok => { let r = false; const d = sheet([h('h2', {}, title), lines.length > 1 ? h('ul', {}, lines.map(l => h('li', {}, l))) : h('p', { class: 'soft' }, lines[0] || ''), h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn big ' + (red ? 'red' : 'pri'), onclick: () => { r = true; d.close(); } }, yes), h('button', { type: 'button', class: 'btn big', onclick: () => d.close() }, no))]); d.addEventListener('close', () => ok(r)); });
}

/* ---------- search and the products list (one and the same) ---------- */
const list = { q: '', show: '', cat: 0, sort: 'sold', n: 40, fresh: true, was: new Map(),
  keep() { if (!this.fresh) this.was.set(here, { q: this.q, show: this.show, cat: this.cat, sort: this.sort, n: this.n }); },   // every list page remembers its search and filters, for the Back button
  reset() { if (here.startsWith('/products')) this.keep(); this.q = ''; this.show = ''; this.cat = 0; this.n = 40; this.fresh = true; } };
const SORT = { sold: 'Best sellers first', name: 'Name, A to Z', hi: 'Price, high to low', lo: 'Price, low to high', new: 'Newest first' };
function find(q) {
  const v = q.trim().toLowerCase(), words = v.split(/\s+/).filter(Boolean), out = [];
  for (const p of all) { let ok = true; for (const w of words) if (!p.hay.includes(w)) { ok = false; break; } if (ok) out.push(p); }
  const key = codeKey(v), exact = /^\d{6,}$/.test(v) ? byCode.get(key) : null; if (exact && !out.includes(exact)) out.push(exact);
  const rank = p => p === exact || p.low === v || String(p.id) === v ? 0 : p.low.startsWith(v) ? 1 : (' ' + p.low).includes(' ' + words[0]) ? 2 : 3;
  return out.map(p => [p, (p.archived || p.copy ? 10 : 0) + rank(p)]).sort((a, b) => a[1] - b[1] || b[0].q12 - a[0].q12).map(x => x[0]);
}
function marked(text, words) {
  const f = document.createDocumentFragment(), low = text.toLowerCase(), m = []; for (const w of words) for (let i = low.indexOf(w); w && i >= 0; i = low.indexOf(w, i + w.length)) m.push([i, i + w.length]);
  m.sort((a, b) => a[0] - b[0]); let at = 0; for (const [x, y] of m) { if (y <= at) continue; const s = Math.max(x, at); f.append(text.slice(at, s), h('mark', {}, text.slice(s, y))); at = y; } f.append(text.slice(at)); return f;
}
function rowOf(p, words = [], line) {
  const tags = [p.isNew && h('span', { class: 'tag ok' }, 'New'), p.archived && h('span', { class: 'tag grey' }, 'Archived'), p.copy && h('span', { class: 'tag grey' }, 'Duplicate copy'), !p.archived && !p.image && h('span', { class: 'tag' }, 'No photo'), !p.archived && !p.barcode && h('span', { class: 'tag' }, 'No barcode')];
  const codeHit = p.barcode && words.some(w => /^\d{4,}$/.test(w) && p.barcode.includes(w)), oldHit = p.old && words.some(w => !p.low.includes(w) && p.old.toLowerCase().includes(w));
  const pic = photo(pics.get(p.id)); if (p.image && !pics.has(p.id)) { pic.dataset.pic = p.id; pic.classList.add('wait'); }
  return h('button', { type: 'button', class: 'row', onclick: () => go('/p/' + p.id) }, pic, h('span', {}, h('strong', {}, marked(p.name, words)), h('small', {}, line || (p.q12 ? num(p.q12) + ' sold in 12 months' : 'Not sold in 12 months')), codeHit && h('small', {}, 'Barcode ', marked(p.barcode, words)), oldHit && h('small', {}, 'Name in Odoo: ', marked(p.old, words)), tags), h('b', {}, price(p.price)));
}
async function fillPics(box) {
  const w = [...box.querySelectorAll('[data-pic]')]; for (let i = 0; i < w.length; i += 60) await getPics(w.slice(i, i + 60).map(x => +x.dataset.pic));
  for (const x of box.querySelectorAll('[data-pic]')) { const u = pics.get(+x.dataset.pic); if (u) x.replaceWith(photo(u)); else x.classList.remove('wait'); }
}
const chipBtn = (text, onclick, on) => h('button', { type: 'button', class: 'chip', 'aria-haspopup': 'dialog', 'aria-pressed': on ? 'true' : null, onclick }, text, icon('down'));
async function scanGo() { const code = await scanCamera(c => byCode.get(codeKey(c))?.name || 'New barcode'); if (code) openCode(code); }
function openCode(code) {   // a barcode was scanned outside a form
  const p = byCode.get(codeKey(code)); if (p) return go('/p/' + p.id);
  const d = sheet([h('h2', {}, 'New barcode'), h('p', { class: 'soft' }, code + ' is not on any product yet.'), h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn big pri', onclick: () => { d.close(); go('/add?code=' + encodeURIComponent(code)); } }, 'Add a new product'), h('button', { type: 'button', class: 'btn big', onclick: () => d.close() }, 'Close'))]);
}
function searchBox(onType, value = '') {
  const inp = h('input', { type: 'search', inputmode: 'search', enterkeyhint: 'search', placeholder: 'Name or barcode', 'aria-label': 'Search products', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value }), x = h('button', { type: 'button', class: 'clear', 'aria-label': 'Clear the search', hidden: !value, onclick: () => { inp.value = ''; x.hidden = true; inp.focus(); onType(''); } }, icon('x'));
  inp.oninput = () => { x.hidden = !inp.value; onType(inp.value); }; inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
  return h('div', { class: 'search' }, h('div', { class: 'box' }, icon('find'), inp, x), h('button', { type: 'button', class: 'btn pri', onclick: scanGo }, icon('scan'), 'Scan'));
}
// On the other pages the same search box opens the products list with what was typed.
const jump = () => { const b = searchBox(v => { if (!v) return; list.reset(); list.q = v; go('/products'); setTimeout(() => { const i = view.querySelector('input[type=search]'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }, 60); }); return h('div', { class: 'stick' }, b); };
async function listPage(live, args) {
  if (list.fresh) spots.delete(here); else if (list.was.has(here)) Object.assign(list, list.was.get(here)); if (args.get('c')) list.cat ||= +args.get('c'); list.fresh = false;
  nav('products'); const chips = h('div', { class: 'chips' }), picks = h('div', { class: 'chips' }), cats = h('div', { class: 'chips' }), count = h('p', { class: 'count' }), rows = h('div'), more = h('div');
  let t = 0; view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Products'), h('button', { type: 'button', class: 'btn', onclick: () => go('/vat') }, 'VAT ' + vatRate() + '%')), h('div', { class: 'stick' }, searchBox(v => { list.q = v; list.n = 40; clearTimeout(t); t = setTimeout(show, 60); }, list.q)), chips, picks, cats, count, rows, more);
  rows.replaceChildren(...skeleton(6)); let set = null, found = [];
  const T = getTree().catch(() => null);
  const show = () => {
    if (!live() || !ready) return; const words = list.q.trim().toLowerCase().split(/\s+/).filter(Boolean), q = words.length > 0;
    let base = q ? find(list.q) : all.slice();
    if (list.cat) base = base.filter(p => { const c = catChange(p.id); return c ? under(c, list.cat) : set?.has(p.id); });
    const act = base.filter(p => !p.archived && !p.copy), F = { '': q ? base : act, photo: act.filter(p => !p.image), code: act.filter(p => !p.barcode), old: base.filter(p => p.archived) }; found = F[list.show];
    if (!q || list.sort !== 'sold') { const S = { sold: bySold, name: (a, b) => a.low.localeCompare(b.low), hi: (a, b) => (b.price || 0) - (a.price || 0), lo: (a, b) => (a.price || 0) - (b.price || 0), new: (a, b) => (b.isNew || 0) - (a.isNew || 0) || b.id - a.id }; found = [...found].sort(S[list.sort]); }
    chips.replaceChildren(...[['', 'All', F['']], ['photo', 'No photo', F.photo], ['code', 'No barcode', F.code], ['old', 'Archived', F.old]].map(([k, l, r]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(list.show === k), onclick: () => { list.show = k; list.n = 40; show(); } }, l, h('b', {}, num(r.length)))));
    picks.replaceChildren(chipBtn(list.cat && tree ? tree.by.get(list.cat)?.name : 'All categories', async () => { const c = await chooseCat({ any: true, start: list.cat }); if (c == null) return; list.cat = c; list.n = 40; try { await readCat(); show(); } catch (e) { rows.replaceChildren(oops(e, draw)); } }, list.cat), chipBtn(SORT[list.sort], async () => { const v = await options('Order', Object.entries(SORT), list.sort); if (v) { list.sort = v; show(); } }));
    // the search finds categories too
    const cm = q && list.q.trim().length > 2 && tree && !list.cat ? [...tree.by.values()].filter(n => words.every(w => n.path.toLowerCase().includes(w)) && words.some(w => n.name.toLowerCase().includes(w))).sort((a, b) => a.path.length - b.path.length).slice(0, 3) : [];
    cats.hidden = !cm.length; cats.replaceChildren(...cm.map(n => h('button', { type: 'button', class: 'chip', onclick: () => go('/cats/' + n.id) }, icon('cat'), n.name, h('b', {}, num(n.sum)))));
    count.textContent = one(found.length, 'product') + (list.show === 'old' ? ', hidden from the tills' : '');
    part();
  };
  const part = () => {
    const words = list.q.trim().toLowerCase().split(/\s+/).filter(Boolean), v = list.q.trim();
    if (!found.length) { const code = /^\d{8,}$/.test(clean(v)); rows.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, v ? 'Nothing found for \u201c' + v + '\u201d' : 'Nothing here'), h('p', { class: 'soft' }, v ? 'Try fewer words' + (list.show || list.cat ? ', or take off the filters.' : '.') : ''), v && h('button', { type: 'button', class: 'btn', onclick: () => go('/add?' + (code ? 'code=' : 'name=') + encodeURIComponent(v)) }, icon('plus'), 'Add it as a new product'))); more.replaceChildren(); return; }
    rows.replaceChildren(...found.slice(0, list.n).map(p => rowOf(p, words))); more.replaceChildren(...(found.length > list.n ? [h('button', { type: 'button', class: 'btn big', onclick: () => { list.n += 40; const at = scrollY; part(); scrollTo(0, at); } }, 'Show more')] : [])); clearTimeout(part.t); part.t = setTimeout(() => fillPics(rows), 120);
  };
  const readCat = async () => { if (!list.cat) { set = null; return; } rows.replaceChildren(...skeleton(6)); await getTree(); set = await inCat(list.cat); };
  const fresh = getAll(); if (list.cat) await Promise.all([ready || fresh, readCat()]); else if (!ready) await fresh; if (!live()) return; show();
  T.then(() => live() && show()); fresh.then(() => live() && show(), () => {});
}

/* ---------- categories, stock, activity: short pages that lead to the products ---------- */
async function catsPage(id, live) {
  nav('cats'); if (!tree || (id && !ready)) view.replaceChildren(h('div', { class: 'head' }, id ? bone('50%', 28) : h('h1', {}, 'Categories')), ...skeleton(7, true)); await getTree(); if (!live()) return;
  const n = id ? tree.by.get(id) : null; if (id && !n) throw new Fail('This category was deleted.', 404);
  const row = c => h('button', { type: 'button', class: 'row two', onclick: () => go('/cats/' + c.id) }, catPic(c), h('span', {}, h('strong', {}, c.name), h('small', {}, one(c.sum, 'product') + (c.kids.length ? ', ' + num(c.kids.length) + (c.kids.length === 1 ? ' sub-category' : ' sub-categories') : ''))), h('b'), icon('right'));
  if (!n) { view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Categories'), h('button', { type: 'button', class: 'btn', onclick: () => go('/cat') }, icon('plus'), 'New category')), jump(), ...tree.tops.map(row)); return; }
  const up = n.path.split(' \u203a ').slice(0, -1).join(' \u203a '), box = h('div', {}, skeleton(4)), count = h('span', { class: 'soft' }, num(n.sum));
  view.replaceChildren(h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => cameFrom ? history.back() : swap(n.parent ? '/cats/' + n.parent : '/cats') }, icon('left'), 'Back')),
    h('div', { class: 'cathead' }, catPic(n), h('div', {}, h('h1', {}, n.name), h('p', { class: 'soft small' }, up ? 'Inside ' + up : 'Main category')), h('button', { type: 'button', class: 'btn', onclick: () => go('/cat/' + id) }, icon('pen'), 'Edit')),
    n.depth < 3 || n.kids.length ? h('div', { class: 'part' }, h('h3', {}, 'Sub-categories'), n.kids.length ? h('span', { class: 'soft' }, num(n.kids.length)) : '') : '', ...n.kids.map(row),
    n.depth < 3 ? h('button', { type: 'button', class: 'btn add', onclick: () => go('/cat?in=' + id) }, icon('plus'), 'Add a sub-category') : '',
    h('div', { class: 'part' }, h('h3', {}, n.kids.length ? 'All products in ' + n.name : 'Products'), count), n.kids.length ? '' : h('button', { type: 'button', class: 'btn add', onclick: () => go('/add?cat=' + id) }, icon('plus'), 'Add a product here'), box);
  scrollTo(0, spots.get(here) || 0);
  const [set] = await Promise.all([inCat(id), ready ? null : getAll()]); if (!live()) return; const rows = ofCat(set, id).filter(p => !p.archived && !p.copy).sort(bySold); let k = catsPage.n?.id === id ? catsPage.n.k : 40; count.textContent = num(rows.length);
  const part = () => { catsPage.n = { id, k }; box.replaceChildren(...(rows.length ? rows.slice(0, k).map(p => rowOf(p)) : [h('p', { class: 'soft empty' }, 'No products here yet.')]), rows.length > k ? h('button', { type: 'button', class: 'btn big', onclick: () => { k += 40; const at = scrollY; part(); scrollTo(0, at); } }, 'Show more') : ''); fillPics(box); }; part();
}
// New category, new sub-category and Edit category: one screen.
async function catForm(id, args, live) {
  nav(''); $('nav').hidden = true; if (!tree) view.replaceChildren(...skelForm()); await getTree(); if (!live()) return; const n = id ? tree.by.get(id) : null; if (id && !n) throw new Fail('This category was deleted.', 404);
  const p0 = n ? n.parent || 0 : +args.get('in') || 0, v = { name: n?.name || '', image: n?.image || null, color: n ? n.color || 0 : tree.by.get(p0)?.color || 0, parent: tree.by.has(p0) ? p0 : 0 }, was = JSON.stringify(v);
  const name = h('input', { class: 'in', id: 'k-name', autocomplete: 'off', autocapitalize: 'words', placeholder: 'Example: Pencil Cases', value: v.name }), err = h('p', { class: 'err', role: 'alert', hidden: true }), hint = h('p', { class: 'hint', hidden: true }), tile = h('div', { class: 'tile' }), pic = h('div'), clear = h('button', { type: 'button', class: 'btn red', onclick: () => { v.image = null; paint(); } }, icon('x'), 'Remove picture');
  const dots = h('div', { class: 'dots', role: 'group', 'aria-label': 'Colour' }), where = h('button', { type: 'button', class: 'in', onclick: async () => { const c = await chooseParent(id); if (c != null) { v.parent = c; paint(); } } });
  const paint = () => {
    pic.replaceChildren(v.image ? catPic(v, 'ph') : noPhoto('No picture yet')); clear.hidden = !v.image; tile.style.background = COLORS[v.color]?.[0] || '#fff'; tile.replaceChildren(v.image ? h('img', { src: v.image, alt: '' }) : '', h('span', {}, v.name || 'Name'));
    dots.replaceChildren(...COLORS.map(([c, t], i) => { const b = h('button', { type: 'button', class: 'dot', title: t, 'aria-label': t, 'aria-pressed': String(v.color === i), onclick: () => { v.color = i; paint(); } }); b.style.background = c; return b; }));
    where.replaceChildren(h('span', {}, v.parent ? tree.by.get(v.parent).path : 'Main category (on the first page)'), icon('right')); hint.hidden = v.name.length < 19; hint.textContent = 'This is long. The till button may cut it.';
  };
  capWords(name, () => { v.name = name.value; err.hidden = true; name.classList.remove('bad'); paint(); });
  const take = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const t = till(await createImageBitmap(f)), c = document.createElement('canvas'); c.width = c.height = 192; c.getContext('2d').drawImage(t, 0, 0, 192, 192); v.image = c.toDataURL('image/jpeg', 0.9); paint(); } catch { toast('This file is not a photo.'); } };
  const file = (cap, i, t) => h('label', { class: 'btn' }, h('input', { type: 'file', accept: 'image/*', capture: cap ? 'environment' : null, onchange: take }), icon(i), t);
  const ours = h('button', { type: 'button', class: 'btn', onclick: () => { const imgs = [...new Map(rawTree.filter(x => x.image).map(x => [x.image, x.name]))], d = sheet([h('h2', {}, 'Choose a picture'), h('div', { class: 'grid' }, imgs.map(([u, t]) => h('button', { type: 'button', 'aria-label': t, onclick: () => { v.image = u; d.close(); paint(); } }, h('img', { src: u, alt: '', loading: 'lazy' }), h('span', {}, t))))], 'tall'); } }, icon('cat'), 'Our pictures');
  const leave = () => cameFrom ? history.back() : swap(id ? '/cats/' + id : '/cats'), busyKids = n && (n.kids.length || n.sum);
  const save = e => {
    e.preventDefault(); const t = v.name = v.name.trim().replace(/\s+/g, ' '); const bad = x => { err.textContent = x; err.hidden = false; name.classList.add('bad'); name.focus(); };
    if (t.length < 2) return bad('Type a name.'); if ([...tree.by.values()].some(x => x.id !== id && (x.parent || 0) === v.parent && x.name.toLowerCase() === t.toLowerCase())) return bad('There is already a category with this name here.');
    if (id && JSON.stringify(v) === was) { toast('Nothing was changed.'); return leave(); }
    let to = id; if (id > 0) mine.cats.ch[id] = { ...mine.cats.ch[id], ...v, parent: v.parent || null }; else if (id) Object.assign(mine.cats.made.find(x => x.id === id), v, { parent: v.parent || null }); else { to = -(mine.next++); mine.cats.made.push({ id: to, ...v, parent: v.parent || null }); }
    keep(); plant(); toast(id ? 'Saved in the trial.' : t + ' was made in the trial.'); if (id) leave(); else swap('/cats/' + to);
  };
  const del = async () => { if (busyKids) return void await options2('It is not empty', [n.kids.length ? 'It still has ' + one(n.kids.length, 'sub-categor').replace(/categor(s?)$/, (_, x) => x ? 'categories' : 'category') + '.' : null, n.sum ? 'It still has ' + one(n.sum, 'product') + '.' : null, 'Move them to another category first. Then you can delete it.'].filter(Boolean));
    if (!await ask('Delete ' + n.name + '?', ['The button goes away from the till.'], 'Delete it', 'Keep it', true)) return; if (id > 0) mine.cats.ch[id] = { gone: true }; else mine.cats.made = mine.cats.made.filter(x => x.id !== id); keep(); const up = n.parent; plant(); swap(up ? '/cats/' + up : '/cats'); };
  view.replaceChildren(h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: async () => { if (JSON.stringify(v) !== was && !await ask('Leave without saving?', ['What you changed will be lost.'], 'Leave', 'Stay here', true)) return; leave(); } }, icon('left'), 'Cancel')),
    h('h1', {}, n ? 'Edit category' : v.parent ? 'New sub-category' : 'New category'),
    h('form', { novalidate: true, onsubmit: save }, h('div', { class: 'f' }, h('label', { class: 'lab', for: 'k-name' }, 'Name'), name, hint, err),
      h('div', { class: 'f' }, h('span', { class: 'lab' }, 'Picture'), h('div', { class: 'shot' }, pic, h('div', {}, ours, h('div', { class: 'half' }, file(true, 'cam', 'Photo'), file(false, 'img', 'Gallery')), clear))),
      h('div', { class: 'f' }, h('span', { class: 'lab' }, 'Colour on the till'), dots), h('div', { class: 'f' }, h('span', { class: 'lab' }, 'Place'), where),
      h('div', { class: 'f' }, h('span', { class: 'lab' }, 'How the till shows it'), tile), n ? h('div', { class: 'end' }, h('button', { type: 'button', class: 'btn red', onclick: del }, 'Delete this category')) : '', h('div', { class: 'bar' }, h('button', { type: 'submit', class: 'btn big pri' }, 'Save'))));
  paint();
}
const options2 = (title, lines) => new Promise(ok => { const d = sheet([h('h2', {}, title), h('ul', {}, lines.map(l => h('li', {}, l))), h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn big pri', onclick: () => d.close() }, 'OK'))]); d.addEventListener('close', ok); });
function chooseParent(id) {   // where a category sits: on the first page or inside one of the first two levels
  const out = [[0, 'Main category (on the first page)']], walk = n => { if (n.id === id || n.depth > 2) return; out.push([n.id, n.path]); n.kids.forEach(walk); }; tree.tops.forEach(walk); return options('Put it inside', out);
}
async function stockPage(g, live) {
  nav('stock'); const box = h('div', {}, skeleton(6)); view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Stock')), jump(), box); if (!ready) await getAll(); if (!live()) return;
  const act = all.filter(p => !p.archived && !p.copy), G = { below: ['Below zero', act.filter(p => p.total < 0)], zero: ['Zero', act.filter(p => p.total === 0)], has: ['In stock', act.filter(p => p.total > 0)] }, rows = G[g][1].sort((a, b) => b.q12 - a.q12); let n = 40;
  const part = () => { box.replaceChildren(h('div', { class: 'chips' }, Object.entries(G).map(([k, [l, r]]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === g), onclick: () => swap('/stock?g=' + k) }, l, h('b', {}, num(r.length))))), h('p', { class: 'count' }, 'The 4 shops and the warehouse together, best sellers first. Tap a product to count it.'), h('div', {}, rows.slice(0, n).map(p => { const r = rowOf(p); r.lastChild.replaceWith(h('b', { class: p.total < 0 ? 'low' : '' }, num(p.total))); return r; })), rows.length > n ? h('button', { type: 'button', class: 'btn big', onclick: () => { n += 40; const at = scrollY; part(); scrollTo(0, at); } }, 'Show more') : ''); fillPics(box); };
  part();
}
const VERB = c => c.fields?.new || c.what === 'new' ? 'added' : c.fields?.active ? (c.fields.active[1] ? 'brought back' : 'archived') : c.fields?.name ? 'renamed' : c.fields?.price ? 'changed the price of' : c.fields?.barcode ? 'changed the barcode of' : c.fields?.photo ? 'put a photo on' : 'changed';
async function activityPage(live) {
  nav('activity'); const box = h('div', {}, skeleton(6)); view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Activity')), jump(), box); if (!ready) await getAll(); const sc = await rpc('shop_changes_list', { p_from: muDay(6), p_to: muDay() }); if (!live()) return;
  const ours = [...mine.made.map(m => ({ id: m.id, at: m.at, t: 'Added in the trial' })), ...Object.entries(mine.ch).map(([id, c]) => ({ id: +id, at: c.at, t: 'Changed in the trial' }))].filter(x => byId.has(x.id)).sort((a, b) => b.at - a.at);
  const catsDone = mine.cats.made.length + Object.keys(mine.cats.ch).length, clear = h('button', { type: 'button', class: 'btn', onclick: async () => { if (await ask('Clear the trial?', ['Everything you saved in the trial goes away. Odoo is not touched.'], 'Clear it', 'Keep it', true)) { mine = { ch: {}, made: [], next: 1, cats: { made: [], ch: {} } }; keep(); pics.clear(); over(); if (rawTree) plant(); draw(); } } }, 'Clear the trial changes');
  const days = new Map(); for (const c of [...sc.rows].sort((a, b) => b.at.localeCompare(a.at))) { const d = c.at.slice(0, 10); (days.get(d) || days.set(d, []).get(d)).push(c); }
  box.replaceChildren(...(ours.length || catsDone || mine.vat ? [h('h3', {}, 'Saved in this trial'), catsDone ? h('p', { class: 'soft small' }, one(catsDone, 'category change')) : '', mine.vat ? h('button', { type: 'button', class: 'catrow', onclick: () => go('/vat') }, 'VAT: ' + mine.vat.rate + '% from ' + day(mine.vat.from)) : '', ...ours.map(x => rowOf(byId.get(x.id), [], x.t)), h('div', { class: 'end' }, clear)] : []),
    ...[...days].flatMap(([d, r]) => [h('p', { class: 'count' }, d === muDay() ? 'Today' : day(d)), ...r.map(c => { const p = byId.get(c.product_id), open = !!p; return h('button', { type: 'button', class: 'row two', disabled: !open, onclick: () => go('/p/' + c.product_id) }, photo(c.img || pics.get(c.product_id)), h('span', {}, h('strong', {}, c.name), h('small', {}, c.by + ' ' + VERB(c) + ' this, ' + c.at.slice(11, 16)), c.detail && h('small', {}, c.detail)), h('b'), open ? icon('right') : ''); })]),
    days.size ? '' : h('p', { class: 'empty soft' }, 'No changes in the last 7 days.'));
}

/* ---------- the VAT rate: one number for the whole site ---------- */
const VAT0 = 15, WITH_VAT = 2151;   // what Odoo has today, and how many active products carry it (backup of 20 Dec)
const vatRate = () => mine.vat && (mine.vat.seen || mine.vat.from <= muDay()) ? mine.vat.rate : VAT0;
function vatPage() {
  nav(''); $('nav').hidden = true; const plan = mine.vat, now = vatRate(), back = () => cameFrom ? history.back() : swap('/products');
  const top = [h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: back }, icon('left'), 'Back')), h('h1', {}, 'VAT rate'), h('div', { class: 'now' }, h('b', {}, now + '%'), h('span', { class: 'soft' }, 'used now, for every product with VAT'))];
  if (plan) {
    const on = now === plan.rate; view.replaceChildren(...top, h('div', { class: 'note plan' }, h('h3', {}, on ? plan.rate + '% is on in the trial' : plan.rate + '% starts on ' + day(plan.from)), h('ul', {}, vatSays(plan).map(t => h('li', {}, t))),
      h('div', { class: 'btns' }, on ? '' : h('button', { type: 'button', class: 'btn', onclick: () => { plan.seen = true; keep(); toast('The trial now uses ' + plan.rate + '%.'); draw(); } }, 'Try it now (trial only)'),
        h('button', { type: 'button', class: 'btn red', onclick: async () => { if (await ask('Stop this change?', ['VAT stays at ' + VAT0 + '%.'], 'Stop it', 'Keep it', true)) { mine.vat = null; keep(); draw(); } } }, on ? 'Go back to ' + VAT0 + '%' : 'Stop this change'))));
    return;
  }
  const v = { same: true }, rate = h('input', { class: 'in', id: 'x-rate', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Example: 16' }), from = h('input', { class: 'in', id: 'x-from', type: 'date', min: muDay(-1), value: muDay(-1) }), e1 = h('p', { class: 'err', role: 'alert', hidden: true }), e2 = h('p', { class: 'err', role: 'alert', hidden: true }), picks = h('div', { role: 'radiogroup', 'aria-label': 'Prices in the shop' });
  const read = () => { const t = rate.value.trim().replace('%', '').replace(',', '.'); return /^\d{1,2}(\.\d{1,2})?$/.test(t) ? +t : NaN; };
  const paint = () => {
    const n = read(), ok = n >= 0 && n <= 40, up = Math.round(395 / (1 + VAT0 / 100) * (1 + n / 100)), net = x => (395 / (1 + x / 100)).toFixed(2);
    picks.replaceChildren(...[[true, 'Keep the same prices', ok ? 'Rs 395 stays Rs 395. The shop keeps Rs ' + net(n) + ' of it, now Rs ' + net(VAT0) + '.' : 'The customer pays the same as today.'], [false, 'Change the prices with the VAT', ok ? 'Rs 395 becomes Rs ' + up + ', to the nearest rupee. The labels in the shops must change too.' : 'Every price with VAT moves. The labels in the shops must change too.']].map(([x, t, s]) =>
      h('button', { type: 'button', class: 'pick', role: 'radio', 'aria-checked': String(v.same === x), onclick: () => { v.same = x; paint(); } }, h('i'), h('span', {}, h('b', {}, t), h('small', {}, s)))));
  };
  rate.oninput = () => { e1.hidden = true; rate.classList.remove('bad'); paint(); }; from.oninput = () => { e2.hidden = true; from.classList.remove('bad'); };
  const save = async e => {
    e.preventDefault(); const n = read(), bad = (el, x, t) => { x.textContent = t; x.hidden = false; el.classList.add('bad'); el.focus(); };
    if (!(n >= 0 && n <= 40)) return bad(rate, e1, 'Type the new rate, for example 16.'); if (n === VAT0) return bad(rate, e1, 'It is already ' + VAT0 + '%.'); if (!from.value || from.value < muDay(-1)) return bad(from, e2, 'Choose tomorrow or later. The tills are open today.');
    const plan = { rate: n, from: from.value, same: v.same }; if (!await ask('VAT from ' + VAT0 + '% to ' + n + '%?', [...(Math.abs(n - VAT0) > 5 ? ['This is a big change. Is ' + n + '% right?'] : []), ...vatSays(plan)], 'Yes, change it')) return;
    mine.vat = plan; keep(); toast('Saved in the trial. Odoo is not touched.'); draw();
  };
  view.replaceChildren(...top, h('form', { novalidate: true, onsubmit: save }, h('div', { class: 'f' }, h('label', { class: 'lab', for: 'x-rate' }, 'New rate'), h('div', { class: 'pct' }, rate), e1), h('div', { class: 'f' }, h('label', { class: 'lab', for: 'x-from' }, 'Starts on'), from, h('p', { class: 'hint' }, 'It changes in the night before, when the tills are closed.'), e2),
    h('div', { class: 'f' }, h('span', { class: 'lab' }, 'Prices in the shop'), picks), h('div', { class: 'bar' }, h('button', { type: 'submit', class: 'btn big pri' }, 'Check and save')))); paint();
}
const vatSays = p => ['It starts on ' + day(p.from) + ', before the shops open.', 'About ' + num(WITH_VAT) + ' products have VAT. All of them change together.', p.same ? 'The customer pays the same prices as today.' : 'Their prices move with the VAT, to the nearest rupee.', 'Products without VAT stay as they are.', 'Old receipts keep the old VAT.'];

/* ---------- the product page ---------- */
const EMPTY = { info: {}, stock: {}, history: [] };
async function productPage(id, live) {
  nav(''); $('nav').hidden = true; if (!ready) { view.replaceChildren(...skelProduct()); await getAll(); if (!live()) return; }
  let p = byId.get(id); if (!p) { await getAll(); if (!live()) return; p = byId.get(id); } if (!p) throw new Fail('This product is not in our list.', 404);
  const ch = (id < 0 ? mine.made.find(m => m.id === id) : mine.ch[id]) || {}, saved = productPage.saved === id; productPage.saved = 0;
  const paint = (f, cat) => {
    const stock = { ...(f?.stock || {}), ...(ch.qty || {}) }, total = Object.values(stock).reduce((a, b) => a + b, 0), low = Object.keys(SHOPS).filter(s => stock[s] < 0), i = f?.info || {}, wait = () => bone(34, 16);
    const edit = (at) => go('/edit/' + id + (at ? '?at=' + at : ''));
    const fold = (kids) => { const box = h('div', { class: 'fold', hidden: true }, kids); return [e => { const b = e.currentTarget, on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(on)); box.hidden = !on; }, box]; };
    const by = Object.entries(i.by || {}).sort((a, b) => b[1].n - a[1].n), [f1, b1] = fold(by.length ? by.map(([s, v]) => h('p', {}, h('span', {}, s.replace(/ Triolet$/, '').replace('Shrimati ', '')), h('span', {}, num(v.n) + ' sold, last ' + day(v.last)))) : [h('p', {}, h('span', {}, 'Never sold'))]);
    const [f2, b2] = fold(h('ul', {}, (f?.history?.length ? f.history : [{ action: 'Nothing changed yet', at: '' }]).slice(0, 12).map(x => h('li', {}, (x.action || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) + (x.name ? ': ' + x.name : ''), h('small', {}, day(x.at))))));
    const [f3, b3] = fold([['Added to Odoo', i.made ? day(i.made) : 'Not known'], ['Sold in all', num(i.all)], ['First sold', i.first ? day(i.first) : 'Never'], ['Odoo number', id > 0 ? String(id) : 'Comes when it is in Odoo'], ...(p.old && p.old !== p.name ? [['Name in Odoo', p.old]] : []), ...(ch.cost ? [['Cost price', price(ch.cost)]] : [])].map(([a, b]) => h('p', {}, h('span', {}, a), h('span', {}, b))));
    const big = pics.get(id) || f?.image, pic = big ? h('button', { type: 'button', class: 'ph', 'aria-label': 'See the photo bigger', onclick: () => { const d = h('dialog', { class: 'zoom' }, h('img', { src: big, alt: p.name }), h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Close')); d.addEventListener('close', () => d.remove()); d.onclick = e => { if (e.target === d) d.close(); }; document.body.append(d); d.showModal(); } }, h('img', { src: big, alt: '' })) : p.image && !f ? bone(112, 112) : noPhoto();
    const miss = p.archived ? [] : [!p.image && h('button', { type: 'button', class: 'btn', onclick: () => edit('photo') }, icon('cam'), 'Add photo'), !p.barcode && h('button', { type: 'button', class: 'btn', onclick: () => edit('code') }, icon('scan'), 'Add barcode')].filter(Boolean);
    view.replaceChildren(h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => cameFrom ? history.back() : swap('/products') }, icon('left'), 'Back')),
      h('div', { class: 'hero' }, pic, h('div', {}, h('h2', {}, p.name), h('p', { class: 'price' }, price(p.price)), p.barcode && h('p', { class: 'soft small' }, 'Barcode ' + p.barcode), p.archived && h('span', { class: 'tag grey' }, 'Archived: hidden from the tills'), p.copy && h('span', { class: 'tag grey' }, 'Duplicate copy'))),
      saved ? h('div', { class: 'note' }, h('b', {}, 'Saved in the trial.'), ' In the real version Odoo would now get:', h('ul', {}, (ch.says || []).map(s => h('li', {}, s)))) : '',
      miss.length ? h('div', { class: 'miss' }, miss) : '',
      h('div', { class: 'card' },
        h('button', { type: 'button', class: 'link', onclick: () => edit('qty') }, h('span', {}, 'Stock', h('small', {}, low.length ? 'Below zero in ' + low.map(s => SHORT[s]).join(', ') + ': please count' : 'Tap to count')), h('b', { class: total < 0 ? 'low' : '' }, f ? num(total) : wait()), icon('right')),
        h('div', { class: 'shops' }, Object.entries(SHORT).map(([k, n]) => h('div', {}, h('b', { class: stock[k] < 0 ? 'low' : '' }, f ? num(stock[k] || 0) : wait()), n))),
        h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', onclick: f1 }, h('span', {}, 'Sold in 12 months', h('small', {}, f ? i.last ? 'Last sold ' + day(i.last) : 'Never sold' : bone(130, 12))), h('b', {}, num(p.q12)), icon('down')), b1,
        h('button', { type: 'button', class: 'link', disabled: !cat, onclick: () => go('/cats/' + cat.id) }, h('span', {}, 'Category', h('small', {}, cat ? cat.path !== cat.name ? 'In ' + cat.path.split(' \u203a ').slice(0, -1).join(' \u203a ') : 'See all of them' : f ? '' : bone(90, 12))), h('b', {}, cat ? cat.name : f ? 'None' : wait()), icon('right')),
        h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', onclick: f2 }, h('span', {}, 'What changed', h('small', {}, f ? f.history?.[0] ? 'Last on ' + day(f.history[0].at) : 'Nothing yet' : bone(110, 12))), h('b'), icon('down')), b2,
        h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', onclick: f3 }, h('span', {}, 'More details'), h('b'), icon('down')), b3),
      h('div', { class: 'bar' }, p.archived ? h('button', { type: 'button', class: 'btn big pri', onclick: async () => { if (await ask('Bring it back?', ['The tills will show ' + p.name + ' again, at ' + price(p.price) + '.'], 'Bring it back')) { note(id, { archived: false }, ['Show it on the tills again']); productPage.saved = id; draw(); } } }, 'Bring it back') : h('button', { type: 'button', class: 'btn big pri', onclick: () => edit() }, icon('pen'), 'Edit')));
  };
  paint(null, null);
  const c0 = ch.cat, [f, co] = await Promise.all([id > 0 ? rpc('product_full', { p_id: id }) : EMPTY, id > 0 && !c0 ? rpc('cat_of', { p_id: id }) : null, getTree()]); if (!live()) return;
  const node = c0 || co?.pos?.id; productPage.last = { id, f, cat: node }; paint(f || EMPTY, node ? tree.by.get(node) : null);
}
function note(id, change, says) {   // keep a trial change
  if (id < 0) Object.assign(mine.made.find(m => m.id === id), change, { says, at: Date.now() }); else mine.ch[id] = { ...mine.ch[id], ...change, says, at: Date.now() }; keep(); over(); if (rawTree) plant();
}

/* ---------- the form: Edit and Add are the same screen ---------- */
let form = null;
const UNITS = /^(\d+(?:[.,]\d+)?)\s*(ml|cl|l|g|gm|kg|cm|mm|m|pcs|w|v|mah)$/i, UNIT = /^(ml|cl|l|g|gm|kg|cm|mm|m|pcs|w|v|mah)$/i;
// The first letter of every word becomes a capital while typing (units after a number stay small: 380 ml).
const caps = t => t.split(/(\s+)/).map((w, i, a) => UNIT.test(w) && /\d$/.test(a[i - 2] || '') ? w.toLowerCase() : w.replace(/^([("'\/-]*)(\p{Ll})/u, (m, p, c) => p + c.toUpperCase())).join('');
function capWords(inp, then) {   // phones: the keyboard does it (autocapitalize), and it is put right when the box is left; never in the middle of a word the keyboard is still writing
  const fix = () => { const t = caps(inp.value); if (t !== inp.value) { const a = inp.selectionStart; inp.value = t; if (document.activeElement === inp) inp.setSelectionRange(a, a); } then(); };
  inp.oninput = e => e.isComposing ? then() : fix(); inp.addEventListener('compositionend', fix); inp.addEventListener('blur', fix);
}
function tidy(name, pr) {   // our way of writing a name; only a suggestion, she decides
  let n = name.trim().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/(\d)\s+(ml|cl|gm|kg|cm|mm|pcs|mah)\b/gi, '$1$2').replace(/\blecol\b/gi, 'School').replace(/^sacs?\b/i, 'Bag').replace(/\bcahier\b/gi, m => /^cahier\s+(de|d'|du|des)\b/i.test(n0(name)) ? m : 'Copybook');
  const shout = n.length > 4 && n === n.toUpperCase();
  n = n.split(' ').map((w, i) => { const u = w.match(UNITS); if (u) return u[1] + (/^l$/i.test(u[2]) ? 'L' : u[2].toLowerCase()); if (/\d/.test(w)) return w; if (w === w.toLowerCase()) return w.replace(/^[a-z]/, c => c.toUpperCase()); return shout && w.length > 3 ? w[0] + w.slice(1).toLowerCase() : w; }).join(' ');
  if (pr > 0) { const t = plain(pr).replace('.', '\\.'); n = n.replace(new RegExp('\\s*\\(?\\s*(?:rs\\.?\\s*)?' + t + '\\s*(?:rs\\.?|/-)?\\s*\\)?$', 'i'), m => m.trim() && n.length > m.length ? ' (' + plain(pr) + ')' : m); if (/^bag\s+\S+$/i.test(n)) n += ' (' + plain(pr) + ')'; }
  return n;
}
const n0 = s => s.trim();
const newPriceName = (name, was, now) => { if (!(was > 0) || !(now > 0) || Math.abs(was - now) < 0.02) return null; const t = plain(was).replace('.', '\\.'), re = new RegExp('(^|[^0-9.])' + t + '(\\s*\\)?\\s*)$'); return re.test(name) ? name.replace(re, (m, a, z) => a + plain(now) + z) : null; };
const bagCode = n => /^(?:bag|sac)\s+([A-Za-z0-9.-]+)/i.exec(n || '')?.[1]?.toLowerCase();
const guessVat = node => !node ? null : /^services$/i.test(node.top) ? null : !/books$/i.test(node.top) || /notebooks/i.test(node.top);   // books none, the rest 15%
async function formPage(id, args, live) {
  nav(''); $('nav').hidden = true; const isNew = !id; view.replaceChildren(...skelForm()); if (!ready) await getAll(); await getTree(); if (!live()) return;
  const p = isNew ? null : byId.get(id); if (!isNew && !p) throw new Fail('This product is not in our list.', 404);
  let L = productPage.last?.id === id ? productPage.last : null; const ch = (id < 0 ? mine.made.find(m => m.id === id) : mine.ch[id]) || {};
  if (!isNew && !L) { const [f, co] = await Promise.all([id > 0 ? rpc('product_full', { p_id: id }) : EMPTY, id > 0 ? rpc('cat_of', { p_id: id }) : null]); if (!live()) return; L = { id, f: f || EMPTY, cat: ch.cat || co?.pos?.id }; }
  const was = isNew ? { name: '', price: null, barcode: '', cat: 0 } : { name: p.name, price: p.price, barcode: p.barcode, cat: L.cat || 0 }, stock = { ...(L?.f.stock || {}), ...(ch.qty || {}) };
  const start = { name: was.name || args.get('name') || '', price: was.price == null ? '' : plain(was.price), barcode: was.barcode || clean(args.get('code')), cat: was.cat || (tree.by.get(+args.get('cat'))?.kids.length === 0 ? +args.get('cat') : 0), vat: ch.vat ?? null, qty: {}, cost: ch.cost ? plain(ch.cost) : '', photo: null };
  const dkey = isNew ? 'new' : String(id), draft = load('sunsik-draft', null), back = draft && draft.key === dkey && !args.get('code') && !args.get('name') ? draft.v : null;
  const v = { ...start, ...(back || {}) }; let vatHand = v.vat != null, dirty = !!back, busy = false; const oldPic = isNew ? null : pics.get(id) || L.f.image;
  const touch = () => { dirty = true; store('sunsik-draft', { key: dkey, v }) || store('sunsik-draft', { key: dkey, v: { ...v, photo: null } }); };
  let okName = ''; const E = {}, err = k => E[k] ||= h('p', { class: 'err', role: 'alert', hidden: true }), say = (k, ...t) => { const e = err(k); e.replaceChildren(...t); e.hidden = !t.length; };

  // photo
  const frame = h('div'), pickPhoto = async e => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; say('photo'); let b; try { b = await createImageBitmap(file); } catch { say('photo', 'This file is not a photo.'); return; } v.photo = till(b).toDataURL('image/jpeg', 0.92); drawPhoto(); touch(); };
  const unpic = h('button', { type: 'button', class: 'btn red', onclick: () => { v.photo = null; drawPhoto(); touch(); } }, icon('x'), 'Remove this photo');
  const drawPhoto = () => { frame.replaceChildren(bigPhoto(v.photo || oldPic)); unpic.hidden = !v.photo; }, file = (cap, i, t) => h('label', { class: 'btn' }, h('input', { type: 'file', accept: 'image/*', capture: cap ? 'environment' : null, onchange: pickPhoto }), icon(i), t); drawPhoto();
  const fPhoto = h('div', { class: 'f', id: 'at-photo' }, h('span', { class: 'lab' }, 'Photo'), h('div', { class: 'shot' }, frame, h('div', {}, file(true, 'cam', oldPic ? 'New photo' : 'Take a photo'), file(false, 'img', 'From gallery'), unpic)), err('photo'));

  // barcode
  const code = h('input', { class: 'in', id: 'x-code', inputmode: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Scan or type', value: v.barcode });
  const lookCode = () => { const c = clean(code.value), o = c && byCode.get(codeKey(c)); say('code'); code.classList.remove('bad'); if (!c) return true;
    if (/^\d{6,}\D+\d{6,}$/.test(c)) { say('code', 'These are two barcodes. Keep only one.'); code.classList.add('bad'); return false; }
    if (checkCode(c) === 'bad') { say('code', 'A barcode only has numbers and letters.'); code.classList.add('bad'); return false; }
    if (o && o.id !== id) { code.classList.add('bad'); say('code', o.archived ? 'An archived product has this barcode: ' : 'Another product has this barcode: ', h('button', { type: 'button', onclick: () => go('/p/' + o.id) }, o.name + ' (' + price(o.price) + ')'), o.archived ? '. Open it to bring it back.' : ''); return false; }
    if (checkCode(c) === 'digit') say('code', 'Check the numbers: the last one does not fit a shop barcode.'); return true; };
  const codeHint = h('p', { class: 'hint', role: 'status' }), setCode = c => { code.value = v.barcode = clean(c); touch(); lookCode(); };
  code.oninput = () => { const c = clean(code.value), had = c !== code.value; if (had) code.value = c; v.barcode = c; touch(); say('code'); codeHint.textContent = had ? 'A barcode has no spaces, so the space was taken out.' : ''; code.classList.remove('bad'); }; code.onblur = () => { code.value = clean(code.value); lookCode(); };
  const fCode = h('div', { class: 'f', id: 'at-code' }, h('label', { class: 'lab', for: 'x-code' }, 'Barcode ', h('i', {}, '(recommended)')), h('div', { class: 'pair' }, code, h('button', { type: 'button', class: 'btn pri', onclick: async () => { const c = await scanCamera(x => { const o = byCode.get(codeKey(x)); return o && o.id !== id ? 'Already on ' + o.name : ''; }); if (c) setCode(c); } }, icon('scan'), 'Scan')), codeHint, err('code'), h('p', { class: 'hint' }, h('button', { type: 'button', onclick: () => { const d = sheet([h('h2', {}, 'How to scan well'), scanTips(), h('ul', {}, ['Hold the phone still, about a hand away.', 'Not sharp? Tap the box in the camera picture.', 'Turn the product if the light shines on the barcode.', 'If it is on a bag or a soft packet, make it flat with your fingers.', 'If it is torn, type the numbers under the bars.'].map(t => h('li', {}, t))), h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn big pri', onclick: () => d.close() }, 'OK'))]); } }, 'How to scan well')));

  // price
  const money = s => { const n = Number(String(s).trim().replace(/^rs\.?\s*/i, '').replace(/\s|,(?=\d{3}\b)/g, '').replace(',', '.')); return isFinite(n) && String(s).trim() ? n : NaN; };
  const pr = h('input', { class: 'in', id: 'x-price', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Example: 725', value: v.price }), wasTxt = h('span'), vatLine = h('p', { class: 'hint' }), sugPrice = h('div'), fPrice = h('div', { class: 'f' }, h('label', { class: 'lab', for: 'x-price' }, 'Price in the shop'), h('div', { class: 'rs' }, pr, wasTxt), err('price'), vatLine, sugPrice);
  pr.oninput = () => { v.price = pr.value; say('price'); pr.classList.remove('bad'); touch(); sugAt = sugPrice; hints(); };

  // name
  const name = h('input', { class: 'in', id: 'x-name', autocomplete: 'off', placeholder: 'Example: Bag 1234 (790)', autocapitalize: 'words', value: v.name }), sug = h('div'), twin = h('div');
  let sugAt = sug;   // the suggestion shows under the box she is typing in, so nothing above moves
  capWords(name, () => { if (v.name === name.value) return; v.name = name.value; say('name'); name.classList.remove('bad'); touch(); sugAt = sug; hints(); });
  const twins = () => { const n = v.name.trim().toLowerCase(), b = bagCode(v.name); return n.length < 3 ? [] : all.filter(o => o.id !== id && !o.copy && (o.low === n || (b && b.length > 1 && bagCode(o.name) === b))).slice(0, 3); };
  const drawVat = now => { const ok = now > 0, net = Math.round(now / (1 + vatRate() / 100) * 100) / 100; vatLine.textContent = ok && v.vat ? vatRate() + '% VAT is worked out for you: ' + net.toFixed(2) + ' + ' + (now - net).toFixed(2) + ' VAT = ' + price(now) + '.' : ok && v.vat === false ? 'No VAT on this one. The customer pays ' + price(now) + '.' : 'Type the price the customer pays. VAT is worked out for you.'; };
  const hints = () => {
    const now = money(pr.value); wasTxt.textContent = !isNew && Math.abs(now - was.price) > 0.02 ? 'was ' + price(was.price) : '';
    const byPrice = !isNew && newPriceName(v.name, was.price, now), t = byPrice || (v.name.trim().length > 2 && v.name !== okName && (isNew || v.name !== was.name) ? tidy(v.name, now) : null);
    drawVat(now); (sugAt === sug ? sugPrice : sug).replaceChildren(); sugAt.replaceChildren(...(t && t !== v.name ? [h('div', { class: 'sug' }, h('span', {}, byPrice ? 'The price changed. Suggestion for the name:' : 'Suggestion for the name:', h('b', {}, t)), h('button', { type: 'button', class: 'btn', onclick: () => { name.value = v.name = okName = t; touch(); hints(); } }, 'Use this'))] : []));
    const tw = (isNew || v.name !== was.name) ? twins() : []; twin.replaceChildren(...tw.map(o => h('p', { class: 'hint' }, 'Already there: ', h('button', { type: 'button', onclick: () => go('/p/' + o.id) }, o.name + ', ' + price(o.price) + (o.archived ? ' (archived)' : '')))));
  };
  const fName = h('div', { class: 'f' }, h('label', { class: 'lab', for: 'x-name' }, 'Name'), name, sug, twin, err('name'));

  // category and VAT
  const noCat = h('button', { type: 'button', class: 'btn', 'aria-label': 'Clear the category', onclick: () => { v.cat = 0; if (!vatHand) v.vat = null; touch(); drawCat(); } }, icon('x'));
  const catBtn = h('button', { type: 'button', class: 'in', 'aria-label': 'Choose the category', onclick: async () => { const c = await chooseCat({ start: v.cat || +args.get('cat') || 0 }); if (!c) return; v.cat = c; catBtn.classList.remove('bad'); say('cat'); if (!vatHand) v.vat = guessVat(tree.by.get(c)); touch(); drawCat(); } });
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'VAT ' + vatRate() + '%' }), vatHint = h('p', { class: 'hint' });
  const drawCat = () => {
    const n = tree.by.get(v.cat); noCat.hidden = !n; drawVat(money(pr.value)); catBtn.replaceChildren(n ? h('span', {}, n.path) : h('span', { class: 'none' }, 'Choose'), icon('right'));
    seg.replaceChildren(...[[false, 'No'], [true, 'Yes']].map(([x, t]) => h('button', { type: 'button', 'aria-pressed': String(v.vat === x), onclick: () => { v.vat = x; vatHand = true; say('vat'); touch(); drawCat(); } }, t)));
    const g = guessVat(n); vatHint.textContent = !isNew && v.vat == null ? 'The real version shows what Odoo has now.' : n && g != null ? n.top + (g ? ': usually with VAT.' : ': usually no VAT.') + ' Tap to change it.' : 'You choose Yes or No, the site does the calculation.';
  };
  if (isNew && v.cat && !vatHand) v.vat = guessVat(tree.by.get(v.cat));
  const fCat = h('div', { class: 'f' }, h('span', { class: 'lab' }, 'Category'), h('div', { class: 'pair' }, catBtn, noCat), err('cat')), fVat = h('div', { class: 'f' }, h('div', { class: 'lab two' }, h('span', {}, 'VAT ' + vatRate() + '%'), h('button', { type: 'button', onclick: () => go('/vat') }, 'Change the rate')), seg, vatHint, err('vat'));

  // quantity and cost
  const fQty = h('div', { class: 'f', id: 'at-qty' }, h('span', { class: 'lab' }, 'Quantity ', h('i', {}, isNew ? 'optional' : 'fill in only the places you counted')), h('div', { class: 'card flat' }, h('div', { class: 'q h' }, h('span', {}, 'Place'), h('span', {}, isNew ? '' : 'In Odoo'), h('span', {}, isNew ? 'Quantity' : 'Counted')),
    Object.entries(SHOPS).map(([k, t]) => h('div', { class: 'q' }, h('span', {}, t), h('span', { class: stock[k] < 0 ? 'low' : '' }, isNew ? '' : num(stock[k] || 0)), h('input', { class: 'in', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Quantity: ' + t, value: v.qty[k] ?? '', oninput: e => { const x = e.target.value.trim(); if (x) v.qty[k] = x; else delete v.qty[k]; e.target.classList.toggle('bad', !!x && !/^\d{1,5}$/.test(x)); say('qty'); touch(); } })))), err('qty'));
  const cost = h('input', { class: 'in', id: 'x-cost', inputmode: 'decimal', autocomplete: 'off', value: v.cost, oninput: () => { v.cost = cost.value; say('cost'); touch(); } }), fCost = h('div', { class: 'f' }, h('label', { class: 'lab', for: 'x-cost' }, 'Cost price ', h('i', {}, 'optional')), h('div', { class: 'rs' }, cost), err('cost'));
  const leave = () => cameFrom ? history.back() : swap(isNew ? '/products' : '/p/' + id);
  const end = isNew ? '' : h('div', { class: 'end wide' }, h('button', { type: 'button', class: 'btn red', onclick: async () => { if (!await ask('Archive ' + p.name + '?', ['The tills will not show it any more. Nothing is deleted, and you can bring it back.'], 'Archive it', 'Keep it', true)) return; store('sunsik-draft', null); note(id, { archived: true }, ['Hide it from the tills (archive)']); done(id); } }, 'Archive this product'), h('p', { class: 'hint' }, 'Hides it from the tills. You can bring it back.'));
  const bad = h('div', { class: 'note warn', hidden: true, role: 'alert' }), saveBtn = h('button', { type: 'submit', class: 'btn big pri' }, 'Save');
  const done = to => { productPage.saved = to; productPage.last = null; if (!isNew && cameFrom === '/p/' + to) history.back(); else swap('/p/' + to); };

  async function save(e) {
    e?.preventDefault(); if (busy) return; const now = money(pr.value), c = money(cost.value), n = v.name.trim().replace(/\s+/g, ' '); let first = null; const no = (k, el, t) => { say(k, t); el.classList?.add('bad'); first ||= el; };
    if (!(now > 0)) no('price', pr, 'Type the price the customer pays, for example 725.'); if (n.length < 2) no('name', name, 'Type a name.'); if (isNew && !v.cat) no('cat', catBtn, 'Choose a category.'); if (isNew && v.vat == null) no('vat', seg, 'Choose Yes or No.');
    if (Object.values(v.qty).some(x => !/^\d{1,5}$/.test(x))) no('qty', fQty.querySelector('.bad') || fQty, 'A quantity is a whole number, for example 6.'); if (cost.value.trim() && !(c >= 0)) no('cost', cost, 'Type a number, or leave it empty.'); if (!lookCode()) first ||= code;
    if (first) { first.focus?.(); first.scrollIntoView({ block: 'center' }); return; }
    const w = []; if (isNew || n !== was.name) for (const o of twins()) w.push(o.name + ' already exists at ' + price(o.price) + '. Is this a different product?');
    if (v.barcode && v.barcode !== was.barcode && checkCode(v.barcode) === 'digit') w.push('The last number of barcode ' + v.barcode + ' does not fit. Is it typed right?');
    if (!isNew && was.barcode && !v.barcode) w.push('The barcode ' + was.barcode + ' will be taken off.');
    if (!isNew && was.price > 0 && (now < was.price * 0.6 || now > was.price * 2)) w.push('The price goes from ' + price(was.price) + ' to ' + price(now) + '.');
    if (c > 0 && c >= now) w.push('The cost price is not lower than the shop price.'); if (isNew && !v.photo) w.push('There is no photo yet.');
    if (w.length && !await ask('Please check', w, 'Save')) return;
    busy = true; saveBtn.disabled = true; saveBtn.textContent = 'Saving\u2026'; bad.hidden = true;
    try { await rpc('search_pics', { p_ids: [] }); }   // the trial only asks: is there internet? The real Save writes to Odoo and reads it back.
    catch (x) { $('toast').classList.remove('on'); bad.replaceChildren(h('b', {}, 'Oops, not saved yet.'), ' What you typed is kept on this phone.', h('ul', {}, why(x)[1].filter(t => !/opens by itself/.test(t)).map(t => h('li', {}, t))), x.status > 0 ? errCode(x) : ''); bad.hidden = false; busy = false; saveBtn.disabled = false; saveBtn.textContent = 'Try again'; return; }
    const qty = Object.fromEntries(Object.entries(v.qty).map(([k, x]) => [k, +x])), node = tree.by.get(v.cat), says = [];
    if (isNew || n !== was.name) says.push('Name: ' + n); if (isNew || Math.abs(now - was.price) > 0.02) says.push('Price: ' + (isNew ? '' : price(was.price) + ' \u2192 ') + price(now) + (v.vat ? ' (' + (now / (1 + vatRate() / 100)).toFixed(2) + ' + ' + vatRate() + '% VAT)' : ''));
    if (v.barcode !== was.barcode) says.push('Barcode: ' + (v.barcode || 'taken off')); if (!v.cat && was.cat) says.push('Category: taken off'); if (node && v.cat !== was.cat) says.push('Category: ' + node.path); if (v.vat != null && v.vat !== (ch.vat ?? null)) says.push('VAT: ' + (v.vat ? vatRate() + '%' : 'none')); if (v.photo) says.push('Photo: sharp, in our format');
    for (const [k, x] of Object.entries(qty)) says.push('Stock ' + SHOPS[k] + ': ' + (isNew ? '' : num(stock[k] || 0) + ' \u2192 ') + num(x)); if (c > 0 && c !== ch.cost) says.push('Cost price: ' + price(c));
    if (!says.length) { store('sunsik-draft', null); toast('Nothing was changed.'); leave(); return; }
    const all4 = { ...(ch.qty || {}), ...qty }, change = { name: n, price: now, barcode: v.barcode, ...(v.cat && { cat: v.cat, catWas: ch.catWas ?? (isNew ? 0 : was.cat) }), ...(v.vat != null && { vat: v.vat }), ...(v.photo && { photo: v.photo }), ...(c > 0 && { cost: c }), ...(Object.keys(all4).length && { qty: all4, qtyWas: { ...Object.fromEntries(Object.keys(all4).map(k => [k, L?.f.stock?.[k] || 0])) } }) };
    let to = id; if (isNew) { to = -(mine.next++); mine.made.unshift({ id: to }); } store('sunsik-draft', null); note(to, change, says); done(to);
  }
  const f = h('form', { novalidate: true, onsubmit: save }, h('div', { class: 'form' }, fCode, fPhoto, fName, fPrice, fCat, fVat, fQty, fCost, end), h('div', { class: 'bar' }, bad, saveBtn));
  f.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } };   // Enter never saves by accident
  view.replaceChildren(h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: async () => { if (dirty && !await ask('Leave without saving?', ['What you typed will be lost.'], 'Leave', 'Stay here', true)) return; store('sunsik-draft', null); leave(); } }, icon('left'), 'Cancel')), h('h1', {}, isNew ? 'Add product' : 'Edit product'),
    back ? h('div', { class: 'note' }, 'What you typed last time is still here.', h('button', { type: 'button', class: 'btn', onclick: () => { store('sunsik-draft', null); draw(); } }, 'Start again')) : '', f);
  drawCat(); hints(); if (v.barcode && v.barcode !== was.barcode) lookCode(); form = { setCode };
  const at = args.get('at'); if (at) setTimeout(() => { const x = $('at-' + at); if (!x || !live()) return; x.scrollIntoView({ block: 'center' }); if (at === 'qty') x.querySelector('input')?.focus({ preventScroll: true }); }, 50);
}
// Choose a category step by step: a category with sub-categories opens; only the last level can be chosen (any = a filter: every level, and "All").
function chooseCat({ any = false, start = 0 } = {}) {
  return new Promise(ok => {
    let pick = null, at = tree.by.get(start) || null; if (at && !at.kids.length) at = tree.by.get(at.parent) || null;
    const flat = []; const walk = n => { flat.push(n); n.kids.forEach(walk); }; tree.tops.forEach(walk);
    const head = h('div', { class: 'top' }), rows = h('div'), inp = h('input', { class: 'in', type: 'search', placeholder: 'Search a category', 'aria-label': 'Search a category', autocomplete: 'off' }), take = id => { pick = id; d.close(); };
    const row = (n, full) => { const open = n.kids.length && !full; return h('button', { type: 'button', class: 'row two', onclick: () => open ? (at = n, show(), d.scrollTop = 0) : take(n.id) }, catPic(n), h('span', {}, h('strong', {}, n.name), full && n.parent ? h('small', {}, 'In ' + n.path.split(' \u203a ').slice(0, -1).join(' \u203a ')) : open ? h('small', {}, 'Open to choose') : ''), h('b'), open ? icon('right') : ''); };
    const show = () => {
      const w = inp.value.toLowerCase().split(/\s+/).filter(Boolean); head.replaceChildren(at && !w.length ? h('button', { type: 'button', class: 'back', onclick: () => { at = tree.by.get(at.parent) || null; show(); } }, icon('left'), 'Back') : '', h('h2', {}, at && !w.length ? at.name : 'Choose a category'));
      if (w.length) { const m = flat.filter(n => (any || !n.kids.length) && w.every(x => n.path.toLowerCase().includes(x))); rows.replaceChildren(...(m.length ? m.map(n => row(n, true)) : [h('p', { class: 'empty soft' }, 'No category with that name.')])); return; }
      rows.replaceChildren(any && !at ? h('button', { type: 'button', class: 'catrow', onclick: () => take(0) }, 'All categories') : any && at ? h('button', { type: 'button', class: 'catrow', onclick: () => take(at.id) }, 'All of ' + at.name) : '', ...(at ? at.kids : tree.tops).map(n => row(n)));
    };
    inp.oninput = show; const d = sheet([head, inp, rows], 'tall'); show(); d.addEventListener('close', () => ok(pick));
  });
}

/* ---------- start ---------- */
onUsbScan(code => { if (document.querySelector('dialog[open]')) return; if (form) { form.setCode(code); toast('Barcode ' + code); } else if (ready) openCode(code); });
addEventListener('pointerdown', readySound, { once: true });
addEventListener('storage', e => { if (e.key === 'sunsik') { session = load('sunsik', null); draw(); } });
netBar(); draw();
