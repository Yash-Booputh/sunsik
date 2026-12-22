// Trial of the new Products pages (22 Dec 2026): list + search + scan, product page, one form for Edit and Add.
// READ ONLY: only the functions in READ can be called. What is saved here stays in this browser (localStorage sunsik-try) and is shown on top of the real data.
import { till } from '../till.js?v=110';
import { scanCamera, onUsbScan, clean, codeKey, checkCode, beep, readySound } from './scan.js?v=1';
const URL_ = 'https://eslhfandovtvvugltujn.supabase.co', KEY = 'sb_publishable_po-vEhyYJqYv3h8Oa-SMSg_XpKTcnlZ';
const READ = new Set(['search_index', 'search_pics', 'product_full', 'cat_tree', 'cat_products', 'cat_of', 'shop_changes_list']);
const $ = id => document.getElementById(id), view = $('view');
const SHOPS = { SIGTR: 'Indira Gandhi Rd', SQTRI: 'Anand Square', '9Mile': '9th Mille', '8Mile': '8th Mille' }, SHORT = { SIGTR: 'Indira', SQTRI: 'Anand', '9Mile': '9th Mille', '8Mile': '8th Mille' };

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
const skeleton = n => Array.from({ length: n }, () => h('div', { class: 'bone' }));

/* ---------- login (the same login as the main site) and reading ---------- */
let session = load('sunsik', null), refreshing = null;
class Fail extends Error { constructor(m, s) { super(m); this.status = s; } }
async function send(path, body, auth = true) {
  let r; try { r = await fetch(URL_ + path, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(20000), headers: { apikey: KEY, 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + session.access_token } : {}) } }); } catch { throw new Fail('No internet.', 0); }
  const t = await r.text(); let b = null; try { b = t ? JSON.parse(t) : null; } catch { /* not JSON */ }
  if (!r.ok) throw new Fail(b?.message || b?.msg || 'Something went wrong (' + r.status + '). Try again.', r.status); return b;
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
  if (!READ.has(name)) throw new Fail('The trial page only reads.', 0);
  if (!session) throw new Fail('Please log in again.', 401); if (session.expires_at - Date.now() < 60000) await renew();
  try { return await send('/rest/v1/rpc/' + name, args); } catch (e) { if (e.status !== 401) throw e; await renew(); return send('/rest/v1/rpc/' + name, args); }
}

/* ---------- the products: one list in this browser, used by the search, the lists and the scanner ---------- */
let all = [], byId = new Map(), byCode = new Map(), loading = null, ready = false;
const pics = new Map();
let mine = load('sunsik-try', { ch: {}, made: [], next: 1 });   // what was saved in the trial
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
let tree = null; const catIds = new Map();
async function getTree() {
  if (tree) return tree; const r = await rpc('cat_tree', { p_kind: 'pos' }), by = new Map(r.nodes.map(n => [n.id, { ...n, kids: [] }]));
  for (const n of by.values()) if (n.parent && by.has(n.parent)) by.get(n.parent).kids.push(n);
  const sum = n => n.sum = (n.n || 0) + n.kids.reduce((t, k) => t + sum(k), 0), path = (n, up) => { n.path = up ? up + ' \u203a ' + n.name : n.name; n.top = up ? up.split(' \u203a ')[0] : n.name; n.kids.forEach(k => path(k, n.path)); };
  const tops = [...by.values()].filter(n => !n.parent || !by.has(n.parent)); tops.forEach(n => { sum(n); path(n, ''); });
  return tree = { by, tops };
}
async function inCat(id) {   // the products of a category and everything under it, 200 at a time
  if (catIds.has(id)) return catIds.get(id); const out = new Set(); let n = 1;
  for (let from = 0; from < n; from += 200) { const r = await rpc('cat_products', { p_kind: 'pos', p_mode: 'in', p_node: id, p_sub: true, p_from: from, p_limit: 200 }); n = r.count; r.rows.forEach(x => out.add(x.id)); if (!r.rows.length) break; }
  catIds.set(id, out); return out;
}
const catChange = id => (id < 0 ? mine.made.find(m => m.id === id) : mine.ch[id])?.cat;

/* ---------- moving between pages (the Back button of the phone works everywhere, and goes back to the same place in the list) ---------- */
const spots = new Map(); let here = '', cameFrom = '', drawNo = 0, drawing = false;
history.scrollRestoration = 'manual';
const go = to => { location.hash = to; }, swap = to => { spots.set(here, scrollY); history.replaceState(null, '', '#' + to); draw(); };
addEventListener('scroll', () => { if (here && !drawing) spots.set(here, scrollY); }, { passive: true });
addEventListener('hashchange', () => draw());
const NAV = [['products', 'box', 'Products'], ['cats', 'cat', 'Categories'], ['add', 'plus', 'Add'], ['stock', 'stock', 'Stock'], ['activity', 'act', 'Activity']];
function nav(on) {
  $('nav').hidden = !on; $('nav').replaceChildren(...NAV.map(([k, i, t]) => h('button', { type: 'button', class: k === 'add' ? 'add' : null, 'aria-current': k === on ? 'page' : null, onclick: () => k === 'add' ? go('/add' + (here.startsWith('/cats/') ? '?cat=' + here.slice(6) : list.cat && here.startsWith('/products') ? '?cat=' + list.cat : '')) : k === 'products' ? (list.reset(), list.was.delete('/products'), here === '/products' ? draw() : go('/products')) : go('/' + k) }, k === 'add' ? h('span', {}, icon(i)) : icon(i), t)));
}
async function draw() {
  const no = ++drawNo, route = location.hash.slice(1) || '/products', [path, qs] = route.split('?'), part = path.split('/'), args = new URLSearchParams(qs || '');
  document.querySelectorAll('dialog[open]').forEach(d => { if (!d.classList.contains('scan')) { d.close(); d.remove(); } });
  if (here.startsWith('/products')) list.keep();
  cameFrom = here === route ? cameFrom : here; here = route; form = null; drawing = true;
  if (!session) { nav(''); $('nav').hidden = true; view.replaceChildren(h('div', { class: 'empty' }, h('h1', {}, 'Log in first'), h('p', { class: 'soft' }, 'Log in on the main site, then come back to this page.'), h('a', { class: 'btn pri', href: '../' }, 'Open the main site'))); return; }
  const live = () => no === drawNo;
  try {
    if (part[1] === 'p') await productPage(+part[2], live);
    else if (part[1] === 'edit') await formPage(+part[2], args, live);
    else if (part[1] === 'add') await formPage(0, args, live);
    else if (part[1] === 'cats') await catsPage(+part[2] || 0, live);
    else if (part[1] === 'stock') await stockPage(args.get('g') || 'below', live);
    else if (part[1] === 'activity') await activityPage(live);
    else await listPage(live, args);
  } catch (e) { if (live()) view.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, e.status === 0 ? 'No internet' : 'This did not open'), h('p', { class: 'soft' }, e.status === 0 ? 'Check the connection, then try again.' : e.message), h('button', { class: 'btn pri', type: 'button', onclick: draw }, 'Try again'))); }
  if (live()) { scrollTo(0, spots.get(here) || 0); requestAnimationFrame(() => { if (live()) drawing = false; }); }
}

/* ---------- a window from the bottom ---------- */
function sheet(kids, cls = '') { const d = h('dialog', { class: 'sheet ' + cls }, kids); d.onclick = e => { if (e.target === d) d.close(); }; d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d; }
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
  const pic = photo(pics.get(p.id)); if (p.image && !pics.get(p.id)) pic.dataset.pic = p.id;
  return h('button', { type: 'button', class: 'row', onclick: () => go('/p/' + p.id) }, pic, h('span', {}, h('strong', {}, marked(p.name, words)), h('small', {}, line || (p.q12 ? num(p.q12) + ' sold in 12 months' : 'Not sold in 12 months')), codeHit && h('small', {}, 'Barcode ', marked(p.barcode, words)), oldHit && h('small', {}, 'Name in Odoo: ', marked(p.old, words)), tags), h('b', {}, price(p.price)));
}
async function fillPics(box) {
  const w = [...box.querySelectorAll('[data-pic]')]; for (let i = 0; i < w.length; i += 60) await getPics(w.slice(i, i + 60).map(x => +x.dataset.pic));
  for (const x of box.querySelectorAll('[data-pic]')) { const u = pics.get(+x.dataset.pic); if (u) x.replaceWith(photo(u)); }
}
function picker(label, options, cur, on) { const s = h('select', { 'aria-label': label, onchange: () => on(s.value) }, options.map(([v, t]) => h('option', { value: String(v), selected: String(v) === String(cur) }, t))); return h('div', { class: 'chip pick', 'aria-pressed': null }, options.find(([v]) => String(v) === String(cur))?.[1] || label, icon('down'), s); }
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
  let t = 0; view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Products')), h('div', { class: 'stick' }, searchBox(v => { list.q = v; list.n = 40; clearTimeout(t); t = setTimeout(show, 60); }, list.q)), chips, picks, cats, count, rows, more);
  rows.replaceChildren(...skeleton(6)); let set = null, found = [];
  const T = getTree().catch(() => null);
  const show = () => {
    if (!live() || !ready) return; const words = list.q.trim().toLowerCase().split(/\s+/).filter(Boolean), q = words.length > 0;
    let base = q ? find(list.q) : all.slice();
    if (list.cat) base = base.filter(p => { const c = catChange(p.id); return c ? tree?.by.get(c)?.path.startsWith(tree.by.get(list.cat).path) : set?.has(p.id); });
    const act = base.filter(p => !p.archived && !p.copy), F = { '': q ? base : act, photo: act.filter(p => !p.image), code: act.filter(p => !p.barcode), old: base.filter(p => p.archived) }; found = F[list.show];
    if (!q || list.sort !== 'sold') { const S = { sold: (a, b) => (b.isNew || 0) - (a.isNew || 0) || b.q12 - a.q12 || b.id - a.id, name: (a, b) => a.low.localeCompare(b.low), hi: (a, b) => (b.price || 0) - (a.price || 0), lo: (a, b) => (a.price || 0) - (b.price || 0), new: (a, b) => (b.isNew || 0) - (a.isNew || 0) || b.id - a.id }; found = [...found].sort(S[list.sort]); }
    chips.replaceChildren(...[['', 'All', F['']], ['photo', 'No photo', F.photo], ['code', 'No barcode', F.code], ['old', 'Archived', F.old]].map(([k, l, r]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(list.show === k), onclick: () => { list.show = k; list.n = 40; show(); } }, l, h('b', {}, num(r.length)))));
    const flat = []; const walk = n => { flat.push([n.id, (n.path.includes('\u203a') ? '\u2003' : '') + n.path]); n.kids.forEach(walk); }; tree?.tops.forEach(walk);
    picks.replaceChildren(picker('Category', [[0, 'All categories'], ...flat], list.cat, async v => { list.cat = +v; list.n = 40; await readCat(); show(); }), picker('Order', Object.entries(SORT), list.sort, v => { list.sort = v; show(); }));
    if (list.cat && tree) picks.firstChild.firstChild.textContent = tree.by.get(list.cat).name;
    // the search finds categories too
    const cm = q && list.q.trim().length > 2 && tree && !list.cat ? [...tree.by.values()].filter(n => words.every(w => n.path.toLowerCase().includes(w)) && words.some(w => n.name.toLowerCase().includes(w))).sort((a, b) => a.path.length - b.path.length).slice(0, 3) : [];
    cats.hidden = !cm.length; cats.replaceChildren(...cm.map(n => h('button', { type: 'button', class: 'chip', onclick: () => { list.reset(); list.cat = n.id; go('/products?c=' + n.id); } }, icon('cat'), n.name, h('b', {}, num(n.sum)))));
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
  nav('cats'); if (!tree) view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Categories')), ...skeleton(7)); await getTree(); if (!live()) return;
  const n = id ? tree.by.get(id) : null, kids = n ? n.kids : tree.tops, see = c => { list.reset(); list.cat = c.id; go('/products?c=' + c.id); };
  view.replaceChildren(n ? h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => history.back() }, icon('left'), 'Back')) : '', h('div', { class: 'head' }, h('h1', {}, n ? n.name : 'Categories')), n ? '' : jump(),
    n ? h('button', { type: 'button', class: 'row two', onclick: () => see(n) }, h('span', { class: 'ph' }, icon('box')), h('span', {}, h('strong', {}, 'All of ' + n.name)), h('b', {}, num(n.sum)), icon('right')) : '',
    ...kids.map(c => h('button', { type: 'button', class: 'row two', onclick: () => c.kids.length ? go('/cats/' + c.id) : see(c) }, photo(c.image), h('span', {}, h('strong', {}, c.name), c.kids.length > 0 && h('small', {}, one(c.kids.length, 'group') + ' inside')), h('b', {}, num(c.sum)), icon('right'))));
}
async function stockPage(g, live) {
  nav('stock'); const box = h('div', {}, skeleton(6)); view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Stock')), jump(), box); if (!ready) await getAll(); if (!live()) return;
  const act = all.filter(p => !p.archived && !p.copy), G = { below: ['Below zero', act.filter(p => p.total < 0)], zero: ['Zero', act.filter(p => p.total === 0)], has: ['In stock', act.filter(p => p.total > 0)] }, rows = G[g][1].sort((a, b) => b.q12 - a.q12); let n = 40;
  const part = () => { box.replaceChildren(h('div', { class: 'chips' }, Object.entries(G).map(([k, [l, r]]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === g), onclick: () => swap('/stock?g=' + k) }, l, h('b', {}, num(r.length))))), h('p', { class: 'count' }, 'All 4 shops together, best sellers first. Tap a product to count it.'), h('div', {}, rows.slice(0, n).map(p => { const r = rowOf(p); r.lastChild.replaceWith(h('b', { class: p.total < 0 ? 'low' : '' }, num(p.total))); return r; })), rows.length > n ? h('button', { type: 'button', class: 'btn big', onclick: () => { n += 40; const at = scrollY; part(); scrollTo(0, at); } }, 'Show more') : ''); fillPics(box); };
  part();
}
const VERB = c => c.fields?.new || c.what === 'new' ? 'added' : c.fields?.active ? (c.fields.active[1] ? 'brought back' : 'archived') : c.fields?.name ? 'renamed' : c.fields?.price ? 'changed the price of' : c.fields?.barcode ? 'changed the barcode of' : c.fields?.photo ? 'put a photo on' : 'changed';
async function activityPage(live) {
  nav('activity'); const box = h('div', {}, skeleton(6)); view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Activity')), jump(), box); if (!ready) await getAll(); const sc = await rpc('shop_changes_list', { p_from: muDay(6), p_to: muDay() }); if (!live()) return;
  const ours = [...mine.made.map(m => ({ id: m.id, at: m.at, t: 'Added in the trial' })), ...Object.entries(mine.ch).map(([id, c]) => ({ id: +id, at: c.at, t: 'Changed in the trial' }))].filter(x => byId.has(x.id)).sort((a, b) => b.at - a.at);
  const clear = h('button', { type: 'button', class: 'btn', onclick: async () => { if (await ask('Clear the trial?', ['Everything you saved in the trial goes away. Odoo is not touched.'], 'Clear it', 'Keep it', true)) { mine = { ch: {}, made: [], next: 1 }; keep(); pics.clear(); over(); draw(); } } }, 'Clear the trial changes');
  const days = new Map(); for (const c of [...sc.rows].sort((a, b) => b.at.localeCompare(a.at))) { const d = c.at.slice(0, 10); (days.get(d) || days.set(d, []).get(d)).push(c); }
  box.replaceChildren(...(ours.length ? [h('h3', {}, 'Saved in this trial'), ...ours.map(x => rowOf(byId.get(x.id), [], x.t)), h('div', { class: 'end' }, clear)] : []),
    ...[...days].flatMap(([d, r]) => [h('p', { class: 'count' }, d === muDay() ? 'Today' : day(d)), ...r.map(c => { const p = byId.get(c.product_id), open = !!p; return h('button', { type: 'button', class: 'row two', disabled: !open, onclick: () => go('/p/' + c.product_id) }, photo(c.img || pics.get(c.product_id)), h('span', {}, h('strong', {}, c.name), h('small', {}, c.by + ' ' + VERB(c) + ' this, ' + c.at.slice(11, 16)), c.detail && h('small', {}, c.detail)), h('b'), open ? icon('right') : ''); })]),
    days.size ? '' : h('p', { class: 'empty soft' }, 'No changes in the last 7 days.'));
}

/* ---------- the product page ---------- */
const EMPTY = { info: {}, stock: {}, history: [] };
async function productPage(id, live) {
  nav(''); $('nav').hidden = true; if (!ready) { view.replaceChildren(...skeleton(5)); await getAll(); if (!live()) return; }
  let p = byId.get(id); if (!p) { await getAll(); if (!live()) return; p = byId.get(id); } if (!p) throw new Fail('This product is not in our list.', 404);
  const ch = (id < 0 ? mine.made.find(m => m.id === id) : mine.ch[id]) || {}, saved = productPage.saved === id; productPage.saved = 0;
  const paint = (f, cat) => {
    const stock = { ...(f?.stock || {}), ...(ch.qty || {}) }, total = Object.values(stock).reduce((a, b) => a + b, 0), low = Object.keys(SHOPS).filter(s => stock[s] < 0), i = f?.info || {}, wait = f ? '' : '\u2026';
    const edit = (at) => go('/edit/' + id + (at ? '?at=' + at : ''));
    const fold = (kids) => { const box = h('div', { class: 'fold', hidden: true }, kids); return [e => { const b = e.currentTarget, on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(on)); box.hidden = !on; }, box]; };
    const by = Object.entries(i.by || {}).sort((a, b) => b[1].n - a[1].n), [f1, b1] = fold(by.length ? by.map(([s, v]) => h('p', {}, h('span', {}, s.replace(/ Triolet$/, '').replace('Shrimati ', '')), h('span', {}, num(v.n) + ' sold, last ' + day(v.last)))) : [h('p', {}, h('span', {}, 'Never sold'))]);
    const [f2, b2] = fold(h('ul', {}, (f?.history?.length ? f.history : [{ action: 'Nothing changed yet', at: '' }]).slice(0, 12).map(x => h('li', {}, (x.action || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) + (x.name ? ': ' + x.name : ''), h('small', {}, day(x.at))))));
    const [f3, b3] = fold([['Added to Odoo', i.made ? day(i.made) : 'Not known'], ['Sold in all', num(i.all)], ['First sold', i.first ? day(i.first) : 'Never'], ['Odoo number', id > 0 ? String(id) : 'Comes when it is in Odoo'], ...(p.old && p.old !== p.name ? [['Name in Odoo', p.old]] : []), ...(ch.cost ? [['Cost price', price(ch.cost)]] : [])].map(([a, b]) => h('p', {}, h('span', {}, a), h('span', {}, b))));
    const big = pics.get(id) || f?.image, pic = big ? h('button', { type: 'button', class: 'ph', 'aria-label': 'See the photo bigger', onclick: () => { const d = h('dialog', { class: 'zoom' }, h('img', { src: big, alt: p.name }), h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Close')); d.addEventListener('close', () => d.remove()); d.onclick = e => { if (e.target === d) d.close(); }; document.body.append(d); d.showModal(); } }, h('img', { src: big, alt: '', style: null })) : photo('');
    const miss = p.archived ? [] : [!p.image && h('button', { type: 'button', class: 'btn', onclick: () => edit('photo') }, icon('cam'), 'Add photo'), !p.barcode && h('button', { type: 'button', class: 'btn', onclick: () => edit('code') }, icon('scan'), 'Add barcode')].filter(Boolean);
    view.replaceChildren(h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => cameFrom ? history.back() : swap('/products') }, icon('left'), 'Back')),
      h('div', { class: 'hero' }, pic, h('div', {}, h('h2', {}, p.name), h('p', { class: 'price' }, price(p.price)), p.barcode && h('p', { class: 'soft small' }, 'Barcode ' + p.barcode), p.archived && h('span', { class: 'tag grey' }, 'Archived: hidden from the tills'), p.copy && h('span', { class: 'tag grey' }, 'Duplicate copy'))),
      saved ? h('div', { class: 'note' }, h('b', {}, 'Saved in the trial.'), ' In the real version Odoo would now get:', h('ul', {}, (ch.says || []).map(s => h('li', {}, s)))) : '',
      miss.length ? h('div', { class: 'miss' }, miss) : '',
      h('div', { class: 'card' },
        h('button', { type: 'button', class: 'link', onclick: () => edit('qty') }, h('span', {}, 'Stock', h('small', {}, low.length ? 'Below zero in ' + low.map(s => SHORT[s]).join(', ') + ': please count' : 'Tap to count')), h('b', { class: total < 0 ? 'low' : '' }, f ? num(total) : wait), icon('right')),
        h('div', { class: 'shops' }, Object.entries(SHORT).map(([k, n]) => h('div', {}, h('b', { class: stock[k] < 0 ? 'low' : '' }, f ? num(stock[k] || 0) : wait), n))),
        h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', onclick: f1 }, h('span', {}, 'Sold in 12 months', h('small', {}, i.last ? 'Last sold ' + day(i.last) : f ? 'Never sold' : '')), h('b', {}, num(p.q12)), icon('down')), b1,
        h('button', { type: 'button', class: 'link', disabled: !cat, onclick: () => { list.reset(); list.cat = cat.id; go('/products?c=' + cat.id); } }, h('span', {}, 'Category', h('small', {}, cat ? 'See all of them' : '')), h('b', {}, cat ? cat.name : f ? 'None' : wait), icon('right')),
        h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', onclick: f2 }, h('span', {}, 'What changed', h('small', {}, f?.history?.[0] ? 'Last on ' + day(f.history[0].at) : '')), h('b'), icon('down')), b2,
        h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', onclick: f3 }, h('span', {}, 'More details'), h('b'), icon('down')), b3),
      h('div', { class: 'bar' }, p.archived ? h('button', { type: 'button', class: 'btn big pri', onclick: async () => { if (await ask('Bring it back?', ['The tills will show ' + p.name + ' again, at ' + price(p.price) + '.'], 'Bring it back')) { note(id, { archived: false }, ['Show it on the tills again']); productPage.saved = id; draw(); } } }, 'Bring it back') : h('button', { type: 'button', class: 'btn big pri', onclick: () => edit() }, icon('pen'), 'Edit')));
  };
  paint(null, null);
  const c0 = ch.cat, [f, co] = await Promise.all([id > 0 ? rpc('product_full', { p_id: id }) : EMPTY, id > 0 && !c0 ? rpc('cat_of', { p_id: id }) : null, getTree()]); if (!live()) return;
  const node = c0 || co?.pos?.id; productPage.last = { id, f, cat: node }; paint(f || EMPTY, node ? tree.by.get(node) : null);
}
function note(id, change, says) {   // keep a trial change
  if (id < 0) Object.assign(mine.made.find(m => m.id === id), change, { says, at: Date.now() }); else mine.ch[id] = { ...mine.ch[id], ...change, says, at: Date.now() }; keep(); over();
}

/* ---------- the form: Edit and Add are the same screen ---------- */
let form = null;
const SMALL = /^(a|an|and|the|of|for|in|on|to|with|by|de|du|des|la|le|les|et|en)$/i, UNITS = /^(\d+(?:[.,]\d+)?)\s*(ml|cl|l|g|gm|kg|cm|mm|m|pcs|w|v|mah)$/i;
function tidy(name, pr) {   // our way of writing a name; only a suggestion, she decides
  let n = name.trim().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/(\d)\s+(ml|cl|gm|kg|cm|mm|pcs|mah)\b/gi, '$1$2').replace(/\blecol\b/gi, 'School').replace(/^sacs?\b/i, 'Bag').replace(/\bcahier\b/gi, m => /^cahier\s+(de|d'|du|des)\b/i.test(n0(name)) ? m : 'Copybook');
  const shout = n.length > 4 && n === n.toUpperCase();
  n = n.split(' ').map((w, i) => { const u = w.match(UNITS); if (u) return u[1] + (/^l$/i.test(u[2]) ? 'L' : u[2].toLowerCase()); if (/\d/.test(w)) return w; if (i && SMALL.test(w)) return w.toLowerCase(); if (w === w.toLowerCase()) return w.replace(/^[a-z]/, c => c.toUpperCase()); return shout && w.length > 3 ? w[0] + w.slice(1).toLowerCase() : w; }).join(' ');
  if (pr > 0) { const t = plain(pr).replace('.', '\\.'); n = n.replace(new RegExp('\\s*\\(?\\s*(?:rs\\.?\\s*)?' + t + '\\s*(?:rs\\.?|/-)?\\s*\\)?$', 'i'), m => m.trim() && n.length > m.length ? ' (' + plain(pr) + ')' : m); if (/^bag\s+\S+$/i.test(n)) n += ' (' + plain(pr) + ')'; }
  return n;
}
const n0 = s => s.trim();
const newPriceName = (name, was, now) => { if (!(was > 0) || !(now > 0) || Math.abs(was - now) < 0.02) return null; const t = plain(was).replace('.', '\\.'), re = new RegExp('(^|[^0-9.])' + t + '(\\s*\\)?\\s*)$'); return re.test(name) ? name.replace(re, (m, a, z) => a + plain(now) + z) : null; };
const bagCode = n => /^(?:bag|sac)\s+([A-Za-z0-9.-]+)/i.exec(n || '')?.[1]?.toLowerCase();
const guessVat = node => !node ? null : /^services$/i.test(node.top) ? null : !/books$/i.test(node.top) || /notebooks/i.test(node.top);   // books none, the rest 15%
async function formPage(id, args, live) {
  nav(''); $('nav').hidden = true; const isNew = !id; view.replaceChildren(...skeleton(6)); if (!ready) await getAll(); await getTree(); if (!live()) return;
  const p = isNew ? null : byId.get(id); if (!isNew && !p) throw new Fail('This product is not in our list.', 404);
  let L = productPage.last?.id === id ? productPage.last : null; const ch = (id < 0 ? mine.made.find(m => m.id === id) : mine.ch[id]) || {};
  if (!isNew && !L) { const [f, co] = await Promise.all([id > 0 ? rpc('product_full', { p_id: id }) : EMPTY, id > 0 ? rpc('cat_of', { p_id: id }) : null]); if (!live()) return; L = { id, f: f || EMPTY, cat: ch.cat || co?.pos?.id }; }
  const was = isNew ? { name: '', price: null, barcode: '', cat: 0 } : { name: p.name, price: p.price, barcode: p.barcode, cat: L.cat || 0 }, stock = { ...(L?.f.stock || {}), ...(ch.qty || {}) };
  const start = { name: was.name || args.get('name') || '', price: was.price == null ? '' : plain(was.price), barcode: was.barcode || clean(args.get('code')), cat: was.cat || +args.get('cat') || 0, vat: ch.vat ?? null, qty: {}, cost: ch.cost ? plain(ch.cost) : '', photo: null };
  const dkey = isNew ? 'new' : String(id), draft = load('sunsik-draft', null), back = draft && draft.key === dkey && !args.get('code') && !args.get('name') ? draft.v : null;
  const v = { ...start, ...(back || {}) }; let vatHand = v.vat != null, dirty = !!back, busy = false; const oldPic = isNew ? null : pics.get(id) || L.f.image;
  const touch = () => { dirty = true; store('sunsik-draft', { key: dkey, v }) || store('sunsik-draft', { key: dkey, v: { ...v, photo: null } }); };
  let okName = ''; const E = {}, err = k => E[k] ||= h('p', { class: 'err', role: 'alert', hidden: true }), say = (k, ...t) => { const e = err(k); e.replaceChildren(...t); e.hidden = !t.length; };

  // photo
  const frame = h('div'), pickPhoto = async e => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; say('photo'); let b; try { b = await createImageBitmap(file); } catch { say('photo', 'This file is not a photo.'); return; } v.photo = till(b).toDataURL('image/jpeg', 0.92); drawPhoto(); touch(); };
  const drawPhoto = () => frame.replaceChildren(photo(v.photo || oldPic)), file = (cap, i, t) => h('label', { class: 'btn' }, h('input', { type: 'file', accept: 'image/*', capture: cap ? 'environment' : null, onchange: pickPhoto }), icon(i), t); drawPhoto();
  const fPhoto = h('div', { class: 'wide', id: 'at-photo' }, h('div', { class: 'shot' }, frame, h('div', {}, file(true, 'cam', v.photo || oldPic ? 'New photo' : 'Take a photo'), file(false, 'img', 'From gallery'))), err('photo'));

  // barcode
  const code = h('input', { class: 'in', id: 'x-code', inputmode: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Scan or type', value: v.barcode });
  const lookCode = () => { const c = clean(code.value), o = c && byCode.get(codeKey(c)); say('code'); code.classList.remove('bad'); if (!c) return true;
    if (checkCode(c) === 'bad') { say('code', 'A barcode only has numbers and letters.'); code.classList.add('bad'); return false; }
    if (o && o.id !== id) { code.classList.add('bad'); say('code', o.archived ? 'An archived product has this barcode: ' : 'Another product has this barcode: ', h('button', { type: 'button', onclick: () => go('/p/' + o.id) }, o.name + ' (' + price(o.price) + ')'), o.archived ? '. Open it to bring it back.' : ''); return false; }
    if (checkCode(c) === 'digit') say('code', 'Check the numbers: the last one does not fit a shop barcode.'); return true; };
  const setCode = c => { code.value = v.barcode = clean(c); touch(); lookCode(); };
  code.oninput = () => { v.barcode = clean(code.value); touch(); say('code'); code.classList.remove('bad'); }; code.onblur = () => { code.value = clean(code.value); lookCode(); };
  const fCode = h('div', { class: 'f', id: 'at-code' }, h('label', { class: 'lab', for: 'x-code' }, 'Barcode ', h('i', {}, 'optional')), h('div', { class: 'pair' }, code, h('button', { type: 'button', class: 'btn pri', onclick: async () => { const c = await scanCamera(x => { const o = byCode.get(codeKey(x)); return o && o.id !== id ? 'Already on ' + o.name : ''; }); if (c) setCode(c); } }, icon('scan'), 'Scan')), err('code'));

  // price
  const money = s => { const n = Number(String(s).trim().replace(/^rs\.?\s*/i, '').replace(/\s|,(?=\d{3}\b)/g, '').replace(',', '.')); return isFinite(n) && String(s).trim() ? n : NaN; };
  const pr = h('input', { class: 'in', id: 'x-price', inputmode: 'decimal', autocomplete: 'off', placeholder: '725', value: v.price }), wasTxt = h('span'), fPrice = h('div', { class: 'f' }, h('label', { class: 'lab', for: 'x-price' }, 'Price in the shop'), h('div', { class: 'rs' }, pr, wasTxt), err('price'));
  pr.oninput = () => { v.price = pr.value; say('price'); pr.classList.remove('bad'); touch(); hints(); };

  // name
  const name = h('input', { class: 'in', id: 'x-name', autocomplete: 'off', placeholder: 'Bag 1234 (790)', value: v.name }), sug = h('div'), twin = h('div');
  name.oninput = () => { v.name = name.value; say('name'); name.classList.remove('bad'); touch(); hints(); };
  const twins = () => { const n = v.name.trim().toLowerCase(), b = bagCode(v.name); return n.length < 3 ? [] : all.filter(o => o.id !== id && !o.copy && (o.low === n || (b && b.length > 1 && bagCode(o.name) === b))).slice(0, 3); };
  const hints = () => {
    const now = money(pr.value); wasTxt.textContent = !isNew && Math.abs(now - was.price) > 0.02 ? 'was ' + price(was.price) : '';
    const byPrice = !isNew && newPriceName(v.name, was.price, now), t = byPrice || (v.name.trim().length > 2 && v.name !== okName && (isNew || v.name !== was.name) ? tidy(v.name, now) : null);
    sug.replaceChildren(...(t && t !== v.name ? [h('div', { class: 'sug' }, h('span', {}, byPrice ? 'The price changed. New name:' : 'Our way of writing it:', h('b', {}, t)), h('button', { type: 'button', class: 'btn', onclick: () => { name.value = v.name = okName = t; touch(); hints(); } }, 'Use this'))] : []));
    const tw = (isNew || v.name !== was.name) ? twins() : []; twin.replaceChildren(...tw.map(o => h('p', { class: 'hint' }, 'Already there: ', h('button', { type: 'button', onclick: () => go('/p/' + o.id) }, o.name + ', ' + price(o.price) + (o.archived ? ' (archived)' : '')))));
  };
  const fName = h('div', { class: 'f' }, h('label', { class: 'lab', for: 'x-name' }, 'Name'), name, sug, twin, err('name'));

  // category and VAT
  const catBtn = h('button', { type: 'button', class: 'in', 'aria-label': 'Choose the category', onclick: async () => { const c = await chooseCat(); if (!c) return; v.cat = c; catBtn.classList.remove('bad'); say('cat'); if (!vatHand) v.vat = guessVat(tree.by.get(c)); touch(); drawCat(); } });
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'VAT 15%' }), vatHint = h('p', { class: 'hint' });
  const drawCat = () => {
    const n = tree.by.get(v.cat); catBtn.replaceChildren(n ? h('span', {}, n.path) : h('span', { class: 'none' }, 'Choose'), icon('right'));
    seg.replaceChildren(...[[false, 'No'], [true, 'Yes']].map(([x, t]) => h('button', { type: 'button', 'aria-pressed': String(v.vat === x), onclick: () => { v.vat = x; vatHand = true; say('vat'); touch(); drawCat(); } }, t)));
    const g = guessVat(n); vatHint.textContent = !isNew && v.vat == null ? 'The real version shows what Odoo has now.' : n && g != null ? n.top + (g ? ': usually with VAT.' : ': usually no VAT.') + ' The shop price does not change.' : 'The shop price does not change.';
  };
  if (isNew && v.cat && !vatHand) v.vat = guessVat(tree.by.get(v.cat));
  const fCat = h('div', { class: 'f' }, h('span', { class: 'lab' }, 'Category'), catBtn, err('cat')), fVat = h('div', { class: 'f' }, h('span', { class: 'lab' }, 'VAT 15%'), seg, vatHint, err('vat'));

  // quantity and cost
  const fQty = h('div', { class: 'f', id: 'at-qty' }, h('span', { class: 'lab' }, 'Quantity ', h('i', {}, isNew ? 'optional' : 'fill in only the shops you counted')), h('div', { class: 'card flat' }, h('div', { class: 'q h' }, h('span', {}, 'Shop'), h('span', {}, isNew ? '' : 'In Odoo'), h('span', {}, isNew ? 'Quantity' : 'Counted')),
    Object.entries(SHOPS).map(([k, t]) => h('div', { class: 'q' }, h('span', {}, t), h('span', { class: stock[k] < 0 ? 'low' : '' }, isNew ? '' : num(stock[k] || 0)), h('input', { class: 'in', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Quantity in ' + t, value: v.qty[k] ?? '', oninput: e => { const x = e.target.value.trim(); if (x) v.qty[k] = x; else delete v.qty[k]; e.target.classList.toggle('bad', !!x && !/^\d{1,5}$/.test(x)); say('qty'); touch(); } })))), err('qty'));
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
    catch (x) { bad.replaceChildren(h('b', {}, 'Not saved yet.'), ' ' + (x.status === 0 ? 'There is no internet.' : x.message) + ' What you typed is kept on this phone. Press Try again when the internet is back.'); bad.hidden = false; busy = false; saveBtn.disabled = false; saveBtn.textContent = 'Try again'; return; }
    const qty = Object.fromEntries(Object.entries(v.qty).map(([k, x]) => [k, +x])), node = tree.by.get(v.cat), says = [];
    if (isNew || n !== was.name) says.push('Name: ' + n); if (isNew || Math.abs(now - was.price) > 0.02) says.push('Price: ' + (isNew ? '' : price(was.price) + ' \u2192 ') + price(now) + (v.vat ? ' (' + (now / 1.15).toFixed(2) + ' + 15% VAT)' : ''));
    if (v.barcode !== was.barcode) says.push('Barcode: ' + (v.barcode || 'taken off')); if (node && v.cat !== was.cat) says.push('Category: ' + node.path); if (v.vat != null && v.vat !== (ch.vat ?? null)) says.push('VAT: ' + (v.vat ? '15%' : 'none')); if (v.photo) says.push('Photo: sharp, in our format');
    for (const [k, x] of Object.entries(qty)) says.push('Stock ' + SHOPS[k] + ': ' + (isNew ? '' : num(stock[k] || 0) + ' \u2192 ') + num(x)); if (c > 0 && c !== ch.cost) says.push('Cost price: ' + price(c));
    if (!says.length) { store('sunsik-draft', null); toast('Nothing was changed.'); leave(); return; }
    const all4 = { ...(ch.qty || {}), ...qty }, change = { name: n, price: now, barcode: v.barcode, ...(v.cat && { cat: v.cat }), ...(v.vat != null && { vat: v.vat }), ...(v.photo && { photo: v.photo }), ...(c > 0 && { cost: c }), ...(Object.keys(all4).length && { qty: all4, qtyWas: { ...Object.fromEntries(Object.keys(all4).map(k => [k, L?.f.stock?.[k] || 0])) } }) };
    let to = id; if (isNew) { to = -(mine.next++); mine.made.unshift({ id: to }); } store('sunsik-draft', null); note(to, change, says); done(to);
  }
  const f = h('form', { novalidate: true, onsubmit: save }, h('div', { class: 'form' }, fPhoto, fCode, fPrice, fName, fCat, fVat, fCost, fQty, end), h('div', { class: 'bar' }, bad, saveBtn));
  f.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } };   // Enter never saves by accident
  view.replaceChildren(h('div', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: async () => { if (dirty && !await ask('Leave without saving?', ['What you typed will be lost.'], 'Leave', 'Stay here', true)) return; store('sunsik-draft', null); leave(); } }, icon('left'), 'Cancel')), h('h1', {}, isNew ? 'Add product' : 'Edit product'),
    back ? h('div', { class: 'note' }, 'What you typed last time is still here.', h('button', { type: 'button', class: 'btn', onclick: () => { store('sunsik-draft', null); draw(); } }, 'Start again')) : '', f);
  drawCat(); hints(); if (v.barcode && v.barcode !== was.barcode) lookCode(); form = { setCode };
  const at = args.get('at'); if (at) setTimeout(() => { const x = $('at-' + at); if (!x || !live()) return; x.scrollIntoView({ block: 'center' }); if (at === 'qty') x.querySelector('input')?.focus({ preventScroll: true }); }, 50);
}
function chooseCat() {
  return new Promise(ok => {
    let pick = null; const flat = []; const walk = n => { flat.push(n); n.kids.forEach(walk); }; tree.tops.forEach(walk); const rows = h('div'), inp = h('input', { class: 'in', placeholder: 'Type a few letters', 'aria-label': 'Find a category', autocomplete: 'off' });
    const show = () => { const w = inp.value.toLowerCase().split(/\s+/).filter(Boolean); rows.replaceChildren(...flat.filter(n => w.every(x => n.path.toLowerCase().includes(x))).map(n => { const up = n.path.split(' \u203a ').slice(0, -1).join(' \u203a '); return h('button', { type: 'button', class: 'catrow', onclick: () => { pick = n.id; d.close(); } }, n.name, up && h('small', {}, up)); })); if (!rows.children.length) rows.append(h('p', { class: 'empty soft' }, 'No category with that name.')); };
    inp.oninput = show; show(); const d = sheet([h('h2', {}, 'Category'), h('div', { class: 'f' }, inp), rows], 'tall'); d.addEventListener('close', () => ok(pick));
  });
}

/* ---------- start ---------- */
onUsbScan(code => { if (document.querySelector('dialog[open]')) return; if (form) { form.setCode(code); toast('Barcode ' + code); } else if (ready) openCode(code); });
addEventListener('pointerdown', readySound, { once: true });
addEventListener('storage', e => { if (e.key === 'sunsik') { session = load('sunsik', null); draw(); } });
draw();
