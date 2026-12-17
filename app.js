import { details, missing, label, barcodeKind } from './details.js?v=10';
// This key is made to be public. The database only answers people who are logged in and on the members list.
const URL_ = 'https://eslhfandovtvvugltujn.supabase.co', KEY = 'sb_publishable_po-vEhyYJqYv3h8Oa-SMSg_XpKTcnlZ';
const $ = id => document.getElementById(id), show = (id, on) => { $(id).hidden = !on; };
let session = JSON.parse(localStorage.getItem('sunsik') || 'null'), product = null, source = null, busy = false, lastKeep = 0, refreshing = null, members = {};

class Fail extends Error { constructor(message, status) { super(message); this.status = status; } }
async function send(path, opt = {}, auth = true) {
  let r;
  try {
    r = await fetch(URL_ + path, { ...opt, signal: AbortSignal.timeout(opt.slow ? 90000 : 20000), headers: { apikey: KEY, 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + session.access_token } : {}), ...opt.headers } });
  } catch { throw new Fail('No answer from the internet. Check your connection and try again.', 0); }
  if (opt.blob && r.ok) return r.blob();
  const text = await r.text(); let body = null; try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!r.ok) throw new Fail(body?.message || body?.msg || body?.error_description || 'Something went wrong (' + r.status + '). Try again.', r.status);
  return body;
}
function save(s) { session = s && { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Date.now() + s.expires_in * 1000, user: s.user.id }; s ? localStorage.setItem('sunsik', JSON.stringify(session)) : localStorage.removeItem('sunsik'); }
async function renew() {
  const work = async () => {
    const stored = JSON.parse(localStorage.getItem('sunsik') || 'null');            // another tab may have renewed already
    if (stored && stored.access_token !== session.access_token && stored.expires_at - Date.now() > 60000) { session = stored; return; }
    try { save(await send('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) }, false)); }
    catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { save(null); start(); throw new Fail('Please log in again.', 401); } throw e; }
  };
  refreshing ??= (navigator.locks ? navigator.locks.request('sunsik-login', work) : work()).finally(() => { refreshing = null; });
  return refreshing;
}
async function api(path, opt) {
  if (!session) throw new Fail('Please log in again.', 401);
  if (session.expires_at - Date.now() < 60000) await renew();
  try { return await send(path, opt); } catch (e) { if (e.status !== 401) throw e; await renew(); return send(path, opt); }
}
const rpc = (name, args = {}) => api('/rest/v1/rpc/' + name, { method: 'POST', body: JSON.stringify(args) });

function setPhoto(url) {
  const img = $('photo'); img.hidden = true; img.dataset.ok = ''; img.removeAttribute('src');
  $('photo-msg').textContent = url ? 'Loading the photo...' : 'No photo found';
  if (url && /^https:\/\//.test(url)) { img.dataset.url = url; img.src = url; } else { img.dataset.url = ''; if (url) $('photo-msg').textContent = 'The link must start with https://'; }
  buttons();
}
$('photo').onload = () => { $('photo').dataset.ok = '1'; show('photo', true); $('photo-msg').textContent = ''; buttons(); };
$('photo').onerror = () => { if ($('photo').dataset.url) $('photo-msg').textContent = 'This photo will not open'; buttons(); };
function buttons() { $('add').textContent = $('photo').dataset.url ? 'Change photo' : 'Add photo'; $('add').disabled = busy; $('recrop').hidden = !$('photo').dataset.ok; $('recrop').disabled = busy; facts(); for (const b of $('options').children) b.setAttribute('aria-pressed', b.dataset.name === $('name').value.trim()); $('approve').disabled = busy || !$('name').value.trim() || !$('photo').dataset.ok; $('needs').disabled = $('skip').disabled = busy; }

// Shows every detail of the original name. One that is missing from the final name becomes a button that adds it back.
function facts() {
  if (!product) return; const all = details(product.old_name), lost = new Set(missing(product.old_name, $('name').value).map(d => d.key)), box = $('facts'), state = product.id + [...lost].join();
  if (box.dataset.state === state) return; box.dataset.state = state;
  const note = document.createElement('p'); note.textContent = !all.length ? '' : lost.size ? 'Missing from the final name. Click to add:' : 'All details kept:'; note.className = lost.size ? 'lost' : '';
  box.replaceChildren(note, ...all.filter(d => !lost.size || lost.has(d.key)).map(d => {
    const el = document.createElement(lost.size ? 'button' : 'span'); el.textContent = (lost.size ? '+ ' : '') + label(d);
    if (lost.size) { el.type = 'button'; el.onclick = () => { $('name').value = $('name').value.trim() + ' ' + label(d); buttons(); }; } return el;
  }));
}

// Crop window. The box is kept as parts of the picture (0 to 1), so it stays right on any screen size.
let crop = null;
const stopped = e => { $('err').textContent = e.message; };
async function openCrop(file) {
  if (!file || busy || !product) return; $('err').textContent = '';
  let bmp; try { bmp = await createImageBitmap(file); } catch { return stopped(new Fail('This file is not a photo the page can open. Try a JPG or PNG, or paste a screenshot.')); }
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), cv = $('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
  crop = { id: product.id, x: 0, y: 0, r: 1, b: 1 }; drawBox(); if (!$('crop').open) $('crop').showModal(); $('crop-use').focus();
}
function drawBox() { const s = $('box').style, p = v => v * 100 + '%'; s.left = p(crop.x); s.top = p(crop.y); s.width = p(crop.r - crop.x); s.height = p(crop.b - crop.y); }
$('stage').onpointerdown = e => {
  if (!crop) return; e.preventDefault(); $('stage').setPointerCapture(e.pointerId);
  const rect = $('canvas').getBoundingClientRect(), at = ev => [Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width)), Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height))];
  const [sx, sy] = at(e), from = { ...crop }, full = crop.x === 0 && crop.y === 0 && crop.r === 1 && crop.b === 1, side = e.target.dataset.h || (e.target === $('box') && !full ? 'move' : 'new');
  $('stage').onpointermove = ev => {
    const [x, y] = at(ev);
    if (side === 'move') { const w = from.r - from.x, t = from.b - from.y; crop.x = Math.min(1 - w, Math.max(0, from.x + x - sx)); crop.y = Math.min(1 - t, Math.max(0, from.y + y - sy)); crop.r = crop.x + w; crop.b = crop.y + t; }
    else if (side === 'new') { if (Math.abs(x - sx) < .02 || Math.abs(y - sy) < .02) return; crop.x = Math.min(x, sx); crop.r = Math.max(x, sx); crop.y = Math.min(y, sy); crop.b = Math.max(y, sy); }
    else { if (side.includes('w')) crop.x = Math.min(x, crop.r - .04); if (side.includes('e')) crop.r = Math.max(x, crop.x + .04); if (side.includes('n')) crop.y = Math.min(y, crop.b - .04); if (side.includes('s')) crop.b = Math.max(y, crop.y + .04); }
    drawBox();
  };
  $('stage').onpointerup = $('stage').onpointercancel = () => { $('stage').onpointermove = null; };
};
$('crop-all').onclick = () => { Object.assign(crop, { x: 0, y: 0, r: 1, b: 1 }); drawBox(); };
$('crop-no').onclick = () => $('crop').close(); $('crop').onclose = () => { crop = null; $('stage').onpointermove = null; };
$('crop-use').onclick = async () => {
  const cv = $('canvas'), q = crop, x = Math.round(q.x * cv.width), y = Math.round(q.y * cv.height), w = Math.max(1, Math.round((q.r - q.x) * cv.width)), t = Math.max(1, Math.round((q.b - q.y) * cv.height));
  const out = document.createElement('canvas'); out.width = w; out.height = t; out.getContext('2d').drawImage(cv, x, y, w, t, 0, 0, w, t); $('crop').close();
  const blob = await new Promise(r => out.toBlob(r, 'image/png')); if (product?.id === q.id) addPhoto(blob);
};
$('recrop').onclick = async () => {
  if (busy || !product) return;
  const url = $('photo').dataset.url, id = product.id, b = $('recrop'); $('err').textContent = ''; busy = true; buttons(); b.textContent = 'Opening...';
  let blob = null, why = null;
  try {
    if (url.startsWith(URL_)) { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Fail('The photo did not open. Try again.'); blob = await r.blob(); }
    else blob = await api('/functions/v1/photo', { method: 'POST', body: JSON.stringify({ url }), slow: true, blob: true });   // other websites block cropping, so our own server fetches the photo
  } catch (e) { why = e; }
  busy = false; b.textContent = 'Crop'; buttons();
  if (why) { if (session) $('err').textContent = why.message + ' You can also take a screenshot of it (Windows + Shift + S) and press Ctrl+V here.'; }
  else if (product?.id === id) openCrop(blob);
};

// Shrinks the photo, then saves it under this product. The database refuses it if someone else has the product open.
async function addPhoto(file) {
  if (!file || busy || !product) return;
  const p = product; busy = true; buttons(); $('err').textContent = ''; const before = $('photo-msg').textContent; $('photo-msg').textContent = 'Adding the photo...';
  try {
    let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Fail('This file is not a photo the page can open. Try a JPG or PNG.'); }
    if (Math.max(bmp.width, bmp.height) < 180 || Math.min(bmp.width, bmp.height) < 40) throw new Fail('This photo is too small and would look blurry. Open the photo bigger on Google first, then copy it.');
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .88)); if (!blob) throw new Fail('The photo could not be read. Try another one.');
    if (!await rpc('keep_lock', { p_id: p.id })) throw new Fail('This product was released to someone else');
    lastKeep = Date.now();
    const path = p.id + '/' + crypto.randomUUID() + '.jpg';
    await api('/storage/v1/object/product-photos/' + path, { method: 'POST', body: blob, headers: { 'Content-Type': 'image/jpeg', 'cache-control': 'max-age=31536000' }, slow: true });
    busy = false; source = null; $('image').value = ''; setPhoto(URL_ + '/storage/v1/object/public/product-photos/' + path);
    const l = $('label'); l.className = 'confirmed'; l.textContent = 'Your photo';
  } catch (e) {
    busy = false; buttons(); $('photo-msg').textContent = before;
    $('err').textContent = /released to someone else/.test(e.message) ? 'You were away for a while and someone else may have this product now. Press Skip to get the next one.' : e.message;
  }
}
function useSuggestion(s) {
  $('name').value = s?.name || product.old_name; source = s?.source_url || null; $('image').value = '';
  const l = $('label'); l.className = s ? s.confidence : 'none';
  l.textContent = !s ? 'Nothing found online.' : !s.source_url ? 'Name tidied, nothing found online' : s.confidence === 'confirmed' ? 'Barcode matches' : 'Not certain, look carefully';
  if (/^https:\/\//.test(source || '')) { const k = document.createElement('a'); k.href = source; k.target = '_blank'; k.rel = 'noopener noreferrer'; k.textContent = new URL(source).hostname.replace('www.', ''); l.append(' · ', k); }
  if (s?.note) { const n = document.createElement('small'); n.textContent = s.note; l.append(n); }
  setPhoto(s?.image_url);
}
// When a newer page is published, it loads by itself between two products, never in the middle of one.
const VERSION = new URL(import.meta.url).searchParams.get('v'); let newer = null;
async function checkVersion() { try { const v = (await (await fetch('./?' + Date.now(), { cache: 'no-store' })).text()).match(/app\.js\?v=(\d+)/)?.[1]; if (+v > +VERSION) newer = v; } catch { /* try again later */ } }
setInterval(() => { if (!document.hidden) checkVersion(); }, 180000);
// With two people, Skip hands the product to the other one.
const other = () => { const o = Object.keys(members).filter(id => id !== session?.user); return o.length === 1 ? members[o[0]] : 'someone else'; };
const bothSkipped = p => { const all = Object.keys(members); return p.status === 'review' && all.length > 0 && all.every(id => (p.skipped_by || []).includes(id)); };
async function nothingLeft() {
  show('empty', true); $('waiting').textContent = ''; show('takeback', false);
  try { const n = (await api('/rest/v1/products?select=status,skipped_by&status=eq.review&limit=10000')).filter(p => p.skipped_by.includes(session.user) && !bothSkipped(p)).length; if (n && !product) { $('waiting').textContent = n + (n === 1 ? ' product you skipped is' : ' products you skipped are') + ' waiting for ' + other() + '.'; show('takeback', true); } } catch { /* only extra information */ }
}
async function next() {
  if (newer && sessionStorage.getItem('sunsik-v') !== newer) { sessionStorage.setItem('sunsik-v', newer); location.reload(); return; }
  product = null; show('card', false); show('empty', false); $('err').textContent = $('msg').textContent = '';
  try {
    const [p] = await rpc('claim_next'); refreshCounts();
    if (!p) return nothingLeft();
    const sugg = await api('/rest/v1/suggestions?select=*&order=id&product_id=eq.' + p.id);
    product = p; lastKeep = Date.now();
    $('price').textContent = p.price == null ? 'Not set' : 'Rs ' + Number(p.price).toFixed(2); const own = barcodeKind(p.barcode) === 'inhouse'; $('code').textContent = p.barcode ? p.barcode + (own ? ' (in-house code)' : '') : 'None';
    $('google').hidden = !p.barcode || own; $('google').href = 'https://www.google.com/search?q=' + encodeURIComponent(p.barcode || ''); $('gimg').href = 'https://www.google.com/search?udm=2&q=' + encodeURIComponent([own ? '' : p.barcode, sugg[0]?.name || p.old_name].filter(Boolean).join(' '));
    const from = (p.skipped_by || []).filter(id => id !== session.user); show('passed', from.length > 0); $('passed').textContent = from.length ? (members[from.at(-1)] || 'Someone') + ' skipped this one and passed it to you.' : '';
    $('note').value = ''; document.querySelector('details').open = false;
    const choice = (title, name, use) => {
      const b = document.createElement('button'), t = document.createElement('small'), n = document.createElement('span');
      b.type = 'button'; b.dataset.name = name; t.textContent = title; n.textContent = name; b.append(t, n); b.onclick = () => { use(); buttons(); }; return b;
    };
    $('options').replaceChildren(choice('Original name', p.old_name, () => { $('name').value = p.old_name; }),
      ...sugg.map((s, i) => choice(sugg.length > 1 ? 'Suggestion ' + (i + 1) : 'Suggested name', s.name, () => { if (sugg.length > 1) useSuggestion(s); else $('name').value = s.name; })));
    useSuggestion(sugg[0]);
    if (p.new_name) {                              // opened again: start from what was saved last time
      $('name').value = p.new_name; $('note').value = p.note || '';
      if (p.image_url) { source = p.source_url; setPhoto(p.image_url); }
    }
    show('card', true);
  } catch (e) { problem(e); }
}
function problem(e) {
  if (!session) return;
  if (e.status === 403) { $('err').textContent = ''; show('card', false); $('msg').textContent = 'Your login works, but your access is not switched on yet. Ask Yash to add you.'; return; }
  if (!product) { $('msg').textContent = e.message; show('empty', true); return; }
  $('err').textContent = e.message;
}
async function decide(action, said) {
  if (busy || !product) return; busy = true; buttons(); $('err').textContent = '';
  const id = product.id;
  const args = { p_id: id, p_action: action, p_name: $('name').value, p_image: action === 'approve' ? $('photo').dataset.url : null, p_source: $('image').value ? null : source, p_note: $('note').value };
  try {
    try { await rpc('decide', args); }
    catch (e) {                                  // the answer may have been lost after it was saved, so look before asking again
      if (e.status !== 0 || action === 'skip') throw e;
      const [now] = await api('/rest/v1/products?select=status,decided_by&id=eq.' + id);
      if (now?.status === 'review' || now?.decided_by !== session.user) throw e;
    }
    toast(said, action === 'skip' ? null : id);
    busy = false; await next();
  } catch (e) {
    busy = false; buttons();
    if (/released to someone else/.test(e.message)) { await next(); $('err').textContent = 'You were away for a while, so the last product went back in the queue. Nothing was saved for it.'; } else problem(e);
  }
}
async function openAgain(id) {
  if (busy) return;
  try { await rpc('open_product', { p_id: id }); product = null; tab('review'); } catch (e) { toast(e.message); if (!$('done').hidden) done(); if (!$('skipped').hidden) skipped(); }
}
function toast(text, undoId) {
  clearTimeout(toast.t); $('toast-text').textContent = text; $('undo').hidden = !undoId; show('toast', true); toast.t = setTimeout(() => show('toast', false), 6000);
  $('undo').onclick = () => { show('toast', false); openAgain(undoId); };
}
async function refreshCounts() {
  try {
    const rows = await api('/rest/v1/products?select=status,auto,skipped_by,locked_by,locked_until,old_name&limit=10000');
    const n = s => rows.filter(r => r.status === s).length, who = [];
    for (const r of rows) if (r.locked_by && r.locked_by !== session.user && new Date(r.locked_until) > new Date()) who.push((members[r.locked_by] || 'Someone') + ' is checking: ' + r.old_name.slice(0, 50));
    const both = rows.filter(bothSkipped).length; $('left').textContent = n('review') - both; $('nskipped').textContent = both; $('sorted').textContent = rows.length - n('review'); const auto = rows.filter(r => r.auto && r.status !== 'review').length; $('counts').textContent = auto + ' added automatically, ' + (n('approved') + n('applied') - auto) + ' approved by us, ' + n('needs_photo') + ' need a photo, ' + n('applied') + ' in Odoo'; $('who').textContent = who.join(' · ');
  } catch { /* the main action reports problems */ }
}
const HOW = p => p.status === 'review' ? 'Skipped by both' : p.auto ? 'Added automatically' : p.status === 'needs_photo' ? 'Needs a photo' : 'Approved by ' + (members[p.decided_by] || 'someone');
let shown = 60;
function row(p) {
  const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), s = document.createElement('strong'), m = document.createElement('small'); let i;
  if (p.image_url) { i = document.createElement('img'); i.src = p.image_url; i.alt = ''; i.loading = 'lazy'; } else { i = document.createElement('span'); i.className = 'noimg'; }
  s.textContent = p.new_name || p.old_name; m.textContent = HOW(p) + (p.status === 'applied' ? ' · In Odoo' : ''); t.append(s, m); b.append(i, t); b.onclick = () => detail(p); li.append(b); return li;
}
async function skipped() {
  try {
    const rows = (await api('/rest/v1/products?select=*&status=eq.review&order=rank&limit=10000')).filter(bothSkipped);
    const found = rows.length ? await api('/rest/v1/suggestions?select=product_id,name,image_url,source_url&order=id&product_id=in.(' + rows.map(p => p.id).join() + ')') : [];
    $('skipped-text').textContent = rows.length ? 'Open one when you know what it is.' : 'Nothing here. A product comes here when you both skip it.';
    $('skipped-list').replaceChildren(...rows.map(p => { const s = found.find(s => s.product_id === p.id); return row({ ...p, new_name: p.new_name || s?.name, image_url: p.image_url || s?.image_url, source_url: p.source_url || s?.source_url }); }));
  } catch (e) { $('skipped-text').textContent = e.message; }
}
async function done() {
  const q = $('find').value.trim().toLowerCase(), f = $('only').value;
  try {
    const rows = (await api('/rest/v1/products?select=*&status=neq.review&order=decided_at.desc,rank&limit=10000')).filter(p => (!f || (f === 'auto' ? p.auto : f === 'us' ? !p.auto && p.status !== 'needs_photo' : p.status === f)) && (!q || [p.new_name, p.old_name, p.barcode].join(' ').toLowerCase().includes(q)));
    $('list').replaceChildren(...rows.slice(0, shown).map(row));
    show('more', rows.length > shown);
    if (!rows.length) { const li = document.createElement('li'); li.textContent = q || f ? 'Nothing matches that.' : 'Nothing here yet.'; $('list').append(li); }
  } catch (e) { $('list').textContent = e.message; }
}
async function detail(p) {
  $('d-img').hidden = !p.image_url; $('d-none').hidden = !!p.image_url; p.image_url ? $('d-img').src = p.image_url : $('d-img').removeAttribute('src');
  $('d-name').textContent = p.new_name || p.old_name; $('d-change').textContent = p.status === 'review' ? 'Do it now' : p.status === 'needs_photo' ? 'Add photo' : 'Change'; $('d-change').hidden = p.status === 'applied';
  let found = null; try { found = await api('/rest/v1/suggestions?select=image_url&product_id=eq.' + p.id); } catch { /* shown without it */ }
  const online = found?.some(s => s.image_url), ours = p.image_url?.startsWith(URL_), site = p.source_url || p.image_url, host = !ours && site ? new URL(site).hostname.replace('www.', '') : '';
  const photo = ours ? 'Added by us.' + (found ? online ? ' It replaced the one found online.' : ' None was found online.' : '') : p.image_url ? 'Found online: ' + host : 'Still needed.' + (found && !online ? ' None was found online.' : '');
  const rows = [['Original name', p.old_name], ['Photo', photo], ['Sorted', HOW(p) + (p.auto ? ' (the barcode matched)' : '') + (p.status === 'needs_photo' && members[p.decided_by] ? ', sent by ' + members[p.decided_by] : '')], ['Date', p.decided_at ? new Date(p.decided_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''],
    ['Barcode', p.barcode ? p.barcode + (barcodeKind(p.barcode) === 'inhouse' ? ' (in-house code)' : '') : 'None'], ['Price', p.price == null ? 'Not set' : 'Rs ' + Number(p.price).toFixed(2)], ['Category', p.category], ['Note', p.note], ['Odoo', p.status === 'applied' ? 'Updated' : 'Not updated yet']];
  $('d-list').replaceChildren(...rows.filter(r => r[1]).flatMap(([k, v]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = k; y.textContent = v; return [x, y]; }));
  $('d-change').onclick = () => { $('detail').close(); openAgain(p.id); }; if (!$('detail').open) $('detail').showModal();
}
function tab(which) { for (const t of ['review', 'done', 'skipped']) { show(t, t === which); t === which ? $('tab-' + t).setAttribute('aria-current', 'page') : $('tab-' + t).removeAttribute('aria-current'); } if (which === 'done') done(); else if (which === 'skipped') { skipped(); refreshCounts(); } else if (!product) next(); else refreshCounts(); }
async function start() {
  show('login', !session); show('nav', !!session); show('review', false); show('done', false); show('skipped', false); product = null;
  if (!session) return $('email').focus();
  try { members = Object.fromEntries((await api('/rest/v1/members?select=user_id,name')).map(m => [m.user_id, m.name])); } catch { /* names are optional */ }
  if (session) tab('review');
}
function active() { if (product && !busy && session && Date.now() - lastKeep > 60000) { lastKeep = Date.now(); rpc('keep_lock', { p_id: product.id }).catch(() => { lastKeep = 0; }); } }

$('login').onsubmit = async e => {
  e.preventDefault(); $('login-error').textContent = ''; const b = $('login').querySelector('button'); b.disabled = true;
  try { save(await send('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: $('email').value.trim(), password: $('password').value }) }, false)); $('password').value = ''; await start(); }
  catch (x) { $('login-error').textContent = x.status === 400 ? 'Wrong email or password.' : x.message; } finally { b.disabled = false; }
};
$('logout').onclick = async () => { try { await api('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { /* log out here anyway */ } save(null); start(); };
$('approve').onclick = () => decide('approve', 'Approved'); $('needs').onclick = () => decide('needs_photo', 'Sent for a shop photo'); $('skip').onclick = () => decide('skip', (product?.skipped_by || []).some(id => id !== session.user) ? 'You both skipped it. It is now in Skipped.' : 'Skipped. It goes to ' + other() + '.');
$('name').oninput = buttons; $('image').onchange = () => setPhoto($('image').value.trim()); $('again').onclick = next; $('takeback').onclick = async () => { try { await rpc('take_back_skipped'); await next(); } catch (e) { problem(e); } };
$('tab-review').onclick = () => tab('review'); $('tab-done').onclick = () => tab('done'); $('tab-skipped').onclick = () => tab('skipped'); $('only').onchange = () => { shown = 60; done(); }; $('more').onclick = () => { shown += 60; done(); }; $('d-close').onclick = () => $('detail').close();
$('add').onclick = () => $('file').click(); $('file').onchange = () => { openCrop($('file').files[0]); $('file').value = ''; };
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f && !$('review').hidden) { e.preventDefault(); openCrop(f); } });
for (const t of ['dragover', 'drop']) addEventListener(t, e => { e.preventDefault(); if (t === 'drop' && !$('review').hidden) openCrop([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
$('find').oninput = () => { clearTimeout(done.t); done.t = setTimeout(done, 300); };
for (const ev of ['pointerdown', 'keydown', 'pointermove', 'scroll']) addEventListener(ev, active, { passive: true });
const net = () => show('offline', !navigator.onLine); addEventListener('online', net); addEventListener('offline', net); net();
setInterval(() => { if (session && !document.hidden && !$('review').hidden) refreshCounts(); }, 30000);
start();
