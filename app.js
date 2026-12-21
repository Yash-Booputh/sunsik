import { details, missing, label, barcodeKind } from './details.js?v=110';
import { initCats } from './cats.js?v=110';
import { till } from './till.js?v=110';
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
// v97 (Yash: a name changed did not show on Upload until a refresh): every change that can reach Odoo marks the Upload list stale;
// it is drawn again by itself (or only its badge, on other pages) a moment after the save.
const SYNC_WRITES = /^(decide|decide_dup|decide_quick|undo_quick|quick_photo|set_price_barcode|save_count|cat_save|cat_assign_set|cat_remove|cat_undo|cat_order|dup_leave_out|dup_put_back|reopen_dup)$/;
const rpc = (name, args = {}) => api('/rest/v1/rpc/' + name, { method: 'POST', body: JSON.stringify(args) }).then(r => { if (SYNC_WRITES.test(name)) { syncStale(); qPatch(name, args); } return r; });
function syncStale() {
  clearTimeout(syncStale.t);
  syncStale.t = setTimeout(() => { if (sessionStorage.getItem('sunsik-at') === 'sync' && yView === 'wait') syncList(); else rpc('odoo_pending', { p_type: 'archive', p_from: 0 }).then(r => r && syncBadge(r.counts)).catch(() => {}); }, 1200);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && session && sessionStorage.getItem('sunsik-at') === 'sync' && yView === 'wait') syncList(); });

function setPhoto(url) {
  const img = $('photo'); img.hidden = true; img.dataset.ok = ''; img.removeAttribute('src');
  $('photo-msg').textContent = url ? 'Loading the photo...' : 'No photo yet';
  if (url && /^https:\/\//.test(url)) { img.dataset.url = url; img.src = url; } else { img.dataset.url = ''; if (url) $('photo-msg').textContent = 'The link must start with https://'; }
  markFound(); buttons();
}
$('photo').onload = () => { $('photo').dataset.ok = '1'; show('photo', true); $('photo-msg').textContent = ''; buttons(); };
$('photo').onerror = () => { if ($('photo').dataset.url) $('photo-msg').textContent = 'This photo will not open'; buttons(); };
const BACK_NAME = { home: 'Dashboard', sales: 'Sales', browse: 'Products', cats: 'Categories', quick: 'Check products', dups: 'Duplicates', skipped: 'Skipped', stock: 'Stock', archive: 'Archive', sync: 'Upload', act: 'Activity' };
const opened = () => !!(backTo && product && backTo.id === product.id);
function buttons() { const cb = opened(); show('cancel-open', cb); if (cb) $('cancel-where').textContent = 'Cancel, back to ' + (BACK_NAME[backTo.tab] || 'Dashboard'); $('add').textContent = $('photo').dataset.url ? 'Change photo' : 'Add photo'; $('add').disabled = busy; $('recrop').hidden = !$('photo').dataset.ok; $('recrop').disabled = busy; facts(); for (const b of $('options').children) b.setAttribute('aria-pressed', b.dataset.name === $('name').value.trim()); $('approve').disabled = busy || !$('name').value.trim() || !$('photo').dataset.ok; $('needs').disabled = busy; show('needs', !$('photo').dataset.url);   /* v109 (Yash): Needs a photo only when there is no photo */ if ($('skip')) $('skip').disabled = busy; }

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
let crop = null, texts = [], picked = null, lastEdit = null;
const stopped = e => { $('err').textContent = e.message; };
async function openCrop(file, again, forQ, gen) {
  if (!file || (forQ ? forQ.adding || quickBusy : busy || !product)) return; $(forQ ? 'q-err' : 'err').textContent = '';
  let bmp; try { bmp = await createImageBitmap(file); } catch { const m = 'This file is not a photo the page can open. Try a JPG or PNG, or paste a screenshot.'; return forQ ? void ($('q-err').textContent = m) : stopped(new Fail(m)); }
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), cv = $('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
  const cid = forQ ? 'q' + forQ.id : product.id; crop = again ? { ...again.crop, id: cid } : { id: cid, x: 0, y: 0, r: 1, b: 1 }; crop.file = file; crop.q = forQ || null; drawBox();
  texts = again ? again.texts.map(t => ({ ...t })) : []; picked = null; $('crop-gen').checked = again ? !!again.gen : !!gen; genShow(); if (!$('crop').open) $('crop').showModal(); drawTexts(); $('crop-use').focus();
  document.fonts.load('700 40px "Plus Jakarta Sans"').then(drawTexts).catch(() => {});
}
// Text on the photo: place and size are kept as parts of the picture too. Long text shrinks so it never runs off the kept part.
const ruler = document.createElement('canvas').getContext('2d'), FONT = '"Plus Jakarta Sans",sans-serif';
function textSize(t) { ruler.font = '700 100px ' + FONT; return Math.min(t.size, (crop.r - crop.x) * .96 / (Math.max(1, ruler.measureText(t.text).width) / 100)); }
function drawTexts() {
  if (!crop) return; const wide = $('canvas').getBoundingClientRect().width; for (const n of [...$('stage').querySelectorAll('.tx')]) if (!texts.some(t => t.el === n)) n.remove();
  for (const t of texts) {
    if (!t.el || !t.el.isConnected) { t.el = document.createElement('span'); t.el.className = 'tx'; $('stage').append(t.el); }
    t.el.textContent = t.text; t.el.classList.toggle('on', t === picked); const s = t.el.style; s.left = t.x * 100 + '%'; s.top = t.y * 100 + '%'; s.color = t.color; s.fontSize = textSize(t) * wide + 'px';
  }
  show('text-tools', !!picked); $('text-more').disabled = !picked; if (document.activeElement !== $('text') || !picked) $('text').value = picked ? picked.text : '';
  for (const d of $('dots').children) d.setAttribute('aria-pressed', !!picked && picked.color === d.dataset.c);
}
window.addEventListener('resize', drawTexts);
$('text').oninput = () => {
  const v = $('text').value; if (!crop) return;
  if (picked) { picked.text = v; if (!v.trim()) { texts = texts.filter(t => t !== picked); picked = null; } }
  else if (v.trim()) { const n = texts.length, last = texts[n - 1]; picked = { text: v, x: (crop.x + crop.r) / 2, y: crop.y + (crop.b - crop.y) * Math.max(.12, .88 - n * .14), size: last?.size || (crop.r - crop.x) * .1, color: last?.color || '#000000' }; texts.push(picked); }
  drawTexts();
};
$('text').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('text').blur(); } };
$('text-more').onclick = () => { picked = null; $('text').value = ''; drawTexts(); $('text').focus(); };
$('dots').onclick = e => { if (picked && e.target.dataset.c) { picked.color = e.target.dataset.c; drawTexts(); } };
const grow = k => { if (picked) { picked.size = Math.min(.6, Math.max(.02, textSize(picked) * k)); drawTexts(); } }; $('text-less').onclick = () => grow(1 / 1.15); $('text-big').onclick = () => grow(1.15);
$('text-del').onclick = () => { texts = texts.filter(t => t !== picked); picked = null; drawTexts(); };
function drawBox() { const s = $('box').style, p = v => v * 100 + '%'; s.left = p(crop.x); s.top = p(crop.y); s.width = p(crop.r - crop.x); s.height = p(crop.b - crop.y); genShow(); drawTexts(); }
// GENERAL IMAGE band: shown on the crop box while editing; on the saved photo it is added under the picture, so it never hides the product.
function genShow() { const on = !!crop && $('crop-gen').checked; $('box-gen').hidden = !on; if (on) $('box-gen').style.fontSize = Math.max(9, (crop.r - crop.x) * $('canvas').getBoundingClientRect().width * .075) + 'px'; }
$('crop-gen').onchange = genShow;
async function withBand(blob) {
  const bmp = await createImageBitmap(blob), w = bmp.width, h = bmp.height, band = Math.max(36, Math.round(Math.min(w, h * 1.4) * .14)), c = document.createElement('canvas'); c.width = w; c.height = h + band;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0); bmp.close(); g.fillStyle = '#e8684a'; g.fillRect(0, h, w, band);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 100px ' + FONT; const k = Math.min(band * .58 / 100, w * .9 / g.measureText('GENERAL IMAGE').width); g.font = '800 ' + Math.floor(100 * k) + 'px ' + FONT; g.fillText('GENERAL IMAGE', w / 2, h + band / 2 + 1);
  const out = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); if (!out) throw new Fail('The band could not be added. Try again.'); return out;
}
// Saves a photo of a product: the clean one, and with gen also <same name>-g.jpg with the band (the one shown and used). Returns the URL to use.
async function savePhoto(id, file, gen) {
  const blob = await shrink(file), name = id + '/' + crypto.randomUUID(), up = (path, b) => api('/storage/v1/object/product-photos/' + path, { method: 'POST', body: b, headers: { 'Content-Type': 'image/jpeg', 'cache-control': 'max-age=31536000' }, slow: true });
  await up(name + '.jpg', blob);
  // The photo for Odoo's till, made exactly like the Odoo upload does (site/till.js): <name>-till.jpg, square 512, with the till's own GENERAL IMAGE band when it is a general image.
  try { const bmp = await createImageBitmap(blob), c = till(bmp, !!gen); bmp.close(); const t = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)); if (t) await up(name + '-till.jpg', t); } catch { /* the upload to Odoo can still make it from the clean photo */ }
  if (!gen) return URL_ + '/storage/v1/object/public/product-photos/' + name + '.jpg';
  await up(name + '-g.jpg', await withBand(blob)); return URL_ + '/storage/v1/object/public/product-photos/' + name + '-g.jpg';
}
// A photo chosen by its link (Google photos, link box, Claude's picks) is saved in our storage with its till copy before it is approved (v58):
// the site and Odoo never depend on another website. Pasted or added photos are already ours.
const ours = url => !url || url.startsWith(URL_ + '/storage/');
async function keepCopy(id, url) {
  if (ours(url)) return url; let blob;
  try { blob = await api('/functions/v1/photo', { method: 'POST', body: JSON.stringify({ url }), slow: true, blob: true }); } catch { throw new Fail('This photo cannot be saved from its website. Copy the photo itself (right click, Copy image) and paste it here.'); }
  return savePhoto(id, blob, false);
}
const cleanOf = url => /\/[0-9a-f-]{36}-g\.jpg$/.test(url || '') ? url.replace(/-g\.jpg$/, '.jpg') : null;
$('stage').onpointerdown = e => {
  if (!crop) return; e.preventDefault(); $('stage').setPointerCapture(e.pointerId);
  const rect = $('canvas').getBoundingClientRect(), at = ev => [Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width)), Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height))];
  const hit = texts.find(t => t.el === e.target), up = () => { $('stage').onpointermove = null; };
  if (hit) { picked = hit; $('text').blur(); drawTexts(); const [ax, ay] = at(e), bx = hit.x, by = hit.y; $('stage').onpointermove = ev => { const [x, y] = at(ev); hit.x = Math.min(crop.r, Math.max(crop.x, bx + x - ax)); hit.y = Math.min(crop.b, Math.max(crop.y, by + y - ay)); drawTexts(); }; $('stage').onpointerup = $('stage').onpointercancel = up; return; }
  if (document.activeElement === $('text')) $('text').blur();
  const [sx, sy] = at(e), from = { ...crop }, full = crop.x === 0 && crop.y === 0 && crop.r === 1 && crop.b === 1, nx = 18 / rect.width, ny = 18 / rect.height, inY = sy > from.y - ny && sy < from.b + ny, inX = sx > from.x - nx && sx < from.r + nx;
  const near = (inY && Math.abs(sx - from.x) < nx ? 'w' : inY && Math.abs(sx - from.r) < nx ? 'e' : '') + (inX && Math.abs(sy - from.y) < ny ? 'n' : inX && Math.abs(sy - from.b) < ny ? 's' : '');   // an edge is grabbed anywhere along it
  const side = e.target.dataset.h || near || (e.target === $('box') && !full ? 'move' : 'new'), dx = (side.includes('w') ? from.x : from.r) - sx, dy = (side.includes('n') ? from.y : from.b) - sy;   // the edge keeps its distance to the cursor, so it never jumps
  $('stage').onpointermove = ev => {
    const [x, y] = at(ev);
    if (side === 'move') { const w = from.r - from.x, t = from.b - from.y; crop.x = Math.min(1 - w, Math.max(0, from.x + x - sx)); crop.y = Math.min(1 - t, Math.max(0, from.y + y - sy)); crop.r = crop.x + w; crop.b = crop.y + t; }
    else if (side === 'new') { if (Math.abs(x - sx) < .02 || Math.abs(y - sy) < .02) return; crop.x = Math.min(x, sx); crop.r = Math.max(x, sx); crop.y = Math.min(y, sy); crop.b = Math.max(y, sy); }
    else { const ex = Math.min(1, Math.max(0, x + dx)), ey = Math.min(1, Math.max(0, y + dy)); if (side.includes('w')) crop.x = Math.min(ex, crop.r - .04); if (side.includes('e')) crop.r = Math.max(ex, crop.x + .04); if (side.includes('n')) crop.y = Math.min(ey, crop.b - .04); if (side.includes('s')) crop.b = Math.max(ey, crop.y + .04); }
    drawBox();
  };
  $('stage').onpointerup = $('stage').onpointercancel = () => { $('stage').onpointermove = null; };
};
$('crop-all').onclick = () => { Object.assign(crop, { x: 0, y: 0, r: 1, b: 1 }); drawBox(); };
$('crop-no').onclick = () => $('crop').close(); $('crop').onclose = () => { crop = null; texts = []; picked = null; $('stage').onpointermove = null; };
$('crop-use').onclick = async () => {
  const cv = $('canvas'), q = crop, x = Math.round(q.x * cv.width), y = Math.round(q.y * cv.height), w = Math.max(1, Math.round((q.r - q.x) * cv.width)), t = Math.max(1, Math.round((q.b - q.y) * cv.height));
  const put = texts.filter(i => i.text.trim()).map(i => ({ text: i.text, x: i.x, y: i.y, size: i.size, color: i.color, px: textSize(i) * cv.width })), m = put.length ? Math.max(1, 900 / Math.max(w, t)) : 1;   // small photos are enlarged so the text stays sharp
  const out = document.createElement('canvas'); out.width = Math.round(w * m); out.height = Math.round(t * m); const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, x, y, w, t, 0, 0, out.width, out.height);
  g.textAlign = 'center'; g.textBaseline = 'middle'; for (const i of put) { g.font = '700 ' + i.px * m + 'px ' + FONT; g.fillStyle = i.color; g.fillText(i.text, (i.x * cv.width - x) * m, (i.y * cv.height - y) * m); }
  const gen = $('crop-gen').checked; $('crop').close();
  const blob = await new Promise(r => out.toBlob(r, 'image/png'));
  if (q.q) { const k = q.q; if (!k.card?.isConnected) return; await quickPhoto(k, blob, gen); if (k.mine) k.edit = { url: k.mine, file: q.file, crop: { x: q.x, y: q.y, r: q.r, b: q.b }, texts: put, gen }; return; }
  if (product?.id !== q.id) return;
  const before = $('photo').dataset.url; await addPhoto(blob, gen); if (product?.id === q.id && $('photo').dataset.url !== before) lastEdit = { id: q.id, url: $('photo').dataset.url, file: q.file, crop: { x: q.x, y: q.y, r: q.r, b: q.b }, texts: put, gen };
};
$('recrop').onclick = async () => {
  if (busy || !product) return;
  if (lastEdit && lastEdit.id === product.id && lastEdit.url === $('photo').dataset.url) return openCrop(lastEdit.file, lastEdit);   // start from the original, so text can still be moved or removed
  const shown = $('photo').dataset.url, url = cleanOf(shown) || shown, gen = !!cleanOf(shown), id = product.id, b = $('recrop'); $('err').textContent = ''; busy = true; buttons(); b.textContent = 'Opening...';
  let blob = null, why = null;
  try {
    if (url.startsWith(URL_)) { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Fail('The photo did not open. Try again.'); blob = await r.blob(); }
    else blob = await api('/functions/v1/photo', { method: 'POST', body: JSON.stringify({ url }), slow: true, blob: true });   // other websites block cropping, so our own server fetches the photo
  } catch (e) { why = e; }
  busy = false; b.textContent = 'Edit'; buttons();
  if (why) { if (session) $('err').textContent = why.message + ' You can also take a screenshot of it (Windows + Shift + S) and press Ctrl+V here.'; }
  else if (product?.id === id) openCrop(blob, null, undefined, gen);
};

async function shrink(file) {
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Fail('This file is not a photo the page can open. Try a JPG or PNG.'); }
  if (Math.max(bmp.width, bmp.height) < 60 || Math.min(bmp.width, bmp.height) < 20) { bmp.close(); throw new Fail('This photo is far too small. Open the photo bigger on Google first, then copy it.'); }
  const big = Math.max(bmp.width, bmp.height), k = big < 500 ? 500 / big : Math.min(1, 1600 / big), cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .88)); if (!blob) throw new Fail('The photo could not be read. Try another one.'); return blob;
}
// Shrinks the photo, then saves it under this product. The database refuses it if someone else has the product open.
async function addPhoto(file, gen) {
  if (!file || busy || !product) return;
  const p = product; busy = true; buttons(); $('err').textContent = ''; const before = $('photo-msg').textContent; $('photo-msg').textContent = 'Adding the photo...';
  try {
    if (!await rpc('keep_lock', { p_id: p.id })) throw new Fail('This product was released to someone else');
    lastKeep = Date.now();
    const url = await savePhoto(p.id, file, gen);
    busy = false; source = null; $('image').value = ''; setPhoto(url);
    const l = $('label'); l.className = 'confirmed'; l.textContent = 'Your photo';
  } catch (e) {
    busy = false; buttons(); $('photo-msg').textContent = before;
    $('err').textContent = /released to someone else/.test(e.message) ? 'You were away for a while and someone else may have this product now. Press Skip to get the next one.' : e.message;
  }
}
// Photos found on Google for this product. One click uses a photo; ones that do not open are left out.
function foundPhotos(list) {
  const box = $('found-list'); box.replaceChildren(); show('found', false); $('card').classList.remove('has-found');
  for (const f of (Array.isArray(list) ? list : []).slice(0, 4)) {
    if (!/^https:\/\//.test(f.i || '')) continue;
    const b = document.createElement('button'), im = document.createElement('img'); b.type = 'button'; b.dataset.url = f.i; b.title = f.t || ''; im.alt = f.t || 'Photo found online'; b.append(im); b.hidden = true; box.append(b);
    im.onload = () => { if (!b.isConnected) return; b.hidden = false; show('found', true); $('card').classList.add('has-found'); markFound(); }; im.onerror = () => { b.remove(); }; im.src = f.i;
    b.onclick = () => {
      if (busy) return; source = /^https:\/\//.test(f.p || '') ? f.p : null; $('image').value = ''; setPhoto(f.i);
      const l = $('label'); l.className = 'likely'; l.textContent = 'Photo from Google, check it is the same product'; if (source) { const k = document.createElement('a'); k.href = source; k.target = '_blank'; k.rel = 'noopener noreferrer'; k.textContent = new URL(source).hostname.replace('www.', ''); l.append(' · ', k); }
    };
  }
}
function markFound() { const on = $('photo').dataset.url, any = [...$('found-list').children].some(b => b.dataset.url === on); for (const b of $('found-list').children) b.setAttribute('aria-pressed', b.dataset.url === on); $('found-title').textContent = any || !on ? 'Photos from Google, click the right one' : 'More photos from Google'; }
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
// The database gives at most 1000 rows at a time.
async function all(path) { const rows = []; for (;;) { const part = await api(path + '&limit=1000&offset=' + rows.length); rows.push(...part); if (part.length < 1000) return rows; } }
const bothSkipped = p => { const all = Object.keys(members); return p.status === 'review' && all.length > 0 && all.every(id => (p.skipped_by || []).includes(id)); };
async function nothingLeft() {
  show('empty', true); $('coming').textContent = $('waiting').textContent = ''; show('takeback', false); show('to-dups', false);
  try { const p = await rpc('progress'); if (!product) { $('coming').textContent = (p.later ? 'Products from decided duplicates appear here by themselves. ' : '') + (p.duplicates ? num(p.duplicates) + ' duplicates are ready now.' : ''); show('to-dups', p.duplicates > 0); } } catch { /* only extra information */ }
  try { const n = (await all('/rest/v1/products?select=status,skipped_by&status=eq.review&dup_of=is.null&archive_note=is.null&skipped_by=neq.{}&order=id')).filter(p => p.skipped_by.includes(session.user) && !bothSkipped(p)).length; if (n && !product) { $('waiting').textContent = n + (n === 1 ? ' product you skipped is' : ' products you skipped are') + ' waiting for ' + other() + '.'; show('takeback', true); } } catch { /* only extra information */ }
}
async function next() {
  if (newer && sessionStorage.getItem('sunsik-v') !== newer) { sessionStorage.setItem('sunsik-v', newer); location.reload(); return; }
  product = null; show('card', false); show('empty', false); $('err').textContent = $('msg').textContent = '';
  try {
    const [p] = await rpc('claim_next'); refreshCounts();
    if (!p) return nothingLeft();
    const [sugg, oi] = await Promise.all([api('/rest/v1/suggestions?select=*&order=id&product_id=eq.' + p.id), rpc('product_active', { p_id: p.id }).then(x => x ? [x] : []).catch(() => [])]);   /* v109: odoo_items is not readable from the page */
    product = p; lastKeep = Date.now();
    // v108 (Yash): an archived product shows it here too, with the same badge as the product card
    const arch = oi?.[0] && oi[0].active === false; show('r-arch', arch);
    if (arch) $('r-arch').replaceChildren(kindTag('archived'), ' The shops no longer see it' + (oi[0].archived_on ? ' (archived ' + when(oi[0].archived_on) + ')' : '') + '. A name or photo saved here is not sent to Odoo while it is archived.');
    $('price').textContent = p.price == null ? 'Not set' : 'Rs ' + Number(p.price).toFixed(2); const own = barcodeKind(p.barcode) === 'inhouse'; $('code').textContent = p.barcode ? p.barcode + (own ? ' (in-house code)' : '') : 'None';
    $('google').hidden = !p.barcode || own; $('google').href = 'https://www.google.com/search?q=' + encodeURIComponent(p.barcode || ''); $('gimg').href = 'https://www.google.com/search?udm=2&q=' + encodeURIComponent([own ? '' : p.barcode, sugg[0]?.name || p.old_name].filter(Boolean).join(' '));
    $('r-sales').replaceChildren(...(p.info ? rFacts(p.info) : [])); lookAlikes(p);
    const from = (p.skipped_by || []).filter(id => id !== session.user); show('passed', from.length > 0); $('passed').textContent = from.length ? (members[from.at(-1)] || 'Someone') + ' skipped this one and passed it to you.' : '';
    $('note').value = ''; document.querySelector('details').open = false;
    const choice = (title, name, use) => {
      const b = document.createElement('button'), t = document.createElement('small'), n = document.createElement('span');
      b.type = 'button'; b.dataset.name = name; t.textContent = title; n.textContent = name; b.append(t, n); b.onclick = () => { use(); buttons(); }; return b;
    };
    $('options').replaceChildren(choice('Original name', p.old_name, () => { $('name').value = p.old_name; }),
      ...sugg.map((s, i) => choice(sugg.length > 1 ? 'Suggestion ' + (i + 1) : 'Suggested name', s.name, () => { if (sugg.length > 1) useSuggestion(s); else $('name').value = s.name; })));
    useSuggestion(sugg[0]); foundPhotos(sugg[0]?.photos);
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
  try {
    if (action === 'approve' && !ours($('photo').dataset.url)) $('err').textContent = 'Saving the photo in our storage...';
    const img = action === 'approve' ? await keepCopy(id, $('photo').dataset.url) : null; $('err').textContent = '';
    const args = { p_id: id, p_action: action, p_name: $('name').value, p_image: img, p_source: $('image').value ? null : source, p_note: $('note').value };
    try { await rpc('decide', args); }
    catch (e) {                                  // the answer may have been lost after it was saved, so look before asking again
      if (e.status !== 0 || action === 'skip') throw e;
      const [now] = await api('/rest/v1/products?select=status,decided_by&id=eq.' + id);
      if (now?.status === 'review' || now?.decided_by !== session.user) throw e;
    }
    toast(said, action === 'skip' ? null : id);
    busy = false; if (backTo && backTo.id === id) { const b = backTo; backTo = null; goBack(b); return; } if (backCheck) { backCheck = false; tab('quick'); return; } await next();
  } catch (e) {
    busy = false; buttons();
    if (/released to someone else/.test(e.message)) { await next(); $('err').textContent = 'You were away for a while, so the last product went back in the queue. Nothing was saved for it.'; } else problem(e);
  }
}
// v102 (Yash: "I should be able to cancel and go back"): a product opened for a change remembers where it came from; Cancel puts it back
// as it was (rpc cancel_open) and returns there; after a decision it also returns there.
let backTo = null;
function goBack(b) { tab(TABS.includes(b.tab) && b.tab !== 'review' ? b.tab : 'home'); if (b.card) openItem(b.id); }
async function openAgain(id, fromCard) {
  if (busy) return;
  const from = sessionStorage.getItem('sunsik-at');
  try { await rpc('open_product', { p_id: id }); backTo = { id, tab: from, card: !!fromCard }; product = null; tab('review'); } catch (e) { toast(e.message); if (!$('skipped').hidden) skipped(); }
}
function toast(text, undoId) {
  clearTimeout(toast.t); $('toast-text').textContent = text; $('undo').hidden = !undoId; show('toast', true); toast.t = setTimeout(() => show('toast', false), 5000);
  $('undo').onclick = () => { show('toast', false); typeof undoId === 'function' ? undoId() : openAgain(undoId); };
}
const num = n => Number(n).toLocaleString('en-GB');
async function progress() {
  const p = await rpc('progress'), work = (p.quick || 0) + (p.review - (p.quick || 0)) + (p.duplicates || 0);   /* v107: Skipped is out of To do */
  $('left').textContent = num(p.review - (p.quick || 0)); $('nquick').textContent = num(p.quick || 0); if ($('nskipped')) $('nskipped').textContent = num(p.skipped); $('ndups').textContent = num(p.duplicates || 0);
  $('nwork').textContent = num(work); show('nwork', work > 0);
}
async function checkCount() { const n = await rpc('shop_changes_open'); $('ncheck').textContent = num(n); $('nact').textContent = num(n); show('nact', n > 0); }
async function refreshCounts() {
  if (session) { progress().catch(() => { /* only the numbers in the menu */ }); checkCount().catch(() => {}); }
}
const HOW = p => p.dup_of ? 'Extra copy, will be archived' : p.status === 'review' ? 'Skipped by both' : p.auto ? 'Added automatically' : p.status === 'needs_photo' ? 'Needs a photo' : 'Approved by ' + (members[p.decided_by] || 'someone');
function row(p) {
  const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), s = document.createElement('strong'), m = document.createElement('small'); let i;
  if (p.image_url) { i = document.createElement('img'); i.src = p.image_url; i.alt = ''; i.loading = 'lazy'; } else { i = document.createElement('span'); i.className = 'noimg'; }
  s.textContent = p.new_name || p.old_name; m.textContent = HOW(p) + (p.status === 'applied' ? ' · In Odoo' : ''); t.append(s, m); b.append(i, t); b.onclick = () => openItem(p.id); li.append(b); return li;
}
async function skipped() {
  try {
    const rows = (await all('/rest/v1/products?select=*&status=eq.review&dup_of=is.null&archive_note=is.null&skipped_by=neq.{}&order=rank,id')).filter(bothSkipped);
    const found = rows.length ? await api('/rest/v1/suggestions?select=product_id,name,image_url,source_url&order=id&product_id=in.(' + rows.map(p => p.id).join() + ')') : [];
    $('skipped-text').textContent = rows.length ? 'Open one when you know what it is.' : 'Nothing here. A product comes here when you both skip it.';
    $('skipped-list').replaceChildren(...rows.map(p => { const s = found.find(s => s.product_id === p.id); return row({ ...p, new_name: p.new_name || s?.name, image_url: p.image_url || s?.image_url, source_url: p.source_url || s?.source_url }); }));
  } catch (e) { $('skipped-text').textContent = e.message; }
}
// Duplicates: two products in Odoo share one barcode. A person decides, because sometimes only the barcode is wrong.
let dup = null, dupBusy = false, fromReview = false;
const money = v => v == null ? 'Not set' : 'Rs ' + Number(v).toFixed(2), when = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), ago = s => { const d = Math.round((Date.now() - new Date(s)) / 864e5); return d < 1 ? 'today' : d < 60 ? d + (d === 1 ? ' day' : ' days') + ' ago' : Math.round(d / 30.4) + ' months ago'; }, month = s => s ? new Date(s + '-15').toLocaleString('en-GB', { month: 'short', year: 'numeric' }) : 'Never';
// v102 (Yash: present the sales facts better): three number tiles, then one line for the last sale and one for when it came to Odoo.
function rFacts(f) {
  const tile = (n, label, cls) => { const d = el('div', null, 'r-tile' + (cls ? ' ' + cls : '')); d.append(el('b', n), el('small', label)); return d; };
  const st = +f.stock || 0, tiles = el('div', null, 'r-tiles');
  tiles.append(tile(whole(+f.q12 || 0), 'sold in 12 months'), tile(whole(+f.all || 0), 'sold since Oct 2024'), tile(whole(st), st < 0 ? 'stock in Odoo (below zero)' : 'stock in Odoo', st < 0 ? 'neg' : ''));
  const shop = String(f.shop || '').replace(/^Shrimati\s+/i, '').replace(/\s+Triolet$/i, ''), t = String(f.last || '').slice(11, 16);
  const last = el('p', null, 'r-line'); last.append(el('span', 'Last sold '), el('b', f.last ? ago(f.last) : 'never'));
  if (f.last) last.append(' \u00b7 ' + when(f.last) + (t ? ', ' + t : '') + (shop ? ' \u00b7 ' + shop : '') + (f.paid != null ? ' \u00b7 ' : ''), ...(f.paid != null ? [el('b', money(f.paid))] : []));
  return [tiles, last, el('p', 'In Odoo since ' + (f.made ? when(f.made) + ' (' + ago(f.made) + ')' : 'a date we do not know'), 'r-line soft')];
}
const pairs = rows => rows.flatMap(([k, v]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = k; y.textContent = v; return [x, y]; });
const saleFacts = f => [['Sold in all', f.all ? f.all + ' (' + (f.m1 || 0) + ' in the last month)' : 'Never'], ['Last sold', f.last ? when(f.last) + ' at ' + f.last.slice(11) + ' (' + ago(f.last) + ')' : 'Never'], ...(f.last ? [['Sold at', f.shop], ['Price paid', money(f.paid)]] : []), ['Added to Odoo', f.made ? when(f.made) : 'Not known']];
// Review: other products that may be the same one, because a missing or different barcode hides them from the Duplicates screen.
async function lookAlikes(p) {
  show('same', false); let rows; try { rows = await rpc('similar_products', { p_id: p.id }); } catch { return; }
  if (!rows.length || product !== p) return;
  $('same-title').textContent = rows.some(r => r.same_name) ? 'This may be a duplicate' : 'Similar products';
  $('same-list').replaceChildren(...rows.map(r => {
    const li = document.createElement('li'), t = document.createElement('span'), s = document.createElement('strong'), m = document.createElement('small'), b = document.createElement('button'); let i;
    if (r.image_url) { i = document.createElement('img'); i.src = r.image_url; i.alt = ''; } else { i = document.createElement('span'); i.className = 'noimg'; }
    s.textContent = r.name; m.textContent = [r.status === 'review' ? 'Not sorted yet' : 'Already sorted', r.barcode ? 'Barcode ' + r.barcode : 'No barcode', r.info ? (r.info.last ? 'Last sold ' + when(r.info.last) : 'Never sold') : ''].filter(Boolean).join(' · ');
    b.type = 'button'; b.textContent = 'Compare'; b.onclick = async () => { b.disabled = true; try { await rpc('compare_products', { p_a: p.id, p_b: r.id }); fromReview = true; dup = null; tab('dups'); window.scrollTo(0, 0); } catch (e) { b.disabled = false; problem(e); } };
    const c = document.createElement('b'), gap = r.price == null || p.price == null ? null : +r.price - +p.price, d = document.createElement('em');   // both prices side by side, so a difference is seen at once
    c.textContent = r.price == null ? 'No price' : money(+r.price); d.textContent = gap === null ? '' : Math.abs(gap) < 0.06 ? 'Same price' : 'Rs ' + Math.abs(gap).toFixed(2).replace(/\.00$/, '') + (gap > 0 ? ' more than this one' : ' less than this one'); d.classList.toggle('lost', gap !== null && Math.abs(gap) >= 0.06);
    const l = document.createElement('span'); l.className = 'cost'; l.append(c, d); t.append(s, l, m); li.append(i, t, b); return li;
  }));
  show('same', true);
}
function pick(item, keepPrice) {
  dup.keep = item.product_id; for (const b of $('copies').querySelectorAll('button[data-id]')) b.setAttribute('aria-pressed', +b.dataset.id === item.product_id);
  if (!keepPrice) $('dup-price').value = (item.price > 1 ? item.price : Math.max(...dup.items.map(i => +i.price))).toFixed(2).replace(/\.0\d$/, '');
  dupPlan();
}
// What "Same" will make in Odoo, in plain words (v63): the kept product, every barcode it will scan, the copies archived.
function dupPlan() {
  if (!dup) return; const keep = dup.items.find(i => i.product_id === dup.keep), rest = dup.items.filter(i => i !== keep);
  const codes = [...new Set([keep.barcode, ...rest.map(i => i.barcode)].filter(Boolean))], price = Number($('dup-price').value.trim().replace(',', '.'));
  const box = $('dup-plan'), line = (...parts) => { const p = el('p'); p.append(...parts); return p; };
  box.replaceChildren(el('strong', 'If you press Same, Odoo will have ONE product:'),
    line(el('b', keep.name), ' · ' + (price > 0 ? money(price) : 'price?') + ' · ' + (codes.length ? (codes.length > 1 ? 'barcodes ' : 'barcode ') : 'no barcode'), ...codes.flatMap((c, n) => [n ? ' + ' : '', el('b', c)]), codes.length > 1 ? ' (all scan as this product)' : ''),
    line(rest.length > 1 ? 'The other copies are archived (hidden from the till); their old sales stay in Odoo.' : 'The other copy (sold ' + rest[0].sold + ' in 12 months) is archived: hidden from the till, its old sales stay in Odoo.'),
    ...(price > 0 && Math.abs(price - keep.price) >= 0.5 ? [line(el('b', 'The price changes from ' + money(keep.price) + ' to ' + money(price) + '.'), ' The new price goes to Odoo first (Upload page: Prices & barcodes), then the merge.')] : []),
    ...rest.filter(i => price > 0 && Math.abs(i.price - price) >= 0.5).map(i => line(el('b', '\u26a0 ' + i.name + ' costs ' + money(i.price) + '.'), ' After Same its barcode scans at ' + money(price) + '. If it is another item, press Not the same on its card.')),
    el('small', 'To keep another one instead, click its card. Nothing changes in Odoo until someone presses Upload to Odoo.'));
}
async function nextDup(force) {
  if (dupBusy || (dup && !force)) return; dup = null; show('dup', false); show('dup-empty', false); $('dup-err').textContent = '';
  try {
    const [g] = await rpc('claim_dup');
    if (!g) {
      show('dup-empty', true); show('dup-back', false); $('dup-wait').textContent = '';
      const n = (await api('/rest/v1/dup_groups?select=skipped_by&status=eq.open&limit=10000')).filter(x => x.skipped_by.includes(session.user)).length;
      if (n && !dup) { $('dup-wait').textContent = n + ' skipped by you' + (n === 1 ? ' is' : ' are') + ' still open.'; show('dup-back', true); } return;
    }
    const items = (await api('/rest/v1/dup_items?select=*&group_id=eq.' + g.id)).map(i => ({ ...i, price: +i.price })).sort((x, y) => y.sold - x.sold || (y.last_sold || '').localeCompare(x.last_sold || '') || y.stock - x.stock), ids = items.map(i => i.product_id).join();
    let pics = []; try { pics = [...await api('/rest/v1/products?select=id,image_url&image_url=not.is.null&id=in.(' + ids + ')'), ...(await api('/rest/v1/suggestions?select=id:product_id,image_url&image_url=not.is.null&product_id=in.(' + ids + ')'))]; } catch { /* photos are extra */ }
    dup = { ...g, items };
    const codes = [...new Set(items.map(i => i.barcode).filter(Boolean))], isbn = codes.filter(c => /^97[89]/.test(c));
    // What they share, at a glance (v62): name, barcode, price, each with a tick or a cross.
    const withCode = items.filter(i => i.barcode).length, sameName = new Set(items.map(i => i.name.trim().toLowerCase().replace(/\s+/g, ' '))).size === 1;
    const sameCode = !!g.barcode || (withCode === items.length && codes.length === 1), samePrice = new Set(items.map(i => Math.round(i.price))).size === 1;
    const chip = (ok, text) => el('span', (ok ? '\u2713 ' : '\u2715 ') + text, ok ? 'm-yes' : 'm-no');
    $('dup-code').replaceChildren(chip(sameName, sameName ? 'Same name' : 'Different names'),
      chip(sameCode, sameCode ? 'Same barcode ' + (g.barcode || codes[0]) + (barcodeKind(g.barcode || codes[0]) === 'inhouse' ? ' (in-house code)' : '') : codes.length > 1 ? codes.length + ' different barcodes' : withCode ? 'Only ' + (items.length === 2 ? 'one has' : withCode + ' have') + ' a barcode' : 'No barcodes'),
      chip(samePrice, samePrice ? 'Same price' : 'Different prices'));
    rpc('progress').then(p => { if (dup?.id === g.id) $('dup-left').textContent = num(p.duplicates || 0) + ' left'; }).catch(() => { /* the count is extra */ });
    const from = g.skipped_by.filter(id => id !== session.user); show('dup-passed', from.length > 0); $('dup-passed').textContent = from.length ? (members[from.at(-1)] || 'Someone') + ' skipped this one and passed it to you.' : '';
    const kinds = ['Year', 'Edition', 'Grade', 'Colour', 'Number', 'Size', 'Count'].filter(k => { const v = items.map(i => details(i.name).filter(d => d.kind === k).map(d => d.key).sort().join()).filter(Boolean); return v.length > 1 && new Set(v).size > 1; });
    const warns = [kinds.length ? 'The names show a different ' + kinds.join(', ').toLowerCase() + '.' : '', isbn.length > 1 ? 'Different ISBNs are usually different books or editions (another title in a series, another year). Check the covers before you merge.' : ''].filter(Boolean);
    show('dup-warn', warns.length > 0); $('dup-warn').textContent = 'Look carefully. ' + warns.join(' ');
    $('copies').replaceChildren(...items.map((i, n) => {
      const b = document.createElement('button'), s = document.createElement('strong'), dl = document.createElement('dl'), tag = document.createElement('small'), pic = pics.find(p => p.id === i.product_id); b.type = 'button'; b.dataset.id = i.product_id;
      tag.textContent = n === 0 && i.sold > items[1].sold ? 'Sells the most' : ''; s.textContent = i.name;
      dl.append(...pairs([['Barcode', i.barcode || 'None'], ['Price', money(i.price)], ['Sold in 12 months', i.sold], ['Stock in Odoo', i.stock], ...(i.info ? saleFacts(i.info) : [['Last sold', month(i.last_sold)]])]));
      if (pic) { const im = document.createElement('img'); im.src = pic.image_url; im.alt = ''; b.append(im); } b.append(tag, s, dl); b.onclick = () => pick(i);
      const wrap = el('div', null, 'copy'); wrap.append(b);
      if (items.length > 2) { const o = el('button', 'Not the same as the others', 'out'); o.type = 'button'; o.onclick = () => leaveOut(g, i); wrap.append(o); }
      return wrap;
    }));
    const ps = items.map(i => i.price), near = Math.max(...ps) - Math.min(...ps) < 0.06, prices = near ? [1] : [...new Set(ps.map(p => p.toFixed(2)))];
    $('dup-price').oninput = dupPlan; pick(items[0]);
    $('dup-note').textContent = prices.length > 1 ? 'The prices are different: ' + prices.map(p => 'Rs ' + p).join(', ') + '. Is it really the same item?' : (items.length > 2 ? 'All ' + items.length + ' have this price.' : 'Both copies have this price.'); $('dup-note').classList.toggle('lost', prices.length > 1); show('dup', true);
  } catch (e) { if (session) { show('dup-empty', true); $('dup-wait').textContent = e.message; } }
}
async function decideDup(action, said) {
  if (!dup || dupBusy) return; const g = dup, price = Number($('dup-price').value.trim().replace(',', '.')); $('dup-err').textContent = '';
  if (action === 'merge' && !(price > 0)) { $('dup-err').textContent = 'Enter the price to keep.'; $('dup-price').focus(); return; }
  const all = document.querySelectorAll('#dup button'); dupBusy = true; all.forEach(b => { b.disabled = true; });
  try {
    try { await rpc('decide_dup', { p_id: g.id, p_action: action, p_keep: action === 'merge' ? g.keep : null, p_price: action === 'merge' ? price : null }); }
    catch (e) { if (e.status !== 0 || action === 'skip') throw e; const [now] = await api('/rest/v1/dup_groups?select=status,decided_by&id=eq.' + g.id); if (now?.status !== action || now.decided_by !== session.user) throw e; }
    toast(said, action === 'skip' ? null : () => undoDup(g.id)); dupBusy = false; dup = null; if (fromReview) { fromReview = false; product = null; tab('review'); return; } await nextDup(); refreshCounts(); if ($('dup-done').open) dupList();
  } catch (e) { dupBusy = false; if (/already has this one/.test(e.message)) { dup = null; toast(other() + ' already has that one. Here is the next.'); await nextDup(); } else $('dup-err').textContent = e.message; }
  finally { all.forEach(b => { b.disabled = false; }); }
}
// "Not the same as the others" (v64): that product leaves the group and stays its own product; the rest stay to decide.
async function leaveOut(g, i) {
  if (dupBusy) return; dupBusy = true; $('dup-err').textContent = '';
  try { const back = await rpc('dup_leave_out', { p_id: g.id, p_product: i.product_id }); dupBusy = false; toast(i.name + ' (' + money(i.price) + ') stays its own product.', async () => { try { await rpc('dup_put_back', { p_id: g.id, p_from: back }); await nextDup(true); } catch (e) { toast(e.message); } }); await nextDup(true); }
  catch (e) { dupBusy = false; $('dup-err').textContent = e.message; }
}
async function undoDup(id) { try { await rpc('reopen_dup', { p_id: id }); dup = null; tab('dups'); if ($('dup-done').open) dupList(); } catch (e) { toast(e.message); } }
async function dupList() {
  try {
    const rows = await api('/rest/v1/dup_groups?select=*,dup_items(product_id,name)&status=in.(merge,different)&order=decided_at.desc&limit=1000');
    $('dup-list').replaceChildren(...rows.map(g => {
      const li = document.createElement('li'), t = document.createElement('span'), s = document.createElement('strong'), m = document.createElement('small'), b = document.createElement('button'), keep = g.dup_items.find(i => i.product_id === g.keep_id), rest = g.dup_items.filter(i => i !== keep).map(i => i.name).join(' / ');
      li.className = 'plain'; s.textContent = keep ? keep.name : rest; m.textContent = (keep ? 'Keep at ' + money(g.price) + '. Archive: ' + rest : (g.kind === 'name' ? 'Different products' : 'Different products, one barcode is wrong')) + ' · ' + (members[g.decided_by] || 'Someone'); b.textContent = 'Undo'; b.onclick = () => undoDup(g.id); t.append(s, m); li.append(t, b); return li;
    }));
    if (!rows.length) { const li = document.createElement('li'); li.textContent = 'Nothing yet.'; $('dup-list').append(li); }
  } catch (e) { $('dup-list').textContent = e.message; }
}
$('dup-keep').onclick = () => decideDup('merge', 'Saved. The other copy is archived in Odoo when someone presses Upload to Odoo.'); $('dup-diff').onclick = () => decideDup('different', fromReview ? 'Saved as different products.' : 'Saved. Both go to Check products for their name and photo.'); $('dup-skip').onclick = () => decideDup('skip', 'Skipped. It goes to ' + other() + '.');
$('dup-again').onclick = () => nextDup(); $('dup-back').onclick = async () => { try { await rpc('take_back_dups'); await nextDup(); } catch (e) { $('dup-wait').textContent = e.message; } };
$('dup-done').ontoggle = () => { if ($('dup-done').open) dupList(); };
// Check products (v87, was Quick check + Review): up to 24 products on one page, all locked for this person. "Later" leaves one for the other person; Open = the full product page (Review), then back here.
let quick = [], quickBusy = false, quickKeep = 0, quickTarget = null, quickKind = localStorage.getItem('sunsik-qkind') || '', backCheck = false, quickFirst = null;
function quickButton() { const bad = quick.filter(q => q.bad).length, ok = quick.length - bad, bare = quick.filter(q => !q.bad && !q.image).length; $('q-ok').textContent = bad === 0 ? 'All right, approve ' + ok : ok === 0 ? 'Leave ' + bad + ' for later' : 'Approve ' + ok + ', leave ' + bad + ' for later'; if (bare && ok) $('q-ok').textContent += ' (' + bare + ' without photo)'; $('q-ok').disabled = quickBusy || quick.some(q => q.adding); }
function quickCard(q) {
  const card = document.createElement('article'), pic = document.createElement('button'), im = document.createElement('img'), old = document.createElement('small'), name = document.createElement('textarea'), foot = document.createElement('div'), price = document.createElement('span'), wrong = document.createElement('button'), note = document.createElement('em'), gl = document.createElement('a'), fb = document.createElement('a'), ed = document.createElement('button');
  const mark = (on, why) => { q.bad = on; q.why = on ? why || '' : null; card.classList.toggle('bad', on); wrong.setAttribute('aria-pressed', on); wrong.textContent = on ? why || 'Later ✓' : 'Later'; quickButton(); };
  card.className = 'q-card'; pic.className = 'q-pic'; pic.type = wrong.type = 'button'; pic.setAttribute('aria-label', 'Bigger photo'); name.rows = 2; name.maxLength = 200; name.value = q.name; name.setAttribute('aria-label', 'Final name'); foot.className = 'q-foot'; wrong.className = 'q-bad';
  old.textContent = q.old + (q.fresh ? ' · new from ' + (q.by || 'the shops') : ''); old.title = q.old; note.className = 'q-note'; note.textContent = note.title = [q.worker ? 'Shop photo, made sharp for the till' : '', q.note || ''].filter(Boolean).join(' · '); price.textContent = q.price == null ? '' : 'Rs ' + (+q.price).toFixed(0); name.oninput = () => { q.name = name.value; const u = encodeURIComponent(q.name || q.old); gl.href = 'https://www.google.com/search?udm=2&q=' + u; ai.href = 'https://www.google.com/search?q=' + u; fb.href = 'https://www.facebook.com/search/top?q=' + u; };
  gl.className = 'q-g'; gl.textContent = 'Google'; gl.target = '_blank'; gl.rel = 'noopener noreferrer'; gl.href = 'https://www.google.com/search?udm=2&q=' + encodeURIComponent(q.name || q.old); gl.title = 'Google Images. Copy a photo, come back and press Ctrl+V';
  const ai = document.createElement('a'); ai.className = 'q-g'; ai.textContent = 'AI'; ai.target = '_blank'; ai.rel = 'noopener noreferrer'; ai.href = 'https://www.google.com/search?q=' + encodeURIComponent(q.name || q.old); ai.title = 'Google with its AI Overview: often finds local books. Copy the photo, come back and press Ctrl+V';
  fb.className = 'q-g'; fb.textContent = 'Facebook'; fb.target = '_blank'; fb.rel = 'noopener noreferrer'; fb.href = 'https://www.facebook.com/search/top?q=' + encodeURIComponent(q.name || q.old); fb.title = 'Local books are often only on Facebook. Copy the cover there, then click the photo box here and press Ctrl+V';
  ed.type = 'button'; ed.className = 'q-g q-ed'; ed.textContent = 'Edit'; ed.title = 'Crop the photo or add text';
  ed.onclick = async () => {
    if (q.adding || quickBusy || !q.image) return; if (q.edit && q.edit.url === q.image) return openCrop(q.edit.file, q.edit, q);
    ed.disabled = true; ed.textContent = 'Opening...'; $('q-err').textContent = ''; let blob = null; const src = cleanOf(q.image) || q.image, gen = !!cleanOf(q.image);
    try { if (src.startsWith(URL_)) { const r = await fetch(src, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Fail('The photo did not open. Try again.'); blob = await r.blob(); } else blob = await api('/functions/v1/photo', { method: 'POST', body: JSON.stringify({ url: src }), slow: true, blob: true }); }
    catch (e) { $('q-err').textContent = e.message + ' You can also take a screenshot of it (Windows + Shift + S), click the name and press Ctrl+V.'; }
    ed.disabled = false; ed.textContent = 'Edit'; if (blob && card.isConnected) openCrop(blob, null, q, gen);
  };
  const op = document.createElement('button'); op.type = 'button'; op.className = 'q-open'; op.textContent = 'Open'; op.title = 'Everything about this product: other names, photos, sales. Then back here';
  op.onclick = async () => { if (quickBusy) return; try { await rpc('leave_quick'); } catch { /* the lock runs out by itself */ } quick = []; show('q-page', false); backCheck = true; openAgain(q.id); };
  q.card = card; q.mark = mark; q.pic = pic; q.im = im; im.alt = '';
  if (q.worker && q.image) shopPreview(q, im);
  q.show = () => { pic.replaceChildren(); pic.disabled = false; if (q.adding) { pic.textContent = 'Adding...'; return; } ed.hidden = !q.image; fb.hidden = !!q.image; if (q.image) { im.src = q.image; pic.append(im); pic.title = 'Click for a bigger photo. To change it, click the name and press Ctrl+V'; } else { pic.textContent = q.err ? 'Not added: ' + q.err : quickTarget === q ? 'Now press Ctrl+V' : 'No photo yet: click, then Ctrl+V'; pic.title = ''; } card.classList.toggle('target', quickTarget === q); };
  im.onerror = () => { if (card.isConnected && q.image) mark(true, 'Photo missing'); };
  pic.onclick = () => { if (q.adding) return; if (q.image) { openZoom(q.image, q.name || ''); return; } const was = quickTarget; quickTarget = q; was?.show?.(); q.show(); };
  name.onfocus = () => { if (quickTarget !== q) { const was = quickTarget; quickTarget = q; was?.show?.(); q.show(); } };
  const aim = () => { if (quickTarget !== q) { const was = quickTarget; quickTarget = q; was?.show?.(); q.show(); } }; gl.addEventListener('click', aim); ai.addEventListener('click', aim); fb.addEventListener('click', aim);   // the card you searched for stays marked, so Ctrl+V on return goes to it
  q.show();
  wrong.onclick = () => mark(!q.bad); const links = el('div', null, 'q-links'), btns = el('div', null, 'q-btns'); links.append(price, gl, ai, fb, ed); btns.append(op, wrong); foot.append(links, btns);   /* v106: Open and Later as two clear buttons */ card.append(pic, old, note, name, foot); mark(false); return card;
}
// A shop photo is shown as the till will get it: our till() recipe (square, white edges trimmed, sharpened).
async function shopPreview(q, im) {
  try { const r = await fetch(q.image, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return; const bmp = await createImageBitmap(await r.blob()), cv = till(bmp, false); bmp.close();
    const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .92)); if (b && q.card.isConnected) im.src = URL.createObjectURL(b); } catch { /* the photo itself stays */ }
}
function quickKinds(n) { for (const b of document.querySelectorAll('#q-kinds button')) { const k = b.dataset.qk, c = n ? n[k || 'all'] : null; b.setAttribute('aria-pressed', k === quickKind); b.textContent = b.textContent.replace(/ \(\d+\)$/, '') + (c != null ? ' (' + num(c) + ')' : ''); } }
document.querySelectorAll('#q-kinds button').forEach(b => b.onclick = async () => { if (quickBusy || b.dataset.qk === quickKind) return; quickKind = b.dataset.qk; localStorage.setItem('sunsik-qkind', quickKind); quickKinds(); await nextQuick(); });
async function nextQuick() {
  if (quickBusy || !session) return; $('q-err').textContent = ''; show('q-empty', false); quickKinds();
  try {
    quickTarget = null; const first = quickFirst; quickFirst = null; const [got, n] = await Promise.all([rpc('claim_quick', { p_kind: quickKind || null, p_first: first }), rpc('check_counts').catch(() => null)]); quick = got; quickKeep = Date.now(); show('q-page', quick.length > 0); quickKinds(n);
    $('q-list').replaceChildren(...quick.map(quickCard)); quickButton(); scrollTo(0, 0);
    if (first && quick[0]?.id === first) { quickTarget = quick[0]; quick[0].show(); quick[0].card.classList.add('flash'); }
    if (!quick.length) { $('q-wait').textContent = quickKind && n?.all ? 'None of these left. ' + num(n.all) + ' others wait under All.' : 'New products from the shops come in every night at 8 pm.'; show('q-empty', true); }
  } catch (e) { if (session) { show('q-page', false); show('q-empty', true); $('q-wait').textContent = e.message; } }
}
$('q-ok').onclick = async () => {
  if (quickBusy || !quick.length) return; const sent = quick; if (sent.some(q => !q.bad && !q.name.trim())) { $('q-err').textContent = 'One name is empty. Type a name, or press Later.'; return; }
  quickBusy = true; quickButton(); $('q-err').textContent = '';
  try {
    const far = sent.filter(q => !q.bad && !q.mine && !ours(q.image)); let k = 0;
    if (far.length) $('q-err').textContent = 'Saving ' + far.length + (far.length === 1 ? ' photo' : ' photos') + ' in our storage...';
    const copy = async () => { while (k < far.length) { const q = far[k++]; try { q.mine = await keepCopy(q.id, q.image); } catch { throw new Fail('The photo of "' + q.name + '" cannot be saved from its website. Paste the photo itself on that card, or press Later.'); } } };
    await Promise.all([copy(), copy(), copy()]); $('q-err').textContent = '';
    const saved = await rpc('decide_quick', { p_items: sent.map(q => ({ id: q.id, ok: !q.bad, name: q.name, ...(q.mine && !q.bad ? { image: q.mine } : {}) })) }), ok = sent.filter(q => !q.bad && saved.includes(q.id)).length, lost = sent.length - saved.length;
    toast(ok + ' approved' + (sent.length - ok - lost > 0 ? ', ' + (sent.length - ok - lost) + ' left for later' : '') + (lost ? ', ' + lost + ' were already done by someone else' : ''), saved.length ? async () => { try { await rpc('undo_quick', { p_ids: saved }); quickBusy = false; tab('quick'); } catch (e) { toast(e.message); } } : null);
    quickBusy = false; if (newer) { sessionStorage.setItem('sunsik-tab', 'quick'); sessionStorage.setItem('sunsik-v', newer); location.reload(); return; } await nextQuick(); refreshCounts();
  } catch (e) { quickBusy = false; quickButton(); $('q-err').textContent = e.status === 0 ? e.message + ' Press the button again, nothing is saved twice.' : e.message; }
};
$('q-again').onclick = nextQuick; $('zoom-close').onclick = () => $('zoom').close();
// Any photo on any page: click opens it big, with Copy photo and Download (photo choices in Review and Duplicates keep their own click)
function openZoom(url, name) { const z = $('zoom'); $('zoom-img').src = url; z.dataset.url = url; z.dataset.name = name || ''; $('zoom-msg').textContent = ''; if (!z.open) z.showModal(); }
async function zoomBlob() { const url = $('zoom').dataset.url; try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.blob(); } catch {} return api('/functions/v1/photo', { method: 'POST', body: JSON.stringify({ url }), slow: true, blob: true }); }
$('zoom-copy').onclick = async () => { const m = $('zoom-msg'); m.textContent = 'Copying...'; try { const bmp = await createImageBitmap(await zoomBlob()), cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0); const png = await new Promise(r => cv.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); m.textContent = 'Copied. Paste it with Ctrl+V.'; } catch (e) { m.textContent = 'Could not copy this photo. Try Download.'; } };
$('zoom-dl').onclick = async () => { const m = $('zoom-msg'); m.textContent = 'Downloading...'; try { const b = await zoomBlob(), ext = (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z]/g, ''), n = ($('zoom').dataset.name || 'sunsik-photo').replace(/[^\w .()-]+/g, ' ').trim().slice(0, 80) || 'sunsik-photo', a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n + '.' + ext; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); m.textContent = 'Downloaded.'; } catch (e) { m.textContent = 'Could not download this photo.'; } };
document.addEventListener('click', e => { const im = e.target.closest?.('img'); if (!im || !/^(https:|data:image)/.test(im.currentSrc || im.src || '') || $('zoom').open) return; if (im.closest('#zoom, #crop, #found-list, #copies, .no-zoom')) return;
  e.preventDefault(); e.stopPropagation(); const box = im.closest('article, tr, li, .row, dialog, section'), name = (im.alt || box?.querySelector('h2, h3, strong, .name, #name, #i-name, textarea')?.value || box?.querySelector('h2, h3, strong, .name, #i-name')?.textContent || '').trim(); openZoom(im.currentSrc || im.src, name); }, true);
// Stock: every product is in one group, so the groups add up. Counts typed here wait until Odoo may be changed.
const SHOPS = { SIGTR: 'Indira Gandhi Rd', SQTRI: 'Anand Square', '9Mile': '9th Mille', '8Mile': '8th Mille', SSSWH: 'Warehouse' };
const STOCK = [['minus', 'Below zero', 'Sold more than was ever entered, so deliveries were probably not entered. Count these, best sellers first.'],
  ['shop', 'Below zero in one shop', 'One shop is below zero but another has plenty. The transfer between shops was probably never entered.'],
  ['odd', 'Looks wrong', 'Numbers that look like a typing mistake, or far more stock than the shops can sell.'],
  ['service', 'Should have no stock', 'Vouchers, e-pins, copies, printing and binding. They can never be counted, so stock should be switched off for them in Odoo.'],
  ['still', 'Has stock, not selling', 'Not sold in 12 months. Look on the shelf: the stock may not exist, or it could go on sale. Highest value first.'],
  ['fine', 'Has stock, looks normal', 'Nothing strange here. Best sellers first.'],
  ['none', 'Zero stock', 'Odoo shows zero in every shop.'],
  ['counted', 'Counted by us', 'Products with a count saved here. They also stay in their own group.']];
const ARCHIVE = [['odoo', 'Archived in Odoo', 'Already archived in Odoo, so the shops no longer see them.'],
  ['copies', 'Duplicate copies', 'Copies you decided not to keep. They are still active in Odoo and will be archived when the changes go in.'],
  ['unused', 'Suggested', 'No sale in 12 months and no stock. Nothing happens to these until the family agrees.'],
  ['rs1', 'Rs 1, never sold', 'Price is Rs 1 and never sold. Taken out of Review. Nothing happens in Odoo until the family agrees.']];
let sGroup = 'minus', aGroup = 'odoo', sRows = [], aRows = [], asked = 0;
for (const [k, v] of Object.entries(SHOPS)) $('s-shop').append(new Option(v, k));
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }, whole = v => v.toLocaleString('en-GB').replace('-', '\u2212');
function groups(box, list, now, counts, click) { $(box).replaceChildren(...list.map(([k, name]) => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', k === now); b.append(el('span', name), el('b', whole(counts[k] || 0))); b.onclick = () => click(k); return b; })); }
const chip = (k, v, counted) => { const s = el('span', SHOPS[k] + ' ', v < 0 ? 'chip low' : 'chip'); s.append(el('b', whole(v))); if (counted) s.append(' counted ', el('b', whole(counted.n))); return s; };
function stockRow(p) {
  const li = el('li'), b = el('button'), t = el('span'), chips = el('span', null, 'chips'), sum = el('span', null, p.total < 0 ? 'sum low' : 'sum'), only = $('s-shop').value; let i;
  if (p.image) { i = el('img'); i.src = p.image; i.alt = ''; i.loading = 'lazy'; } else i = el('span', null, 'noimg');
  for (const k of Object.keys(SHOPS)) if ((!only || k === only) && (p.stock[k] || p.counted?.[k])) chips.append(chip(k, p.stock[k] || 0, p.counted?.[k]));
  t.append(el('strong', p.name), el('small', [$('s-find').value.trim() ? STOCK.find(x => x[0] === p.grp)?.[1] : '', p.why, 'Sold ' + num(p.q12) + ' in 12 months', money(p.price)].filter(Boolean).join(' · ')), chips);
  sum.append(el('small', 'In all'), el('b', whole(p.total))); b.append(i, t, sum); b.onclick = () => openCount(p); li.append(b); return li;
}
async function stockList(more) {
  const g = $('s-find').value.trim() ? 'all' : sGroup, mine = ++asked, from = more ? sRows.length : 0; if (!more) $('s-list').replaceChildren(...skel(6));
  try {
    const r = await rpc('stock_list', { p_group: g, p_shop: $('s-shop').value || null, p_q: $('s-find').value, p_from: from }); if (mine !== asked) return;
    groups('s-groups', STOCK, g, r.counts, k => { sGroup = k; $('s-find').value = ''; stockList(); }); $('s-help').textContent = g === 'all' ? 'Searching in every group.' : STOCK.find(x => x[0] === g)[2];
    sRows = more ? [...sRows, ...r.rows] : r.rows; const rows = r.rows.map(stockRow); more ? $('s-list').append(...rows) : $('s-list').replaceChildren(...(rows.length ? rows : [el('li', g === 'all' ? 'No product with stock matches that.' : 'Nothing here.', 'soft')]));
    show('s-more', sRows.length < (r.counts[g] || 0));
  } catch (e) { if (mine === asked) $('s-list').replaceChildren(el('li', e.message, 'error')); }
}
let counting = null;
function openCount(p) {
  counting = p; $('c-name').textContent = p.name; $('c-err').textContent = ''; $('c-sub').textContent = [p.old !== p.name ? 'In Odoo: ' + p.old : '', p.barcode ? 'Barcode ' + p.barcode : 'No barcode', money(p.price), p.last ? 'Last sold ' + when(p.last) : 'Not sold yet'].filter(Boolean).join(' · ');
  $('c-shops').replaceChildren(...Object.entries(SHOPS).map(([k, name]) => {
    const l = el('label'), v = p.stock[k] || 0, c = p.counted?.[k], i = el('input'); i.inputMode = 'numeric'; i.autocomplete = 'off'; i.maxLength = 5; i.dataset.shop = k; i.placeholder = 'Count'; i.value = i.dataset.was = c ? c.n : '';
    const t = el('span', name); if (c) t.append(el('small', 'Counted by ' + (members[c.by] || 'someone') + ', ' + ago(c.at))); l.append(t, el('span', 'Odoo ' + whole(v), v < 0 ? 'low' : ''), i); return l;
  })); $('count').showModal(); const here = $('s-shop').value; if (here) $('c-shops').querySelector('[data-shop="' + here + '"]').focus();
}
$('c-form').onsubmit = async e => {
  e.preventDefault(); const p = counting, inputs = [...$('c-shops').querySelectorAll('input')], changed = inputs.filter(i => i.value.trim() !== i.dataset.was), b = $('c-form').querySelector('.primary'); $('c-err').textContent = '';
  const bad = changed.find(i => !/^\d{0,5}$/.test(i.value.trim())); if (bad) { $('c-err').textContent = 'Use whole numbers, 0 or more.'; bad.focus(); return; }
  if (!changed.length) { $('count').close(); return; } b.disabled = true;
  try {
    await rpc('save_count', { p_id: p.id, p_counts: Object.fromEntries(changed.map(i => [i.dataset.shop, i.value.trim() === '' ? null : +i.value.trim()])) });
    const at = new Date().toISOString(), now = { ...p.counted }; for (const i of changed) if (i.value.trim() === '') delete now[i.dataset.shop]; else now[i.dataset.shop] = { n: +i.value.trim(), by: session.user, at };
    const n = sRows.indexOf(p), next = { ...p, counted: Object.keys(now).length ? now : null }; if (n >= 0) { sRows[n] = next; $('s-list').children[n]?.replaceWith(stockRow(next)); } $('count').close(); toast('Count saved'); if ($('item').open) openItem(p.id);   // the list stays where it is while counting
  } catch (x) { $('c-err').textContent = x.message; } finally { b.disabled = false; }
};
$('c-close').onclick = () => $('count').close(); $('s-shop').onchange = () => stockList(); $('s-more').onclick = () => stockList(true); $('s-find').oninput = () => { clearTimeout(stockList.t); stockList.t = setTimeout(stockList, 350); };
// Upload (was "For Odoo"): what our system has that Odoo does not yet (rpc odoo_pending, compared with public.odoo_state / cat_odoo / odoo_items,
// which every upload updates), and "Sent to Odoo" (rpc odoo_sent_list = public.odoo_sent, one row per change written to Odoo).
const SYNC = [['names', 'Names', 'Approved or edited names that differ from the name in Odoo now.'], ['photos', 'Photos', 'New or edited photos that are not in Odoo yet. Photos a worker put in Odoo are never replaced.'],
  ['cats', 'Categories', 'Till buttons and product categories: new, renamed, moved, new colour or picture, new order, to delete. Till buttons can only be deleted at night, when every till is closed.'], ['moves', 'Products moved', 'Products in another till button or product category than in Odoo.'],
  ['prices', 'Prices & barcodes', 'Price and barcode changes from the product card (Change price or barcode) and the Duplicates page (Price to keep). They go to Odoo before the merges. Held when a worker changed it in Odoo since, or when Odoo has a fixed price-list price for it.'],
  ['merges', 'Merges', 'Duplicates decided on the Duplicates page. The copy is archived in Odoo; if it has another barcode, that barcode is added to the kept product so every box still scans.'],
  ['archive', 'To archive', 'Products we agreed to archive that are still active in Odoo. The button holds any that still have stock or sold in the last 90 days.'], ['stock', 'Stock counts', 'Counts saved on the Stock page. Before Odoo is changed, what was sold or moved after the count is taken off.']];
const SENT = [['all', 'Everything'], ['name', 'Names'], ['photo', 'Photos'], ['category', 'Categories'], ['move', 'Products moved'], ['price', 'Prices'], ['barcode', 'Barcodes'], ['archive', 'Archived'], ['stock', 'Stock']];
let yGroup = 'names', yRows = [], yAsked = 0, yCounts = {}, yView = 'wait', ySent = 'all', yPage = 0;
// v95 (Yash: redesign): one list of everything waiting, grouped by kind, only kinds that have something; no tabs.
const Y_ORDER = ['names', 'photos', 'prices', 'merges', 'moves', 'cats', 'archive', 'stock'];
const Y_ONE = { names: ['name', 'names'], photos: ['photo', 'photos'], prices: ['price or barcode', 'prices and barcodes'], merges: ['merge', 'merges'], moves: ['product moved', 'products moved'], cats: ['category change', 'category changes'], archive: ['to archive', 'to archive'], stock: ['stock count', 'stock counts'] };
const Y_HELP = { names: 'Odoo gets the clean name.', photos: 'Square and sharp for the till. A shop\u2019s own photo stays the same picture.', prices: 'Held if a worker changed it in Odoo since, or a price list sets it.', merges: 'The copy is archived; its barcode moves to the kept product.', moves: 'Into the till button or category we chose.', cats: 'Till buttons and product categories.', archive: 'Held if it still has stock or sold in the last 90 days.', stock: 'What sold after the count is taken off first.' };
const ySecRows = {};
const syncTotal = c => ['names', 'photos', 'cats', 'moves', 'prices', 'merges', 'archive', 'stock'].reduce((a, k) => a + (+c?.[k] || 0), 0);
function syncBadge(c) { yCounts = c; const n = syncTotal(c); $('nsync').hidden = !n; $('nsync').textContent = num(n); }
const KIND_NAME = { pos: 'Till button', product: 'Product category' };
function syncView(v) { yView = v; show('y-go', false); $('y-title').textContent = v === 'sent' ? 'Sent to Odoo' : 'Upload to Odoo'; show('y-view-wait', v === 'sent'); show('y-view-sent', v !== 'sent');
  show('y-card', v !== 'sent'); show('y-secs', v !== 'sent'); show('y-groups', v === 'sent'); show('y-help', v === 'sent'); show('y-list', v === 'sent'); show('y-more', false); if (v !== 'sent') show('y-pager', false); yPage = 0; syncList(); }
async function syncList(more) {
  const mine = ++yAsked; if (!more) { yRows = []; $('y-list').replaceChildren(...skel(6)); }
  try {
    if (yView === 'sent') {
      // v96 (Yash: pagination, numbers must fit): one card per upload, 10 a page; open a card to see what it sent (50 a page).
      const r = await rpc('odoo_sent_batches', { p_type: ySent, p_page: yPage }); if (mine !== yAsked) return;
      const c = r.counts || {}; c.all = Object.values(c).reduce((a, b) => a + b, 0); show('y-go', false);
      $('y-groups').replaceChildren(...SENT.filter(([k]) => k === 'all' || c[k]).map(([k, name]) => { const b = el('button', null, 'y-chip'); b.type = 'button'; b.setAttribute('aria-pressed', k === ySent);
        b.append(el('span', name), el('b', num(c[k] || 0))); b.onclick = () => { ySent = k; yPage = 0; syncList(); }; return b; }));
      $('y-help').textContent = num(c.all) + ' changes written to Odoo in ' + num(r.batches) + ' uploads' + (r.since ? ' since ' + new Date(r.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '') + '. Each one was checked by reading it back from Odoo.';
      $('y-list').replaceChildren(...(r.rows.length ? r.rows.map(sentRun) : [el('li', 'Nothing sent yet.', 'soft')]));
      const pages = Math.max(1, Math.ceil(r.batches / 10)); show('y-pager', pages > 1); $('y-page').textContent = 'Page ' + (yPage + 1) + ' of ' + pages;
      $('y-newer').disabled = yPage === 0; $('y-older').disabled = yPage >= pages - 1; return;
    }
    if (!more && !$('y-secs').childElementCount) $('y-secs').replaceChildren(...skel(6, 'div'));
    const first = await rpc('odoo_pending', { p_type: 'names', p_from: 0 }); if (mine !== yAsked) return;
    const c = first.counts; syncBadge(c); const total = syncTotal(c), kinds = Y_ORDER.filter(k => +c[k] > 0);
    show('y-go', total > 0); $('y-card').classList.toggle('y-done', !total);
    $('y-top').textContent = total ? num(total) + (total === 1 ? ' change ready for Odoo' : ' changes ready for Odoo') : 'Odoo has everything. Nothing is waiting.';
    $('y-parts').textContent = kinds.map(k => num(c[k]) + ' ' + Y_ONE[k][+c[k] === 1 ? 0 : 1]).join(' \u00b7 ');
    show('y-warn', !!c.clash); $('y-warn').textContent = c.clash ? num(c.clash) + (c.clash === 1 ? ' was' : ' were') + ' also changed in Odoo by a worker since: look at the red line first.' : '';
    const got = await Promise.all(kinds.map(k => k === 'names' ? first : rpc('odoo_pending', { p_type: k, p_from: 0 }))); if (mine !== yAsked) return;
    const secs = kinds.map((k, i) => { ySecRows[k] = got[i].rows; return ySection(k, +c[k], got[i].rows); });
    $('y-secs').replaceChildren(...(secs.length ? secs : [el('p', 'Every change made on this site is in Odoo.', 'soft y-empty')]));
  } catch (e) { if (mine === yAsked) $('y-list').replaceChildren(el('li', e.message, 'error')); }
}
function ySection(k, n, rows) {
  const s = el('section', null, 'y-sec'), head = el('div', null, 'y-sec-h'), list = el('ul', null, 'list');
  head.append(el('h3', SYNC.find(g => g[0] === k)[1] + ' \u00b7 ' + num(n)), el('small', Y_HELP[k], 'soft'));
  list.append(...rows.map(p => syncRow(p, k))); s.append(head, list);
  if (rows.length < n) { const b = el('button', 'Show ' + num(Math.min(50, n - rows.length)) + ' more', 'y-sec-more'); b.type = 'button';
    b.onclick = async () => { b.disabled = true; try { const r = await rpc('odoo_pending', { p_type: k, p_from: ySecRows[k].length }); ySecRows[k] = [...ySecRows[k], ...r.rows]; list.append(...r.rows.map(p => syncRow(p, k)));
      if (ySecRows[k].length >= n) b.remove(); else { b.disabled = false; b.textContent = 'Show ' + num(Math.min(50, n - ySecRows[k].length)) + ' more'; } } catch (e) { toast(e.message); b.disabled = false; } };
    s.append(b); }
  return s;
}
function syncRow(p, yGroup) {
  const go = yGroup === 'cats' ? () => { cats.go(p.kind, p.what === 'gone' ? null : p.id); tab('cats'); } : () => openItem(p.id);
  const li = hit(el('li', null, 'plain y-row'), go), t = el('span'), by = p.at ? who(p.by) + ', ' + ago(p.at) : '';
  if (yGroup === 'photos') { const pair = el('span', null, 'y-pair'); pair.append(pic(p.odoo_image || (p.worker ? URL_ + '/storage/v1/object/public/product-photos/' + p.id + '/odoo-worker.jpg' : null)), el('b', '\u2192'), pic(p.image)); li.append(pair); }
  else if (yGroup !== 'cats') li.append(pic(p.image));
  t.append(el('strong', p.name || ''));
  if (yGroup === 'names') t.append(el('small', 'Now in Odoo: ' + (p.odoo || 'unknown')));
  if (yGroup === 'photos') t.append(el('small', (p.worker ? 'The shop\u2019s photo, made sharp' : p.odoo_image ? 'Replaces our earlier photo' : 'First photo in Odoo') + (p.general ? ' \u00b7 general image' : '')));
  if (yGroup === 'cats') t.append(el('small', KIND_NAME[p.kind] + ' \u00b7 ' + p.detail));
  if (yGroup === 'moves') t.append(el('small', KIND_NAME[p.kind] + ': ' + p.was + ' \u2192 ' + p.now));
  if (yGroup === 'merges') t.append(el('small', 'Copy of: ' + p.keep_name + ' · ' + (p.barcode && p.barcode !== p.keep_barcode ? 'its barcode ' + p.barcode + ' moves to it' : p.barcode ? 'same barcode' : 'no barcode') + (Math.abs(p.price - p.keep_price) >= 0.5 ? ' · price to keep Rs ' + p.price + ' (Odoo Rs ' + p.keep_price + '): the price change goes first' : '')));
  if (yGroup === 'prices') { t.append(el('small', pbText(p) + (p.source === 'dup' ? ' · from the Duplicates page' : '') + (p.note ? ' · ' + p.note : ''))); if (p.clash) t.append(el('small', 'Changed in Odoo since (a worker did it): the button will hold it', 'y-clash')); }
  if (yGroup === 'archive') t.append(el('small', p.note || ''));
  if (yGroup === 'stock') t.append(el('small', (SHOPS[p.shop] || p.shop) + ': counted ' + whole(p.qty) + ', Odoo says ' + whole(p.odoo || 0)));
  if (p.odoo_now) t.append(el('small', 'Changed in Odoo since: ' + p.odoo_now + ' (a worker did it, check first)', 'y-clash'));
  if (by) t.append(el('small', by, 'y-by'));
  li.append(t); return li;
}
const SENT_TYPE = { name: 'Name', photo: 'Photo', category: 'Categories', move: 'Moved', archive: 'Archived', stock: 'Stock', barcode: 'Barcode', price: 'Price' };
// One line for a waiting price/barcode change (Upload page, upload window, product card).
const pbText = p => [p.price != null ? 'Price ' + money(p.odoo_price) + ' \u2192 ' + money(p.price) : '', p.barcode != null ? (p.barcode ? 'Barcode ' + (p.odoo_barcode || 'none') + ' \u2192 ' + p.barcode + (p.keep_old ? ' (old one still scans)' : '') : 'Barcode ' + p.odoo_barcode + ' taken off') : ''].filter(Boolean).join(' \u00b7 ');
const SENT_MANY = { name: ['name', 'names'], photo: ['photo', 'photos'], category: ['category', 'categories'], move: ['product moved', 'products moved'], archive: ['archived', 'archived'], stock: ['stock count', 'stock counts'], barcode: ['barcode', 'barcodes'], price: ['price', 'prices'] };
function sentRun(g) {   // one upload: when, who, what, result; opens to its changes
  const li = el('li', null, 'y-run'), head = el('button', null, 'y-run-h'), body = el('div', null, 'y-run-b'); head.type = 'button'; head.setAttribute('aria-expanded', 'false'); body.hidden = true;
  const t1 = new Date(g.first_at), t2 = new Date(g.last_at), d = t2.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), hm = x => x.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const what = Object.entries(g.types || {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => num(n) + ' ' + (SENT_MANY[k] || [k, k])[n === 1 ? 0 : 1]).join(' \u00b7 ');
  const left = el('span', null, 'y-run-t'); left.append(el('strong', what), el('small', d + ', ' + (hm(t1) === hm(t2) ? hm(t2) : hm(t1) + '\u2013' + hm(t2)) + ' \u00b7 ' + (g.batch >= 100 ? 'Upload button, ' + who(g.by) : g.batch > 0 ? 'By Claude' : 'Before the button') + (g.batch > 0 ? ' \u00b7 batch ' + g.batch : '')));
  head.append(left, el('span', g.bad ? num(g.bad) + ' held' : '\u2713 All OK', g.bad ? 'y-run-bad' : 'y-run-ok'), el('span', '\u203a', 'y-run-arrow'));
  let from = 0; const list = el('ul', null, 'list'), nav = el('div', null, 'y-pager y-run-pager'), prev = el('button', '\u2039 Back'), next = el('button', 'Next \u203a'), at = el('span'); prev.type = next.type = 'button'; nav.append(prev, at, next); body.append(list, nav);
  const load = async () => { list.replaceChildren(...skel(3)); try { const r = await rpc('odoo_sent_list', { p_type: ySent, p_from: from, p_batch: g.batch }); list.replaceChildren(...r.rows.map(sentRow));
      const n = ySent === 'all' ? g.n : (g.types || {})[ySent] || g.n, pages = Math.ceil(n / 50); nav.hidden = pages <= 1; at.textContent = (from / 50 + 1) + ' of ' + pages; prev.disabled = from === 0; next.disabled = from + 50 >= n; } catch (e) { list.replaceChildren(el('li', e.message, 'error')); } };
  prev.onclick = () => { from = Math.max(0, from - 50); load(); }; next.onclick = () => { from += 50; load(); };
  head.onclick = () => { const open = body.hidden; body.hidden = !open; head.setAttribute('aria-expanded', String(open)); li.classList.toggle('open', open); if (open && !list.childElementCount) load(); };
  li.append(head, body); return li;
}
function sentRow(p) {
  const li = el('li', null, 'plain y-row' + (p.product ? '' : ' y-flat')), t = el('span');
  if (p.product) { hit(li, () => openItem(p.product)); li.append(pic(p.image)); }
  t.append(el('strong', p.name || ''));
  const bits = [SENT_TYPE[p.type] || p.type, p.kind ? KIND_NAME[p.kind] : '', new Date(p.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' \u00b7 ');
  t.append(el('small', bits)); if (p.detail) t.append(el('small', p.detail));
  t.append(el('small', p.result === 'ok' ? 'Read back OK' : 'Result: ' + p.result, p.result === 'ok' ? 'y-ok' : 'y-clash'));
  li.append(t); return li;
}
$('y-view-wait').onclick = () => syncView('wait'); $('y-view-sent').onclick = () => syncView('sent');
$('y-more').onclick = () => syncList(true);
$('y-newer').onclick = () => { yPage = Math.max(0, yPage - 1); syncList(); $('sync').scrollIntoView({ block: 'start' }); }; $('y-older').onclick = () => { yPage++; syncList(); $('sync').scrollIntoView({ block: 'start' }); };

// Upload to Odoo button (v57): edge function odoo-upload writes names, till photos and products moved with the skill's checks and reads them back.
// What to write comes from our database (rpc odoo_upload_items); the page only makes the till photos (site/till.js) and shows what happens.
const UP_FN = '/functions/v1/odoo-upload', UP_CHUNK = 20;
let upItems = null, upRunning = false;
const upCall = b => api(UP_FN, { method: 'POST', body: JSON.stringify(b), slow: true });
const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
// The till photo: the one saved when the photo was added (<uuid>-till.jpg), else made now from the clean photo with till().
async function tillBlob(p) {
  const m = (p.src || '').match(/\/product-photos\/(\d+\/[0-9a-f-]{36})(-g)?\.jpg$/);
  if (m) try { const r = await fetch(URL_ + '/storage/v1/object/public/product-photos/' + m[1] + '-till.jpg', { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.blob(); } catch { /* make it below */ }
  const from = cleanOf(p.src) || p.src; let blob;
  if (from.startsWith(URL_)) { const r = await fetch(from, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Fail('The photo did not open'); blob = await r.blob(); }
  else blob = await api('/functions/v1/photo', { method: 'POST', body: JSON.stringify({ url: from }), slow: true, blob: true });
  const bmp = await createImageBitmap(blob), c = till(bmp, !!p.general); bmp.close();
  const t = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)); if (!t) throw new Fail('The till photo could not be made'); return t;
}
function upClose() { if (upRunning) return; $('up').close(); upItems = null; syncList(); }
$('up-cancel').onclick = upClose; $('up').oncancel = e => { e.preventDefault(); upClose(); };
$('y-go').onclick = async () => {
  const d = $('up'), body = $('up-body'); upItems = null; $('up-go').hidden = false; $('up-go').disabled = true; $('up-go').textContent = 'Upload'; $('up-cancel').textContent = 'Cancel'; $('up-cancel').disabled = false;
  show('up-warn', false); $('up-msg').textContent = 'Looking at what is waiting...'; body.replaceChildren(); d.showModal();
  try {
    const r = await rpc('odoo_upload_items'), photos = r.photos.map(p => ({ ...p, jpg: null, err: null }));
    const cats = r.cats || [], arch = r.archives || [], stocks = r.stocks || [], prices = r.prices || [];
    const n = r.names.length + photos.length + r.moves.length + r.merges.length + cats.length + arch.length + stocks.length + prices.length;
    if (!n) { $('up-msg').textContent = 'Nothing to upload: Odoo has everything.'; $('up-cancel').textContent = 'Close'; return; }
    $('up-msg').textContent = [[r.names.length, 'name'], [photos.length, 'photo'], [r.moves.length, 'product moved', 'products moved'], [prices.length, 'price or barcode change'], [r.merges.length, 'duplicate merged', 'duplicates merged'], [cats.length, 'category change'], [arch.length, 'product archived', 'products archived'], [stocks.length, 'stock count']].filter(x => x[0]).map(([k, a, b]) => num(k) + ' ' + (k === 1 ? a : b || a + 's')).join(', ') + ' will go to Odoo. Each one is checked against Odoo first, written, then read back.';
    const list = el('ul', null, 'list up-list'), tiles = el('div', null, 'up-tiles');
    for (const p of cats.slice(0, 100)) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'); t.append(el('strong', (p.what === 'gone' ? 'Delete: ' : '') + p.label), el('small', KIND_NAME[p.kind] + ' \u00b7 ' + p.detail)); li.append(t); list.append(li); }
    for (const p of r.names.slice(0, 100)) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'); t.append(el('strong', p.name), el('small', 'In Odoo now: ' + (p.iname || ''))); li.append(t); list.append(li); }
    for (const p of r.moves.slice(0, 100)) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'); t.append(el('strong', p.name), el('small', p.was + ' \u2192 ' + p.now)); li.append(pic(p.image), t); list.append(li); }
    for (const p of prices.slice(0, 100)) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'); t.append(el('strong', p.name), el('small', pbText(p))); li.append(pic(p.image), t); list.append(li); }
    for (const p of r.merges.slice(0, 100)) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'); t.append(el('strong', 'Merge: ' + p.name), el('small', 'Archived as a copy of ' + p.keep_name + (p.barcode && p.barcode !== p.keep_barcode ? '; barcode ' + p.barcode + ' moves to it' : ''))); li.append(pic(p.image), t); list.append(li); }
    for (const p of arch.slice(0, 100)) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'); t.append(el('strong', 'Archive: ' + p.name), el('small', p.note || '')); li.append(pic(p.image), t); list.append(li); }
    for (const p of stocks.slice(0, 100)) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'); t.append(el('strong', 'Stock: ' + p.name), el('small', (SHOPS[p.shop] || p.shop) + ': counted ' + whole(p.qty) + ', Odoo says ' + whole(p.odoo || 0))); li.append(pic(p.image), t); list.append(li); }
    if ([r.names, r.moves, r.merges, cats, arch, stocks, prices].some(a => a.length > 100)) list.append(el('li', 'And more...', 'soft'));
    for (const p of photos) { const f = el('figure'), img = el('img'); img.alt = ''; f.append(img, el('figcaption', p.name)); p.tile = f; p.img = img; tiles.append(f); }
    if (photos.length) body.append(el('p', 'Till photos (what the till will show):', 'soft up-h'), tiles);
    if (list.children.length) body.append(list);
    let left = photos.length; const ready = () => { $('up-go').disabled = left > 0; $('up-go').textContent = left ? 'Making till photos... ' + left : 'Upload ' + num(n) + (n === 1 ? ' change' : ' changes'); };
    ready(); upItems = { names: r.names, moves: r.moves, merges: r.merges, cats, arch, stocks, prices, photos };
    let k = 0; const make = async () => { while (k < photos.length) { const p = photos[k++]; try { const b = await tillBlob(p); p.jpg = await b64(b); p.img.src = URL.createObjectURL(b); } catch (e) { p.err = e.message; p.tile.classList.add('bad'); p.tile.append(el('small', 'Photo did not open: skipped')); } left--; if (upItems?.photos === photos) ready(); } };
    await Promise.all([make(), make(), make()]);
  } catch (e) { $('up-msg').textContent = e.message; $('up-cancel').textContent = 'Close'; }
};
$('up-go').onclick = async () => {
  if (!upItems || upRunning) return;
  // Four groups, each sent in its own chunks: new and changed categories first (parents before children), prices and barcodes (a merge needs its new price in Odoo first), then the products, then deletes last.
  const cat = p => ({ type: 'cat', id: p.id, what: p.what });
  const parts = [upItems.cats.filter(p => p.what !== 'gone').map(cat), upItems.prices.map(p => ({ type: 'price', id: p.id })),
    [...upItems.moves.map(p => ({ type: 'move', id: p.id })), ...upItems.names.map(p => ({ type: 'name', id: p.id })), ...upItems.merges.map(p => ({ type: 'merge', id: p.id })),
     ...upItems.arch.map(p => ({ type: 'archive', id: p.id })), ...upItems.stocks.map(p => ({ type: 'stock', id: p.id, shop: p.shop })), ...upItems.photos.filter(p => p.jpg).map(p => ({ type: 'photo', id: p.id, jpg: p.jpg }))],
    upItems.cats.filter(p => p.what === 'gone').map(cat)];
  const chunks = parts.flatMap(a => { const out = []; for (let i = 0; i < a.length; i += UP_CHUNK) out.push(a.slice(i, i + UP_CHUNK)); return out; }), total = chunks.reduce((a, c) => a + c.length, 0);
  if (!total) return;
  upRunning = true; $('up-go').disabled = true; $('up-cancel').disabled = true; const all = [], body = $('up-body'); let open = 0, run = null, saveErr = '';
  const stop = e => { e.preventDefault(); e.returnValue = ''; }; addEventListener('beforeunload', stop);
  try {
    $('up-msg').textContent = 'Connecting to Odoo...';
    const st = await upCall({ action: 'start' });
    if (st.busy) throw new Fail(st.busy + ' is uploading to Odoo right now (since ' + new Date(st.since).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '). Try again when it is done.');
    run = st.run; open = st.open_tills || 0;
    let sent = 0;
    for (const part of chunks) {
      sent += part.length; $('up-msg').textContent = 'Uploading ' + num(sent) + ' of ' + num(total) + '... Keep this page open.';
      const r = await upCall({ action: 'chunk', run, items: part });
      all.push(...r.results); if (!r.saved) { saveErr = r.save_error || 'unknown'; break; }
    }
  } catch (e) { all.push({ type: 'error', result: 'error', m: e.message }); }
  if (run) { const c = {}; for (const x of all) c[x.result] = (c[x.result] || 0) + 1; await upCall({ action: 'finish', run, counts: c, open_tills: open }).catch(() => null); }
  removeEventListener('beforeunload', stop); upRunning = false; upItems = null;
  const ok = all.filter(x => x.result === 'ok'), other = all.filter(x => x.result !== 'ok' && x.result !== 'nothing');
  $('up-msg').textContent = ok.length ? num(ok.length) + (ok.length === 1 ? ' change is' : ' changes are') + ' in Odoo and read back OK.' + (other.length ? ' ' + num(other.length) + ' not done: see below.' : '') : 'Nothing was changed in Odoo.' + (other.length ? ' See below.' : '');
  show('up-warn', !!saveErr); $('up-warn').textContent = saveErr ? 'Odoo was changed but our list could not be updated (' + saveErr + '). Do not press Upload again: tell Claude.' : '';
  const note = el('p', null, 'up-note');
  if (open && ok.length) note.append(el('b', 'Note: '), (open === 1 ? '1 till is' : open + ' tills are') + ' still open in the shops. ' + (open === 1 ? 'It shows' : 'They show') + ' these changes after pressing F5, or by ' + (open === 1 ? 'itself' : 'themselves') + ' tomorrow morning.');
  const list = el('ul', null, 'list up-list');
  for (const x of [...other, ...ok]) { const li = el('li', null, 'plain y-row y-flat'), t = el('span'), kind = { name: 'Name', photo: 'Photo', move: 'Moved', merge: 'Merged', price: 'Price & barcode', archive: 'Archived', stock: 'Stock', cat: KIND_NAME[x.kind] || 'Category' }[x.type] || 'Odoo';
    t.append(el('strong', (x.result === 'ok' ? '\u2713 ' : '\u2715 ') + kind + (x.label ? ': ' + x.label : '')), el('small', x.m || x.detail || '', x.result === 'ok' ? 'y-ok' : 'y-clash')); li.append(t); list.append(li); }
  body.replaceChildren(...(note.childNodes.length ? [note] : []), list); $('up-go').hidden = true; $('up-cancel').disabled = false; $('up-cancel').textContent = 'Close';
};
function archiveRow(p) {
  const li = el('li', null, 'plain'), t = el('span'), left = p.total ? 'Odoo still shows stock ' + whole(p.total) : '';
  t.append(el('strong', p.name), el('small', [p.kept ? 'Kept: ' + p.kept : '', p.on ? 'Last changed ' + when(p.on) : '', p.at ? (members[p.by] || 'Someone') + ', ' + ago(p.at) : '', p.last ? 'Last sold ' + when(p.last) : aGroup === 'odoo' ? '' : 'Never sold', p.barcode ? 'Barcode ' + p.barcode : 'No barcode', money(p.price)].filter(Boolean).join(' · ')));
  if (left) t.append(el('small', left, 'low')); li.append(t); return li;
}
let aAsked = 0;
async function archiveList(more) {
  const mine = ++aAsked; if (!more) $('a-list').replaceChildren(...skel(6));
  try {
    const r = await rpc('archive_list', { p_kind: aGroup, p_q: $('a-find').value, p_from: more ? aRows.length : 0 }); if (mine !== aAsked) return;
    groups('a-groups', ARCHIVE, aGroup, r.counts, k => { aGroup = k; archiveList(); }); $('a-help').textContent = ARCHIVE.find(g => g[0] === aGroup)[2];
    aRows = more ? [...aRows, ...r.rows] : r.rows; const rows = r.rows.map(archiveRow); more ? $('a-list').append(...rows) : $('a-list').replaceChildren(...(rows.length ? rows : [el('li', 'Nothing here.', 'soft')])); show('a-more', aRows.length < (r.counts[aGroup] || 0));
  } catch (e) { if (mine === aAsked) $('a-list').replaceChildren(el('li', e.message, 'error')); }
}
$('a-more').onclick = () => archiveList(true); $('a-find').oninput = () => { clearTimeout(archiveList.t); archiveList.t = setTimeout(archiveList, 350); }; 
const NAV = { now: null, first: true }; // Chrome Back/Forward (see navPush at the end)
const TABS = ['home', 'sales', 'browse', 'cats', 'review', 'quick', 'dups', 'skipped', 'stock', 'archive', 'sync', 'act'], WORK = ['review', 'quick', 'dups', 'skipped'];
function tab(which, fromBack) {
  if (which !== 'review' && backTo) { const b = backTo; backTo = null; rpc('cancel_open', { p_id: b.id }).catch(() => {}); }   // left without a decision: as it was
  if (!TABS.includes(which)) which = 'home'; sessionStorage.setItem('sunsik-at', which); if (which !== 'dups') fromReview = false; closeMenus();
  if (which !== 'quick' && quick.length) { quick = []; show('q-page', false); rpc('leave_quick').catch(() => {}); }
  for (const t of TABS) { show(t, t === which); const b = $('tab-' + t); if (b) t === which ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
  const opn = which === 'review' && backTo;   // v106 (Yash): a product opened for a change belongs to the page it came from, not To do
  if (opn) { $('tab-review').removeAttribute('aria-current'); const o = $('tab-' + (backTo.tab === 'stock' || backTo.tab === 'archive' ? 'browse' : backTo.tab)); if (o && backTo.tab !== 'review') o.setAttribute('aria-current', 'page'); }
  WORK.includes(which) && !opn ? $('work-btn').setAttribute('aria-current', 'page') : $('work-btn').removeAttribute('aria-current');
  if (which === 'stock' || which === 'archive') $('tab-browse').setAttribute('aria-current', 'page');   // Stock and Archive live under Products (v85)
  scrollTo(0, 0); refreshCounts(); if (!tab.money) { tab.money = true; rpc('dashboard_live').then(d => { canMoney = !!d?.money; show('tab-sales', canMoney); }).catch(() => { tab.money = false; }); }
  if (!fromBack) navPush(which === 'cats' ? { tab: 'cats', ...cats.where() } : { tab: which });
  if (which === 'act' && !fromBack) { act.show = tab.actShow || 'all'; act.when = 'today'; tab.actShow = null; }   // v107 (Yash): Activity opens on All, today
  if (which === 'act') activity(); else if (which === 'home') home(); else if (which === 'sales') salesPage(); else if (which === 'browse') browse(); else if (which === 'quick') nextQuick(); else if (which === 'dups') nextDup(); else if (which === 'skipped') skipped(); else if (which === 'stock') stockList(); else if (which === 'archive') archiveList(); else if (which === 'cats') cats.show(); else if (which === 'sync') syncList(); else if (!product) next();
}
// Phone navbar at the bottom (v76): mirrors the top nav (which pages exist, the current one, the counts); To do and More open a sheet.
const BMORE = [['cats', 'Categories', 'Till buttons and product categories'], ['sync', 'Upload', 'Waiting to upload to Odoo', 'nsync']];
function bnavSync() {
  const cur = TABS.find(t => $('tab-' + t)?.getAttribute('aria-current') === 'page');
  for (const b of $('bnav').querySelectorAll('button')) { const g = b.dataset.go;
    if (g === 'sales') b.hidden = $('tab-sales').hidden;
    if (g === 'todo') b.hidden = !$('tab-sales').hidden;   // 5 buttons at most: with Sales, To do moves into More
    const on = g === cur || (g === 'todo' && WORK.includes(cur)) || (g === 'more' && BMORE.some(m => m[0] === cur)); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
  for (const x of $('bnav').querySelectorAll('.bbadge')) { const ids = x.dataset.of === 'nsync' && $('tab-sales').hidden === false ? ['nsync', 'nwork'] : [x.dataset.of];
    const n = ids.reduce((a, id) => { const src = $(id); return a + (src && !src.hidden ? +(src.textContent || '').replace(/\D/g, '') || 0 : 0); }, 0); x.hidden = !n; x.textContent = n ? num(n) : ''; }
}
function sheet(title, rows) {
  $('sheet-title').textContent = title;
  $('sheet-list').replaceChildren(...rows.map(([label, sub, count, go, cls]) => { const b = el('button', null, 'sheet-row' + (cls ? ' ' + cls : '')); b.type = 'button'; const t = el('span'); t.append(el('strong', label)); if (sub) t.append(el('small', sub)); b.append(t); if (count) b.append(el('b', count)); b.onclick = () => { closeSheet(); go(); }; return b; }));
  $('sheet').hidden = false; document.body.classList.add('sheet-open'); $('sheet-list').querySelector('button')?.focus();
}
function closeSheet() { $('sheet').hidden = true; document.body.classList.remove('sheet-open'); }
$('sheet').onclick = e => { if (e.target === $('sheet')) closeSheet(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });
const cnt = id => { const x = $(id); return x && !x.hidden ? x.textContent.trim() : ''; };
for (const b of $('bnav').querySelectorAll('button')) b.onclick = () => {
  const g = b.dataset.go;
  if (g === 'todo') return todoSheet();
  if (g === 'more') return sheet('More', [...($('tab-sales').hidden ? [] : [['To do', 'Check products, duplicates, shop changes', cnt('nwork'), () => todoSheet()]]), ...BMORE.map(([t, label, sub, n]) => [label, sub, n ? cnt(n) : '', () => tab(t)]), [$('me-name').textContent || 'Account', 'Log out of Sunsik on this phone', '', () => $('logout').click(), 'out']]);
  tab(g);
};
function todoSheet() {
  return sheet('To do', [['Shop changes', 'Problems in what the shops changed', cnt('ncheck'), () => { tab.actShow = 'check'; tab('act'); }], ['Check products', 'Names and photos, 24 on a page', cnt('nquick'), () => tab('quick')], ['Duplicates', 'Two products, one barcode', cnt('ndups'), () => tab('dups')]/* , ['Skipped', 'Skipped by both of you', cnt('nskipped'), () => tab('skipped')] (v107: out of To do, kept for later) */]);
}
new MutationObserver(bnavSync).observe($('nav'), { subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-current'], childList: true, characterData: true });

// Activity page (v85): one timeline of what happened to the products. Shops = changes the workers made in Odoo (public.shop_changes,
// kept day by day by odoo-sales, checked here with Looks right / Not right); Us = what Yash and Tisha did on this site (rpc team_feed).
// Made with the workers in mind: plain words, one list, filters, and each shop change carries the worker's Odoo user id (by_uid) for roles later.
const act = { show: 'all', when: 'today', who: '', what: '', shop: '' }; let actRows = [], actAsked = 0, actSeen = null;
const ACT_SEEN = 'sunsik-act-seen', needs = x => x.src === 'shop' && x.warn?.length && !x.checked;
const ACT_WHEN = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', '7 days'], ['month', '30 days']];
const ACT_WHAT = [['', 'Everything'], ['new', 'New products'], ['name', 'Names'], ['price', 'Prices'], ['barcode', 'Barcodes'], ['active', 'Archives'], ['photo', 'Photos'], ['other', 'Other']];
const actRange = w => { const t = muDay(); return w === 'yesterday' ? [addDays(t, -1), addDays(t, -1)] : w === 'week' ? [addDays(t, -6), t] : w === 'month' ? [addDays(t, -29), t] : [t, t]; };
const SHOP_VERB = c => c.fields?.new || c.what === 'new' ? 'added a new product' : c.fields?.active ? (c.fields.active[1] ? 'brought back' : 'archived') : c.fields?.name ? 'renamed' : c.fields?.price ? 'changed the price of' : c.fields?.barcode ? 'changed the barcode of' : c.fields?.photo ? 'put a new photo on' : 'changed';
const US_KIND = w => /price|barcode/.test(w) ? 'price' : /name/.test(w) ? 'name' : /photo/.test(w) ? 'photo' : /archive/.test(w) ? 'active' : 'other';
const kindsOf = x => x.src === 'us' ? [US_KIND(x.what)] : (k => k.length ? k : ['other'])(['new', 'name', 'price', 'barcode', 'active', 'photo'].filter(k => x.fields?.[k]));
const muAt = ts => new Date(Date.parse(ts) + 4 * 36e5).toISOString().slice(0, 16).replace('T', ' ');
async function activity(opts) {
  Object.assign(act, opts || {}); const mine = ++actAsked, [from, to] = actRange(act.when);
  if (!actRows.length || opts !== undefined) $('act-list').replaceChildren(...skel(6, 'div'));
  actDraw(true);
  const load = await actLoad(mine, from, to); if (!load) return;
  if (actSeen === null) { actSeen = localStorage.getItem(ACT_SEEN) || ''; localStorage.setItem(ACT_SEEN, muAt(new Date().toISOString())); }
  actDraw(); refreshCounts();
  // v91: shown at once from our tables; Odoo is read after that (at most every 3 minutes) and the page is drawn again when something came in
  if (canMoney && to === muDay()) { const r = await salesRefresh().catch(() => null); if (r && !r.cached && mine === actAsked && await actLoad(mine, from, to)) { actDraw(); refreshCounts(); } }
}
async function actLoad(mine, from, to) {
  try {
    const [sc, us] = await Promise.all([rpc('shop_changes_list', { p_from: from, p_to: to }), rpc('team_feed', { p_before: new Date(Date.parse(addDays(to, 1) + 'T00:00:00+04:00')).toISOString(), p_limit: 200 })]);
    if (mine !== actAsked) return false;
    const shops = sc.rows.map(c => ({ ...c, src: 'shop' }));
    const G = new Map(), ours = [];   // our own work: same person + same action within 10 minutes = one line (as on the Dashboard)
    for (const x of us.rows) { const at = muAt(x.at); if (at.slice(0, 10) < from || /^before_restart/.test(x.what)) continue; const k = x.kind === 'product' ? x.who + '|' + x.what : null, g = k && G.get(k);
      if (g && Date.parse(g.last) - Date.parse(x.at) < 600e3) { g.rows.push(x); g.last = x.at; } else { const n = { src: 'us', who: x.who, by: members[x.who] || 'Someone', what: x.what, kind: x.kind, at, last: x.at, rows: [x] }; ours.push(n); if (k) G.set(k, n); } }
    actRows = [...shops, ...ours].sort((a, b) => b.at.localeCompare(a.at)); return true;
  } catch (e) { if (mine === actAsked) $('act-list').replaceChildren(el('p', e.message, 'soft')); return false; }
}
function actDraw(headOnly) {
  const open = actRows.filter(needs).length;
  seg($('act-show'), [['check', 'Needs attention' + (open ? ' (' + open + ')' : '')], ['shop', 'At the shops'], ['us', 'By us'], ['all', 'All']], act.show, k => { act.show = k; actDraw(); });
  seg($('act-when'), ACT_WHEN, act.when, k => activity({ when: k }));
  const opt = (box, list, cur, go) => { box.replaceChildren(...list.map(([v, t]) => { const o = el('option', t); o.value = v; o.selected = v === cur; return o; })); box.onchange = () => { go(box.value); actDraw(); }; };
  const people = [...new Set(actRows.map(x => x.by).filter(Boolean))].sort();
  opt($('act-who'), [['', 'Everyone'], ...people.map(p => [p, p])], act.who, v => act.who = v);
  opt($('act-what'), ACT_WHAT, act.what, v => act.what = v);
  opt($('act-shop'), [['', 'Every shop'], ...[1, 2, 3, 4].map(i => [String(i), SHOP_NAME[i]])], act.shop, v => act.shop = v);
  if (headOnly) return;
  const rows = actRows.filter(x => (act.show === 'all' || (act.show === 'check' ? needs(x) : x.src === act.show))
    && (!act.who || x.by === act.who) && (!act.what || kindsOf(x).includes(act.what)) && (!act.shop || (x.src === 'shop' && String(x.shop) === act.shop)));
  const out = []; let day = '';
  for (const x of rows) { const d = x.at.slice(0, 10); if (d !== day) { day = d; out.push(el('h4', d === muDay() ? 'Today' : d === addDays(muDay(), -1) ? 'Yesterday' : dayName(d), 'act-day')); } out.push(x.src === 'shop' ? actShop(x) : actUs(x)); }
  const toClean = actRows.filter(x => x.src === 'shop' && x.step === 'clean').length;   // v90: one button for all of them, no clicking one by one
  if (toClean) { const bar = el('div', null, 'act-cleanall'), b = el('button', 'Clean them', 'act-clean'); b.type = 'button'; b.onclick = () => { quickKind = 'new'; localStorage.setItem('sunsik-qkind', 'new'); tab('quick'); };
    bar.append(el('span', num(toClean) + (toClean === 1 ? ' change' : ' changes') + ' from the shops to clean (new products, photos, names)'), b); out.unshift(bar); }
  $('act-list').replaceChildren(...(out.length ? out : [el('p', act.show === 'check' ? 'Nothing needs attention. The shops\u2019 changes look fine.' : 'Nothing here for this choice.', 'soft act-empty')]));
}
function actHead(x, verb) {
  const top = el('div', null, 'act-h'); top.append(el('b', x.by || '?'), el('span', ' ' + verb)); const meta = [x.src === 'shop' && x.shop ? SHOP_NAME[x.shop] : x.src === 'us' ? 'on this site' : '', x.at.slice(11)].filter(Boolean).join(' \u00b7 ');
  top.append(el('small', meta)); return top;
}
function actShop(c) {
  const box = el('article', null, 'act-i s-shop' + (needs(c) ? ' warn' : '')), pic = c.img ? el('img') : el('span', (c.by || '?').slice(0, 1).toUpperCase(), 'act-av');
  if (c.img) { pic.src = c.img; pic.alt = ''; pic.loading = 'lazy'; } const body = el('div', null, 'act-b');
  const name = c.product_id ? hit(el('strong', c.name, 'go'), () => openItem(c.product_id, { name: c.name, detail: c.detail, by: c.by, at: c.at, img: c.img })) : el('strong', c.name);
  const head = actHead(c, SHOP_VERB(c)); if (actSeen && c.at > actSeen) head.insertBefore(el('em', 'New', 'act-new'), head.lastChild);
  body.append(head, name, el('p', c.detail, 'act-d'));
  if (c.warn?.length) { const w = el('div', null, 'act-warn'); for (const t of c.warn) w.append(el('span', t)); body.append(w); }
  if (c.warn?.length) { const row = el('div', null, 'act-check');   // a problem in the data (v88): it goes away by itself once Odoo is right; Ignore only for a false alarm
    if (c.checked) { row.append(el('span', 'Ignored \u00b7 ' + (members[c.checked_by] || 'someone'), 'act-mark ok')); const undo = el('button', 'Undo', 'linkish'); undo.type = 'button'; undo.onclick = () => actMark(c, null); row.append(undo); }
    else { const ok = el('button', 'Ignore', 'linkish'); ok.type = 'button'; ok.title = 'Only if it is not a real problem'; ok.onclick = () => actMark(c, 'ok'); row.append(el('small', 'Goes away by itself when it is put right in Odoo', 'soft'), ok); }
    body.append(row); }
  if (c.step) {   // v89: a new product or a new photo from the shops, and where it is in our cleaning (rpc shop_changes_list step)
    const row = el('div', null, 'act-step');
    if (c.step === 'clean') { const b = el('button', 'Clean it', 'act-clean'); b.type = 'button'; b.onclick = () => cleanIt(c, b); row.append(el('span', c.what === 'new' || (c.fields?.name && c.fields?.photo) ? 'Name and photo to clean' : c.fields?.name ? 'New name to standardize' : 'Photo to make sharp', 'act-st'), b); }
    else row.append(el('span', c.step === 'done' ? '\u2713 Done in Odoo' : '\u2713 Cleaned \u00b7 goes to Odoo with the next Upload', 'act-st ok'));
    body.append(row); }
  box.append(pic, body); return box;
}
// Clean it: bring the product from Odoo now (odoo-sales {bring}: reads it, copies the worker's photo), then open it first in Check products.
async function cleanIt(c, b) {
  if (b.disabled) return; if (c.inq) { quickKind = ''; quickFirst = c.product_id; tab('quick'); return; }   // already in Check products (the live read brings them by itself)
  b.disabled = true; b.textContent = 'Opening...';
  try { const r = await api(SALES_FN, { method: 'POST', body: JSON.stringify({ bring: c.product_id, kind: c.what === 'new' ? 'new' : c.fields?.name ? 'name' : 'photo' }), slow: true });
    if (r?.result === 'skipped') { toast('This product is archived or a duplicate copy: nothing to clean.'); b.disabled = false; b.textContent = 'Clean it'; return; }
    quickKind = ''; quickFirst = c.product_id; tab('quick'); }
  catch (e) { toast(e.message); b.disabled = false; b.textContent = 'Clean it'; }
}
async function actMark(c, check, note) {
  try { await rpc('shop_change_mark', { p_id: c.id, p_check: check, p_note: note || null }); Object.assign(c, { checked: check, checked_by: check ? session.user : null, note: note || (check ? null : c.note) }); actDraw(); refreshCounts(); }
  catch (e) { toast(e.message); }
}
function actUs(g) {
  const box = el('article', null, 'act-i s-us'), body = el('div', null, 'act-b'), first = g.rows[0];
  const low = t => t.charAt(0).toLowerCase() + t.slice(1), verb = g.kind === 'cat' ? low(FEED[g.what] || 'Categories') : low(FEED[g.what] || g.what.replace(/_/g, ' '));
  body.append(actHead(g, verb + (g.rows.length > 1 ? ' \u00b7 ' + num(g.rows.length) + ' products' : '')));
  if (g.kind === 'cat') body.append(el('p', first.detail, 'act-d'));
  else { const ul = el('ul', null, 'act-names'); for (const r of g.rows.slice(0, 4)) ul.append(r.id ? hit(el('li', r.name, 'go'), () => openItem(r.id)) : el('li', r.name)); if (g.rows.length > 4) ul.append(el('li', 'and ' + num(g.rows.length - 4) + ' more', 'soft')); body.append(ul); }
  box.append(el('span', (g.by || '?').slice(0, 1).toUpperCase(), 'act-av us'), body); return box;
}
$('d-changes-all').onclick = () => tab('act');
$('act-refresh').onclick = () => activity({});
$('go-check').onclick = () => { closeMenus(); tab.actShow = 'check'; tab('act'); };
for (const b of document.querySelectorAll('.p-views button')) b.onclick = () => tab(b.dataset.pv);
// Opening screen (#boot): goes away when the first page has something to show (or after 8 s at most).
function bootDone() { const b = $('boot'); if (!b || b.classList.contains('out')) return; b.classList.add('out'); setTimeout(() => b.remove(), 400); }
setTimeout(bootDone, 8000);
// Grey moving bars while a list loads (instead of a "Loading..." line).
const skel = (n, tag = 'li') => Array.from({ length: n }, (_, i) => { const x = el(tag, null, 'skel'); x.style.setProperty('--w', [92, 70, 84, 60, 78][i % 5] + '%'); return x; });
async function start() {
  show('login', !session); show('nav', !!session); show('bnav', !!session); closeSheet(); show('search', !!session); for (const t of TABS) show(t, false); quick = []; product = dup = null;
  if (!session) { bootDone(); return $('email').focus(); }
  try { members = Object.fromEntries((await api('/rest/v1/members?select=user_id,name')).map(m => [m.user_id, m.name])); } catch { /* names are optional */ }
  const me = members[session?.user] || 'You'; $('me-btn').textContent = me.slice(0, 1).toUpperCase(); $('me-btn').title = me; $('me-name').textContent = 'Logged in as ' + me;
  if (session) { const back = sessionStorage.getItem('sunsik-tab') || sessionStorage.getItem('sunsik-at'); sessionStorage.removeItem('sunsik-tab'); tab(TABS.includes(back) ? back : 'home'); if ((TABS.includes(back) ? back : 'home') !== 'home') setTimeout(bootDone, 700); }
}
let lastActive = Date.now();
function active() { lastActive = Date.now(); if (quick.length && !quickBusy && session && Date.now() - quickKeep > 120000) { quickKeep = Date.now(); rpc('claim_quick', { p_kind: quickKind || null }).catch(() => { quickKeep = 0; }); } if (product && !busy && session && Date.now() - lastKeep > 60000) { lastKeep = Date.now(); rpc('keep_lock', { p_id: product.id }).catch(() => { lastKeep = 0; }); } }

$('login').onsubmit = async e => {
  e.preventDefault(); $('login-error').textContent = ''; const b = $('login').querySelector('button'); b.disabled = true;
  try { save(await send('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: $('email').value.trim(), password: $('password').value }) }, false)); $('password').value = ''; $('password').type = 'password'; $('pw-eye').textContent = 'Show'; await start(); }
  catch (x) { $('login-error').textContent = x.status === 400 ? 'Wrong email or password.' : x.message; } finally { b.disabled = false; }
};
$('logout').onclick = async () => { try { await api('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { /* log out here anyway */ } save(null); start(); };
$('approve').onclick = () => decide('approve', 'Approved'); $('needs').onclick = () => decide('needs_photo', 'Name saved. It waits in To do, Check products, Need a photo.'); if ($('skip')) $('skip').onclick = () => decide('skip', (product?.skipped_by || []).some(id => id !== session.user) ? 'You both skipped it. It is now in Skipped.' : 'Skipped. It goes to ' + other() + '.');
$('name').oninput = buttons; $('image').onchange = () => setPhoto($('image').value.trim()); $('again').onclick = next; $('to-dups').onclick = () => tab('dups'); $('takeback').onclick = async () => { try { await rpc('take_back_skipped'); await next(); } catch (e) { problem(e); } };
for (const t of TABS) if ($('tab-' + t)) $('tab-' + t).onclick = () => tab(t); $('brand').onclick = () => { if (session) tab('home'); };
$('add').onclick = () => $('file').click(); $('file').onchange = () => { openCrop($('file').files[0]); $('file').value = ''; };
// Check products: a pasted photo goes to the card that was clicked (or whose name is being typed).
async function quickPhoto(q, file, gen) {
  if (!q || q.adding || quickBusy) { if (q) toast('Wait a moment, then press Ctrl+V again.'); return; } q.err = ''; q.adding = true; q.show(); quickButton(); $('q-err').textContent = '';
  try {
    const url = await savePhoto(q.id, file, gen);
    if (!await rpc('quick_photo', { p_id: q.id, p_url: url })) throw new Fail('This product was released to someone else. Press Check again for new ones.');   // saved at once, so a refresh keeps it
    q.image = q.mine = url; if (q.why === 'Photo missing') q.mark(false);
  } catch (e) { q.err = (e.status === 403 || /row-level|policy/i.test(e.message)) ? 'This product was released to someone else. Press Check again for new ones.' : e.message; $('q-err').textContent = q.err; toast('Photo not added: ' + q.err); }
  q.adding = false; if (q.card.isConnected) q.show(); quickButton();
}
function quickBack() { const q = quickTarget; if (document.hidden || $('quick').hidden || !q?.card?.isConnected) return; q.card.scrollIntoView({ block: 'center', behavior: 'smooth' }); q.card.classList.remove('flash'); void q.card.offsetWidth; q.card.classList.add('flash'); }
addEventListener('focus', quickBack); document.addEventListener('visibilitychange', quickBack);   // back from Google or Facebook: show the card that was searched
addEventListener('paste', e => {
  if (!$('quick').hidden && quick.length) { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (!f) return; e.preventDefault();
    const q = quick.find(x => x.card?.contains(document.activeElement)) || quickTarget; if (!q) { $('q-err').textContent = 'First click the photo box of the product, then press Ctrl+V.'; return; } openCrop(f, null, q); return; }
 const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f && !$('review').hidden) { e.preventDefault(); openCrop(f); } });
for (const t of ['dragover', 'drop']) addEventListener(t, e => { e.preventDefault(); if (t === 'drop' && !$('review').hidden) openCrop([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
for (const ev of ['pointerdown', 'keydown', 'pointermove', 'scroll']) addEventListener(ev, active, { passive: true });
const net = () => show('offline', !navigator.onLine); addEventListener('online', net); addEventListener('offline', net); net();
// Check products: keep the page's products locked while this person is away on Google or Facebook (up to 30 minutes), so the other person never gets the same ones.
setInterval(() => { if (quick.length && !quickBusy && session && Date.now() - lastActive < 1800000 && Date.now() - quickKeep > 110000) { quickKeep = Date.now(); rpc('claim_quick', { p_kind: quickKind || null }).catch(() => { quickKeep = 0; }); } }, 60000);
setInterval(() => { if (session && !document.hidden) { if (!$('review').hidden && !$('empty').hidden && !product) next(); else refreshCounts(); } }, 30000);
// Home, Products, search and the product card. Every Odoo product is in exactly one group (kind), so the groups always add up.
const KINDS = {
  done: ['Done', 'Name and photo checked'],
  photo: ['Needs a photo', 'Name checked, the photo is still missing'],
  check: ['To check', 'Waiting in Check products'],
  rs1: ['Rs 1, never sold', 'Waiting for your OK to archive'],
  copy: ['Duplicate copy', 'You kept another copy, so this one will be archived'],
  unused: ['Not used, no stock', 'No sale in 12 months and no stock. Still to clean, and suggested for archive'],
  shelf: ['Not selling, stock shown', 'No sale in 12 months, but Odoo shows stock. Still to clean'],
  waiting: ['Waiting for a duplicate decision', 'They join the list when the duplicate is decided'],
  archived: ['Archived in Odoo', 'The shops no longer see these']
}, ORDER = Object.keys(KINDS);
const SHORT = { SIGTR: 'Indira', SQTRI: 'Anand', '9Mile': '9th', '8Mile': '8th', SSSWH: 'Store' };
const ACTION = { approve: 'Approved', needs_photo: 'Needs a photo', photo: 'Photo added', skip: 'Skipped', auto: 'Done automatically', price_name: 'Price put back in the name', reopen: 'Opened again', suggest_archive: 'Suggested to archive', merge: 'Duplicate decided', different: 'Marked as different' };
const who = id => id ? members[id] || 'Someone' : 'Claude', pct = (a, b) => b ? (Math.floor(a / b * 1000) / 10).toLocaleString('en-GB') + '%' : '0%';
const dt = s => s ? new Date(s.length > 10 ? s : s + 'T12:00').toLocaleString('en-GB', s.length > 10 ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const pic = (url, cls) => { if (!/^https:\/\//.test(url || '')) return el('span', null, 'noimg ' + (cls || '')); const i = el('img', null, cls); i.src = url; i.alt = ''; i.loading = 'lazy'; i.onerror = () => i.replaceWith(el('span', null, 'noimg ' + (cls || ''))); return i; };
const kindTag = k => el('span', KINDS[k]?.[0] || k, 'tag k-' + k);
const hit = (node, go) => { node.tabIndex = 0; node.onclick = go; node.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; return node; };

// Dashboard (v69, was Home): what is happening in the shops today. Money (sales tiles, Sales page) only for members with money = true.
// Live numbers: edge function odoo-sales (read only, asks Odoo at most every 3 minutes) fills sales_days and odoo_live; the page reads
// rpc sales_range (money) and dashboard_live (tills, worker changes; its restock list is not shown until stock is fixed).
const SALES_FN = '/functions/v1/odoo-sales', SHOP_NAME = { 1: 'Indira Gandhi Rd', 2: 'Anand Square', 3: '9th Mille', 4: '8th Mille' };
const muDay = (ms = Date.now()) => new Date(ms + 4 * 36e5).toISOString().slice(0, 10), addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const rs = v => 'Rs ' + Math.round(Number(v) || 0).toLocaleString('en-GB'), dayName = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const payOf = p => { const o = { cash: 0, juice: 0, other: [] }; for (const [k, v] of Object.entries(p || {})) { if (/^cash/i.test(k)) o.cash += v; else if (/juice/i.test(k)) o.juice += v; else if (v) o.other.push([k, v]); } return o; };
let canMoney = false, salesBusy = null;
async function salesRefresh(force) {   // ask the service; it answers from our tables when Odoo was read less than 3 minutes ago
  if (!canMoney) return null; if (salesBusy) return salesBusy;
  salesBusy = api(SALES_FN, { method: 'POST', body: JSON.stringify({ force: !!force }), slow: true }).finally(() => { salesBusy = null; }); return salesBusy;
}
function vsLine(now, prev, label) { if (vsLine.partial) return el('small', label[0].toUpperCase() + label.slice(1) + ': ' + (prev == null ? 'nothing' : rs(prev)) + ' all day', 'soft'); if (prev == null) return el('small', 'Nothing on ' + label, 'soft'); const d = prev ? Math.round((now - prev) / Math.abs(prev) * 100) : 0; const s = el('small', (d >= 0 ? '\u25b2 ' : '\u25bc ') + Math.abs(d) + '% vs ' + label + ' (' + rs(prev) + ')', d >= 0 ? 'up' : 'down'); return s; }
// Money tiles: all shops, then each shop (with its till).
function moneyTiles(box, s, tills, label, open) {
  vsLine.partial = s.from === s.to && s.from === muDay();   // today is not over: no percentage, just last week's full day
  const all = { total: 0, orders: 0, refunds: 0, pay: {} }; for (const x of s.shops) { all.total += +x.total; all.orders += x.orders; all.refunds += x.refunds; for (const [k, v] of Object.entries(x.pay)) all.pay[k] = (all.pay[k] || 0) + +v; }
  const tile = (title, x, prev, till, big) => {
    const a = hit(el('article', null, 'd-tile' + (big ? ' big' : '')), () => open(x?.shop || null)), p = payOf(x?.pay), h = el('div', null, 'd-th');
    h.append(el('h3', title)); if (till) h.append(el('span', till.open ? 'Till open' : 'Till closed', till.open ? 'd-open' : 'd-closed'));
    a.append(h, el('p', rs(x?.total), 'd-big'));
    const pays = el('p', null, 'd-pay'); pays.append(el('span', 'Cash '), el('b', rs(p.cash)), el('span', ' \u00b7 Juice '), el('b', rs(p.juice)), ...p.other.flatMap(([k, v]) => [el('span', ' \u00b7 ' + k + ' '), el('b', rs(v))])); a.append(pays);
    a.append(el('small', (x?.orders ? num(x.orders) + (x.orders === 1 ? ' sale' : ' sales') : 'No sales') + (x?.refunds ? ' \u00b7 ' + x.refunds + ' refund' + (x.refunds > 1 ? 's' : '') : '') + (x?.first_at && s.from === s.to ? ' \u00b7 ' + x.first_at + '\u2013' + x.last_at : '') + (till?.open && till.since ? ' \u00b7 opened ' + till.since.slice(11) + (till.by ? ' by ' + till.by : '') : '')));
    a.append(vsLine(+(x?.total || 0), prev, label)); return a;
  };
  const T = {}; for (const t of tills || []) T[t.shop] = t;
  box.replaceChildren(tile('All shops', all, s.prev_total, null, true), ...[1, 2, 3, 4].map(id => { const x = s.shops.find(y => y.shop === id); return tile(SHOP_NAME[id], x ? { ...x } : { shop: id }, x?.prev ?? null, T[id]); }));
}
const itemRow = (it, line) => { const li = hit(el('li', null, 'go'), () => openItem(it.id)), t = el('span'); t.append(el('strong', it.name), el('small', line)); li.append(t); return li; };
// Best sellers tile: period and order buttons (kept in this browser), exact sums from public.sales_items (rpc top_sellers).
const TOPW = [['today', 'Today'], ['week', '7 days'], ['month', 'This month'], ['year', 'This year'], ['all', 'All time']];
let topPick = JSON.parse(localStorage.getItem('sunsik-top2') || '{"when":"today","by":"rs"}');
const TOPH = { today: 'Best sellers today', week: 'Best sellers, last 7 days', month: 'Best sellers this month', year: 'Best sellers this year', all: 'Best sellers of all time' };
const topRange = w => { const t = muDay(); return w === 'today' ? [t, t] : w === 'week' ? [addDays(t, -6), t] : w === 'month' ? [t.slice(0, 8) + '01', t] : w === 'year' ? [t.slice(0, 5) + '01-01', t] : ['2000-01-01', t]; };
const seg = (box, opts, cur, go) => box.replaceChildren(...opts.map(([k, t]) => { const b = el('button', t); b.type = 'button'; b.setAttribute('aria-pressed', k === cur); b.onclick = () => go(k); return b; }));
const genLine = g => g && +g.rs ? rs(g.rs) + ' was rung up on the general "1. Sales" button (no product), not counted here.' : '';
function topList(box, items, by) { box.replaceChildren(...(items.length ? items.map(x => itemRow(x, by === 'qty' ? num(x.qty) + ' sold \u00b7 ' + rs(x.rs) : rs(x.rs) + ' \u00b7 ' + num(x.qty) + ' sold')) : [el('li', 'Nothing sold.', 'soft')])); }
async function topCard() {
  const go = o => { Object.assign(topPick, o); localStorage.setItem('sunsik-top2', JSON.stringify(topPick)); topCard(); };
  $('d-top-h').textContent = TOPH[topPick.when] || 'Best sellers';
  seg($('d-top-when'), TOPW, topPick.when, k => go({ when: k })); seg($('d-top-by'), [['rs', 'Rs'], ['qty', 'Number sold']], topPick.by, k => go({ by: k }));
  const [a, z] = topRange(topPick.when), want = JSON.stringify(topPick);
  try { const t = await rpc('top_sellers', { p_from: a, p_to: z, p_by: topPick.by, p_limit: 10 }); if (want !== JSON.stringify(topPick)) return;
    topList($('d-top'), t.items, topPick.by); $('d-top-gen').textContent = [topPick.when === 'today' ? 'All 4 shops, today only. Updates every few minutes while the tills sell.' : '', genLine(t.general), topPick.when === 'all' && t.first ? 'Since ' + dt(t.first) + '.' : ''].filter(Boolean).join(' '); }
  catch (e) { $('d-top').replaceChildren(el('li', e.message, 'soft')); }
}
// "What we did" tile: every change Yash and Tisha made on the site (history + categories), newest first; runs of the same action are grouped.
const FEED = { approve: 'Approved', needs_photo: 'Marked as needing a photo', photo: 'Added a photo', skip: 'Skipped', reopen: 'Opened again', suggest_archive: 'Suggested to archive', dup_different: 'Marked as not the same', dup_same: 'Decided the same (merge)', merge: 'Decided a duplicate', edit: 'Edited',
  price_barcode: 'Changed price or barcode', odoo_name: 'Sent names to Odoo', odoo_photo: 'Sent photos to Odoo', odoo_archive: 'Archived in Odoo', odoo_change: 'Changed in Odoo', odoo_move: 'Moved in Odoo', odoo_price: 'Sent prices to Odoo', odoo_stock: 'Sent stock counts to Odoo', cat_pos: 'Till buttons', cat_product: 'Product categories', cat_both: 'Categories' };
let feedWho = null, feedRows = [], feedEnd = false;
async function feedCard(more) {
  seg($('d-feed-who'), [['', 'Both'], ...Object.entries(members)], feedWho || '', k => { feedWho = k || null; feedCard(); });
  if (!more) { feedRows = []; feedEnd = false; }
  const want = feedWho;
  try { const r = await rpc('team_feed', { p_who: feedWho, p_before: more ? feedRows.at(-1)?.at : null, p_limit: 60 }); if (want !== feedWho) return; feedRows.push(...r.rows); feedEnd = r.rows.length < 60; }
  catch (e) { $('d-feed').replaceChildren(el('p', e.message, 'soft')); return; }
  const groups = [], G = new Map();   // same person + same action within 10 minutes = one line (an upload run mixes its steps)
  for (const x of feedRows) { if (/^before_restart/.test(x.what)) continue; const k = x.kind === 'product' ? x.who + '|' + x.what : null, g = k && G.get(k);
    if (g && Date.parse(g.last) - Date.parse(x.at) < 600e3) { g.rows.push(x); g.last = x.at; } else { const n = { who: x.who, what: x.what, kind: x.kind, at: x.at, last: x.at, rows: [x] }; groups.push(n); if (k) G.set(k, n); } }
  const box = $('d-feed'), out = []; let day = '';
  for (const g of groups) {
    const d = muDay(Date.parse(g.at)); if (d !== day) { day = d; out.push(el('h4', d === muDay() ? 'Today' : d === addDays(muDay(), -1) ? 'Yesterday' : dayName(d))); }
    const time = new Date(Date.parse(g.at) + 4 * 36e5).toISOString().slice(11, 16), row = el('div', null, 'd-fi'), top = el('div', null, 'd-fh');
    top.append(el('b', members[g.who] || 'Someone'), el('span', g.kind === 'cat' ? (FEED[g.what] || 'Categories') + ': ' + g.rows[0].detail : (FEED[g.what] || g.what) + (g.rows.length > 1 ? ' \u00b7 ' + num(g.rows.length) + ' products' : '')), el('small', time));
    row.append(top);
    if (g.kind === 'product') { const ul = el('ul'), show1 = (x) => { const li = hit(el('li', null, 'go'), () => openItem(x.id)); li.append(el('span', x.name)); if (x.what === 'price_barcode' || (x.detail && /^(Upload button)/.test(x.detail) === false && g.rows.length === 1 && x.detail)) li.append(el('small', ' \u00b7 ' + x.detail)); return li; };
      g.rows.slice(0, 3).forEach(x => ul.append(show1(x)));
      if (g.rows.length > 3) { const m = el('li', 'and ' + num(g.rows.length - 3) + ' more', 'more'); hit(m, () => { m.remove(); g.rows.slice(3).forEach(x => ul.append(show1(x))); }); ul.append(m); }
      row.append(ul); }
    out.push(row);
  }
  if (!out.length) out.push(el('p', 'Nothing yet.', 'soft'));
  if (!feedEnd) { const b = el('button', 'Show older', 'd-more'); b.type = 'button'; b.onclick = () => { b.disabled = true; feedCard(true); }; out.push(b); }
  const keep = more ? box.scrollTop : 0; box.replaceChildren(...out); box.scrollTop = keep;
}
// Night update tile: the last run of odoo-nightly (every day 21:00 Mauritius) and what it found; Run now for Yash and Tisha.
const muStamp = at => { const x = new Date(Date.parse(at) + 4 * 36e5).toISOString(), d = x.slice(0, 10); return (d === muDay() ? 'today' : d === addDays(muDay(), -1) ? 'yesterday' : dt(d)) + ' at ' + x.slice(11, 16); };
const one = (n, t) => num(n) + ' ' + (n === 1 ? t.replace(/^(new )?(products|names|prices|barcodes|categories)/, (m, a, w) => (a || '') + (w === 'categories' ? 'category' : w.slice(0, -1))) : t);
function nightCard(n) {
  const box = $('d-night'), head = el('div', null, 'd-nh'), D = n?.data || {};
  const parts = [['new', 'new products', x => x.name + (x.by ? ' \u00b7 by ' + x.by : '') + (x.price != null ? ' \u00b7 ' + rs(x.price) : '')],
    ['names', 'names changed by workers', x => x.from + ' \u2192 ' + x.to + (x.by ? ' \u00b7 ' + x.by : '')],
    ['prices', 'prices changed by workers', x => x.name + ': ' + rs(x.from) + ' \u2192 ' + rs(x.to) + (x.by ? ' \u00b7 ' + x.by : '')],
    ['barcodes', 'barcodes changed by workers', x => x.name + ': ' + (x.from || 'none') + ' \u2192 ' + (x.to || 'none') + (x.by ? ' \u00b7 ' + x.by : '')],
    ['archived', 'archived or back by workers', x => x.name + (x.archived ? ' archived' : ' active again') + (x.by ? ' \u00b7 ' + x.by : '')],
    ['clash', 'renamed in Odoo while our name waits (see Upload)', x => x.odoo + ' (ours: ' + x.ours + ')' + (x.by ? ' \u00b7 ' + x.by : '')],
    ['new_cats', 'categories made by workers', x => x.name + (x.kind === 'pos' ? ' (till button)' : ' (product category)') + (x.by ? ' \u00b7 ' + x.by : '')],
    ['gone_cats', 'categories gone from Odoo', x => x.name]].filter(([k]) => (D[k] || []).length);
  head.append(el('h3', 'Night update'), el('span', !n ? 'Not run yet' : n.ok ? 'Done ' + muStamp(n.at) : 'Failed ' + muStamp(n.at), !n ? 'd-closed' : n.ok ? 'd-open' : 'd-bad'));
  const sum = el('p', null, 'd-nsum');
  sum.textContent = !n ? 'Every day at 21:00 it reads Odoo and updates the whole site: products, prices, stock, sales facts, categories, new products and duplicates.'
    : !n.ok ? (D.error || 'Something went wrong.') + ' Nothing was changed by this run.'
    : num(D.products || 0) + ' products checked' + (parts.length ? ' \u00b7 ' + parts.map(([k, t]) => one(D[k].length, t)).join(' \u00b7 ') : ' \u00b7 no changes by the workers') + (D.dup_groups ? ' \u00b7 ' + one(D.dup_groups, 'new duplicate groups').replace('groups', D.dup_groups === 1 ? 'group' : 'groups') : '') + '. Next: 21:00.';
  if (canMoney) { const b = el('button', 'Run now', 'd-run'); b.type = 'button'; b.title = 'Read Odoo now and update the site (about 20 seconds)';
    b.onclick = async () => { b.disabled = true; b.textContent = 'Running\u2026'; try { const r = await api('/functions/v1/odoo-nightly', { method: 'POST', body: '{}', slow: true }); if (r.busy) toast('It already ran in the last 15 minutes.'); else await new Promise(z => setTimeout(z, 25000)); } catch (e) { toast(e.message); } home(); };
    head.append(b); }
  const list = el('div', null, 'd-nlist'); list.hidden = true;
  for (const [k, t, f] of parts) { list.append(el('h4', one(D[k].length, t))); const ul = el('ul', null, 'd-list'); D[k].slice(0, 50).forEach(x => { const li = x.id ? hit(el('li', null, 'go'), () => openItem(x.id)) : el('li'); li.append(el('span', f(x))); ul.append(li); }); list.append(ul); }
  if (parts.length) { const more = el('button', 'Show the list', 'd-more'); more.type = 'button'; more.onclick = () => { list.hidden = !list.hidden; more.textContent = list.hidden ? 'Show the list' : 'Hide the list'; }; box.replaceChildren(head, sum, more, list); }
  else box.replaceChildren(head, sum);
}
// "Sold today, live": every sale of today, newest first (odoo_live 'sold', filled by odoo-sales at most every 3 minutes, page asks every minute).
// One block per sale: time, shop, cashier, total; one line per product: quantity x price = amount. New sales since the last look are marked.
const soldSeen = new Set(); let soldShop = null, soldFirst = true;
function soldCard(box, sub, sold, shop) {
  const day = sold?.data?.day, list = day === muDay() ? sold.data.list || [] : [], O = new Map();
  for (const x of list) { if (shop && x.shop !== shop) continue; const o = O.get(x.o) || O.set(x.o, { o: x.o, at: x.at, shop: x.shop, by: x.by, rs: 0, lines: [] }).get(x.o); o.rs += +x.rs; o.lines.push(x); }
  const sales = [...O.values()];
  sub.textContent = (sold?.at ? 'Read from Odoo ' + ago(sold.at) + ' · ' : '') + num(sales.length) + (sales.length === 1 ? ' sale' : ' sales') + (shop ? ' at ' + SHOP_NAME[shop] : ' in all shops') + ' today · updates every few minutes';
  const out = sales.map(o => {   // one receipt per sale
    const row = el('div', null, 'sale s' + o.shop + (!soldFirst && !soldSeen.has(o.o) ? ' new' : '') + (o.rs < 0 ? ' refund' : '')), top = el('div', null, 'sale-h');
    top.append(el('i', null, 'dot'), el('strong', SHOP_NAME[o.shop] || 'Shop'), el('span', o.by), el('time', o.at)); if (row.classList.contains('new')) top.append(el('em', 'New'));
    const ul = el('ul', null, 'sale-l'), items = o.lines.reduce((n, l) => n + Math.abs(l.qty), 0);
    for (const l of o.lines) { const li = l.id ? hit(el('li', null, 'go'), () => openItem(l.id)) : el('li'), n = el('span');
      n.append(el('span', l.name, 'nm'), el('small', (l.qty < 0 ? 'Returned ' : '') + num(Math.abs(l.qty)) + ' \u00d7 ' + rs(l.price))); li.append(n, el('b', (l.rs < 0 ? '\u2212' : '') + rs(Math.abs(l.rs)))); ul.append(li); }
    const tot = el('div', null, 'sale-t'); tot.append(el('span', o.rs < 0 ? 'Refund' : 'Total \u00b7 ' + num(items) + (items === 1 ? ' item' : ' items')), el('b', (o.rs < 0 ? '\u2212' : '') + rs(Math.abs(o.rs))));
    row.append(top, ul, tot); return row; });
  const FEW = 5; // phone: the newest few here, the whole day full screen (no endless page)
  if (phone() && out.length > FEW) { const all = el('button', 'See all ' + num(out.length) + ' sales today', 'soldall-btn'); all.type = 'button';
    all.onclick = () => soldAll(out, sub.textContent, shop, false, box.id); box.replaceChildren(...out.slice(0, FEW), all); }
  else box.replaceChildren(...(out.length ? out : [el('p', 'Nothing sold yet today.', 'soft')]));
  if (!$('soldall').hidden && $('soldall').dataset.box === box.id) soldAll(out, sub.textContent, shop, true, box.id);
  for (const o of sales) soldSeen.add(o.o); soldFirst = false;
}
function soldAll(rows, sub, shop, keep, boxId) {
  const v = $('soldall'), list = $('soldall-list'), y = list.scrollTop; v.dataset.box = boxId;
  $('soldall-title').textContent = 'Sold today' + (shop ? ' \u00b7 ' + SHOP_NAME[shop] : ''); $('soldall-sub').textContent = sub;
  list.replaceChildren(...rows.map(r => r.cloneNode(true)));
  list.querySelectorAll('li.go').forEach((li, n) => { const src = rows.flatMap(r => [...r.querySelectorAll('li.go')])[n]; li.onclick = () => { closeSoldAll(); src?.click(); }; });
  if (!keep) { v.hidden = false; document.body.classList.add('sheet-open'); list.scrollTop = 0; history.pushState({ soldall: 1 }, ''); } else list.scrollTop = y;
}
function closeSoldAll() { if ($('soldall').hidden) return; $('soldall').hidden = true; document.body.classList.remove('sheet-open'); }
$('soldall-x').onclick = () => { closeSoldAll(); if (history.state?.soldall) history.back(); };
addEventListener('popstate', () => closeSoldAll());
addEventListener('keydown', e => { if (e.key === 'Escape') closeSoldAll(); });
async function home() {
  const me = members[session?.user] || '', hr = new Date().getHours(), today = muDay();
  $('h-hello').textContent = (hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + (me ? ', ' + me : '');
  const csP = rpc('cat_summary').catch(() => null), ypP = rpc('odoo_pending', { p_type: 'none', p_from: 0 }).catch(() => null), hP = rpc('home').catch(() => null);
  let d; try { d = await rpc('dashboard_live'); } catch (e) { bootDone(); $('h-sub').textContent = e.message; return; }
  canMoney = !!d?.money; show('tab-sales', canMoney); show('d-money', canMoney); show('d-topcard', canMoney); show('d-soldcard', canMoney);
  const draw = async () => {
    if ($('home').hidden) return;
    $('h-sub').textContent = dayName(today) + ' \u00b7 ' + (d.tills_at ? 'Odoo read ' + ago(d.tills_at) : 'Not read from Odoo yet');
    const tills = d.tills || [];
    $('d-tills').replaceChildren(...tills.map(t => el('span', SHOP_NAME[t.shop] + ': ' + (t.open ? 'open' + (t.since ? ' since ' + t.since.slice(11) : '') : 'closed'), t.open ? 'd-open' : 'd-closed')));
    if (canMoney) {
      const s = await rpc('sales_range', { p_from: today, p_to: today }).catch(() => null);
      if (s) { moneyTiles($('d-money'), s, tills, 'last ' + new Date(s.prev_from + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }), shop => openSales({ from: today, to: today, shop }));
        topCard(); }
    }
    nightCard(d.nightly);
    if (canMoney) { const pick = () => seg($('d-sold-shop'), [['', 'All'], ...[1, 2, 3, 4].map(i => [String(i), SHOP_NAME[i]])], soldShop ? String(soldShop) : '', k => { soldShop = k ? +k : null; pick(); soldCard($('d-sold'), $('d-sold-sub'), d.sold, soldShop); }); pick();
      soldCard($('d-sold'), $('d-sold-sub'), d.sold, soldShop); }
    const ch = (d.changes?.day === today ? d.changes.list : []).filter(c => !c.ours);
    $('d-changes-sub').textContent = ch.length ? num(ch.length) + (ch.length === 1 ? ' change' : ' changes') + ' today, newest first.' : 'New products, names, prices, barcodes, archives and photos done in Odoo at the shops.';
    // v101 (Yash): every change of today, not only the newest 4 (desktop: in its scroll box; phone: 8, then "Show all")
    const chShow = phone() && !draw.allCh ? ch.slice(0, 8) : ch;
    $('d-changes').replaceChildren(...(ch.length ? chShow.map(c => { const li = c.id ? hit(el('li', null, 'go'), () => openItem(c.id, c)) : el('li'), t = el('span'); t.append(el('strong', c.name), el('small', c.detail + ' \u00b7 ' + c.by + ', ' + c.at.slice(11))); if (c.img) { const im = el('img'); im.src = c.img; im.alt = ''; im.loading = 'lazy'; li.classList.add('pic'); li.append(im); } li.append(t); return li; }) : [el('li', 'Nothing changed by the workers today.', 'soft')]));
    if (chShow.length < ch.length) { const li = el('li', null, 'd-more'), b = el('button', 'Show all ' + num(ch.length) + ' changes today'); b.type = 'button'; b.onclick = () => { draw.allCh = true; draw(); }; li.append(b); $('d-changes').append(li); }
  };
  await draw(); bootDone(); feedCard();
  const [cs, yp, h] = await Promise.all([csP, ypP, hP]); if (yp) syncBadge(yp.counts);
  if (h) { const k = h.kinds || {}, n = x => k[x] || 0, left = n('check') + n('unused') + n('shelf');
    const todo = [['Shop changes that need attention', +($('ncheck').textContent || '').replace(/\D/g, '') || 0, () => { tab.actShow = 'check'; tab('act'); }], ['Waiting to upload to Odoo', yp ? syncTotal(yp.counts) : 0, () => { yView = 'wait'; tab('sync'); }], ['Products to check', h.quick, () => tab('quick')], ['Duplicates to decide', h.dups, () => tab('dups')], ['Not cleaned yet', left - h.quick, () => openBrowse({ kind: 'check', q: '' })], ['Need a photo', n('photo'), () => openBrowse({ kind: 'photo', q: '' })],
      ['Not sorted in a category', (cs?.pos?.none || 0) + (cs?.product?.none || 0), () => { cats.go('pos', 'none'); tab('cats'); }], ['Rs 1, waiting for your OK', n('rs1'), () => { aGroup = 'rs1'; tab('archive'); }]].filter(t => t[1] > 0);
    $('h-todo').replaceChildren(...(todo.length ? todo.map(([t, c, go]) => { const li = hit(el('li'), go); li.append(el('span', t), el('b', num(c))); return li; }) : [el('li', 'Nothing left to do. Well done.', 'soft')])); }
  if (canMoney) { try { const r = await salesRefresh(); if (r && !r.cached) { d = await rpc('dashboard_live'); await draw(); } } catch (e) { $('h-sub').textContent += ' \u00b7 ' + e.message; } }
}
$('h-refresh').onclick = async () => { const b = $('h-refresh'); b.disabled = true; try { await salesRefresh(true); } catch (e) { toast(e.message); } b.disabled = false; home(); if (!$('sales').hidden) salesPage(); };

// Sales page (money only): a day or a period, per shop, by hour, per day, cashiers, best sellers.
let sl = { from: muDay(), to: muDay(), shop: null };
const PERIODS = [['today', 'Today', () => [muDay(), muDay()]], ['yest', 'Yesterday', () => [addDays(muDay(), -1), addDays(muDay(), -1)]], ['week', 'Last 7 days', () => [addDays(muDay(), -6), muDay()]],
  ['month', 'This month', () => [muDay().slice(0, 8) + '01', muDay()]], ['lmonth', 'Last month', () => { const f = addDays(muDay().slice(0, 8) + '01', -1).slice(0, 8) + '01'; return [f, addDays(muDay().slice(0, 8) + '01', -1)]; }]];
function openSales(o) { Object.assign(sl, o); if ($('sales').hidden) tab('sales'); else salesPage(); }
function bars(box, data, label) {   // data = [[key, value, title]]
  const max = Math.max(1, ...data.map(x => x[1])); box.replaceChildren(...data.map(([k, v, t]) => { const c = el('div', null, 'd-bar'), i = el('i'); i.style.height = Math.max(2, v / max * 100) + '%'; c.title = t || k + ': ' + rs(v); c.append(i, el('small', label(k))); return c; }));
}
async function salesPage() {
  if (!canMoney) { const d = await rpc('dashboard_live').catch(() => null); canMoney = !!d?.money; show('tab-sales', canMoney); }
  if (!canMoney) { $('sl-body').hidden = true; $('sl-msg').textContent = 'Only Yash and Tisha can see the sales.'; return; }
  $('sl-from').value = sl.from; $('sl-to').value = sl.to; $('sl-msg').textContent = 'Reading the sales\u2026';
  $('sl-periods').replaceChildren(...PERIODS.map(([k, t, f]) => { const b = el('button', t); b.type = 'button'; const [a, z] = f(); b.setAttribute('aria-pressed', a === sl.from && z === sl.to); b.onclick = () => openSales({ from: a, to: z }); return b; }));
  if (sl.to >= addDays(muDay(), -1)) await salesRefresh().catch(e => toast(e.message));
  let s; try { s = await rpc('sales_range', { p_from: sl.from, p_to: sl.to }); } catch (e) { $('sl-msg').textContent = e.message; return; }
  const live = await rpc('dashboard_live').catch(() => null), one = sl.from === sl.to, days = (Date.parse(sl.to) - Date.parse(sl.from)) / 864e5 + 1;
  $('sl-title').textContent = one ? dayName(sl.from) : dayName(sl.from) + ' to ' + dayName(sl.to);
  $('sl-msg').textContent = s.updated_at ? 'Updated ' + ago(s.updated_at) + (one ? ' \u00b7 compared with ' + dayName(s.prev_from) : ' \u00b7 compared with the ' + days + ' days before') : 'No sales in this period.';
  $('sl-body').hidden = false;
  moneyTiles($('sl-tiles'), s, one && sl.from === muDay() ? live?.tills : null, one ? 'last ' + new Date(s.prev_from + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }) : 'the period before', shop => { sl.shop = sl.shop === shop ? null : shop; salesPage(); });
  [...$('sl-tiles').children].forEach((t, n) => t.classList.toggle('on', n > 0 && sl.shop === n));
  const sh = sl.shop ? s.shops.find(x => x.shop === sl.shop) : null; $('sl-for').textContent = sl.shop ? SHOP_NAME[sl.shop] + ' (click it again for all shops)' : 'All shops';
  const hours = Object.entries(s.hours).filter(([, v]) => v).sort(); const H = hours.length ? Array.from({ length: +hours.at(-1)[0] - +hours[0][0] + 1 }, (_, n) => String(+hours[0][0] + n).padStart(2, '0')) : [];
  bars($('sl-hours'), H.map(h => [h, +(s.hours[h] || 0)]), h => h); show('sl-hours-card', !sl.shop && H.length > 0);
  const byDay = {}; for (const [day, shop, t] of s.days) if (!sl.shop || shop === sl.shop) byDay[day] = (byDay[day] || 0) + +t;
  bars($('sl-days'), Object.entries(byDay).map(([k, v]) => [k, v, dayName(k) + ': ' + rs(v)]), k => days > 31 ? '' : k.slice(8)); show('sl-days-card', !one);
  const cash = (sh ? [sh] : s.shops).flatMap(x => x.cashiers.map(c => [c[0], c[1], c[2], SHOP_NAME[x.shop]]));
  const C = {}; for (const [n, k, v, shop] of cash) { const c = C[n] ||= [0, 0, new Set()]; c[0] += k; c[1] += +v; c[2].add(shop); }
  $('sl-cashiers').replaceChildren(...Object.entries(C).sort((a, b) => b[1][1] - a[1][1]).map(([n, [k, v, shops]]) => { const li = el('li', null, 'row'), t = el('span'); t.append(el('strong', n), el('small', [...shops].join(', '))); li.append(t, el('b', num(k) + ' \u00b7 ' + rs(v))); return li; }));
  const tp = await rpc('top_sellers', { p_from: sl.from, p_to: sl.to, p_shop: sl.shop, p_limit: 20 }).catch(() => ({ items: [] }));
  $('sl-top-h').textContent = 'Best sellers' + (one && sl.from === muDay() ? ' today' : ', ' + $('sl-title').textContent) + (sl.shop ? ' \u00b7 ' + SHOP_NAME[sl.shop] : ''); topList($('sl-top'), tp.items, 'rs'); $('sl-top-gen').textContent = genLine(tp.general);
  const today = sl.from <= muDay() && sl.to >= muDay(); show('sl-soldcard', today); if (today) soldCard($('sl-sold'), $('sl-sold-sub'), live?.sold, sl.shop);
}
// Sales page open on today: ask for new sales every minute (Odoo itself is read at most every 3 minutes).
setInterval(async () => { if (!session || document.hidden || $('sales').hidden || !canMoney || !(sl.from <= muDay() && sl.to >= muDay())) return;
  try { const r = await salesRefresh(); if (r && !r.cached) salesPage(); else { const live = await rpc('dashboard_live'); soldCard($('sl-sold'), $('sl-sold-sub'), live?.sold, sl.shop); } } catch { /* next minute */ } }, 60000);
$('sl-go').onclick = () => { const a = $('sl-from').value, z = $('sl-to').value || a; if (!a) return; openSales({ from: a <= z ? a : z, to: a <= z ? z : a }); };
let bKind = '', bRows = [], bAsked = 0;
for (const [k, v] of Object.entries(SHOPS)) $('b-shop').append(new Option(v, k));
function openBrowse(o = {}) { if ('kind' in o) bKind = o.kind; if ('q' in o) $('b-q').value = o.q; if ($('browse').hidden) tab('browse'); else browse(); }
async function browse(more) {
  const mine = ++bAsked, from = more ? bRows.length : 0, q = $('b-q').value.trim(), msg = t => { const tr = el('tr'), td = el('td', t, 'soft'); td.colSpan = 6; tr.append(td); return tr; };
  if (!more) $('b-rows').replaceChildren(...skel(8).map(x => { const tr = el('tr'); x.remove(); const td = el('td'); td.colSpan = 6; const d = el('div', null, 'skel'); d.style.setProperty('--w', x.style.getPropertyValue('--w')); td.append(d); tr.append(td); return tr; }));
  try {
    const r = await rpc('browse', { p_q: q, p_kind: bKind, p_shop: $('b-shop').value, p_sort: $('b-sort').value, p_from: from, p_limit: 50 }); if (mine !== bAsked) return;
    const all = Object.values(r.counts).reduce((a, b) => a + b, 0), cnt = bKind ? r.counts[bKind] || 0 : all;
    const chip = (key, label, c) => { const b = el('button', null, 'chipbtn'); b.type = 'button'; b.setAttribute('aria-pressed', bKind === key); if (key) b.append(el('i', null, 'dot k-' + key)); b.append(label + ' ', el('b', num(c))); b.onclick = () => { bKind = key; browse(); }; return b; };
    $('b-kinds').replaceChildren(chip('', 'All', all), ...ORDER.filter(x => r.counts[x] || x === bKind).map(x => chip(x, KINDS[x][0], r.counts[x] || 0)));
    $('b-count').textContent = num(cnt) + (cnt === 1 ? ' product' : ' products') + (q ? ' match \u201c' + q + '\u201d' : '') + ($('b-shop').value ? ' in ' + SHOPS[$('b-shop').value] : '');
    $('b-help').textContent = bKind ? KINDS[bKind][1] + '.' : 'Every product in Odoo, active and archived. Click one to see its stock, sales and history.';
    bRows = more ? [...bRows, ...r.rows] : r.rows; const rows = r.rows.map(browseRow);
    more ? $('b-rows').append(...rows) : $('b-rows').replaceChildren(...(rows.length ? rows : [msg('Nothing matches. Try fewer words, or press All.')]));
    show('b-more', bRows.length < cnt);
  } catch (e) { if (mine === bAsked) $('b-rows').replaceChildren(msg(e.message)); }
}
function browseRow(p) {
  const tr = hit(el('tr'), () => openItem(p.id)), name = el('td'), t = el('span'), st = el('td', null, 'num'), last = el('td');
  t.append(el('strong', p.name), el('small', [p.old !== p.name ? 'Odoo: ' + p.old : '', p.barcode || 'No barcode'].filter(Boolean).join(' · ')), kindTag(p.kind)); const w = el('div', null, 'b-name'); w.append(pic(p.image), t); name.append(w);
  st.append(el('b', whole(p.total || 0), p.total < 0 ? 'low' : '')); const per = Object.entries(p.stock || {}).filter(([, v]) => v).map(([s, v]) => SHORT[s] + ' ' + whole(v)).join(' · '); if (per) st.append(el('small', per));
  last.append(el('span', p.last ? dt(p.last.slice(0, 10)) : 'Never')); if (p.last) last.append(el('small', ago(p.last)));
  tr.append(name, el('td', money(p.price), 'num price'), st, el('td', num(p.q12 || 0), 'num'), last, el('td', p.made ? dt(p.made) : '')); return tr;
}
$('b-q').oninput = () => { clearTimeout(browse.t); browse.t = setTimeout(browse, 250); }; $('b-shop').onchange = () => browse(); $('b-sort').onchange = () => browse(); $('b-more').onclick = () => browse(true);

// The full card of one product: everything we know about it.
let itemAsked = 0;
async function openItem(id, seen) {
  const mine = ++itemAsked; let p; try { p = await rpc('product_full', { p_id: id }); } catch (e) { toast(e.message); return; } if (mine !== itemAsked) return;
  if (!p && seen) return openNew(id, seen);
  if (!p) { toast('This product is not in our list yet. New Odoo products come in with the night update at 21:00.'); return; }
  closeSearch(); const f = p.info || {}, pr = p.product || {};
  $('i-img').hidden = !p.image; $('i-none').hidden = !!p.image; p.image ? $('i-img').src = p.image : $('i-img').removeAttribute('src');
  $('i-kind').replaceChildren(kindTag(p.kind), ' ' + (KINDS[p.kind]?.[1] || ''));
  $('i-name').textContent = p.name; $('i-old').textContent = p.old !== p.name ? 'Name in Odoo: ' + p.old : '';
  $('i-price').textContent = money(p.price); $('i-code').textContent = p.barcode ? 'Barcode ' + p.barcode + (barcodeKind(p.barcode) === 'inhouse' ? ' (in-house code)' : '') : 'No barcode';
  const shopName = s => (s || '').replace(/ Triolet$/, '').replace('Shrimati ', '');
  $('i-facts').replaceChildren(...pairs([
    ['Sold', f.all ? num(f.all) + ' in all · ' + num(f.q12 || 0) + ' in 12 months · ' + num(f.m1 || 0) + ' in the last month' : 'Never sold'],
    ['Last sold', f.last ? dt(f.last) + ' (' + ago(f.last) + '), ' + shopName(f.shop) + ', paid ' + money(f.paid) : 'Never'],
    ...(f.first ? [['First sold', dt(f.first)]] : []),
    ['Added to Odoo', f.made ? dt(f.made) + ' (' + ago(f.made) + ')' : 'Not known'],
    ['Category', p.category || 'None'], ['Odoo number', String(p.id)],
    ...(pr.note || pr.quick_note || pr.archive_note ? [['Note', [pr.note, pr.quick_note, pr.archive_note].filter(Boolean).join(' · ')]] : []),
    ...(pr.locked ? [['Now', who(pr.locked_by) + ' has it open']] : [])]));
  const can = p.status && ['review', 'approved', 'needs_photo'].includes(p.status) && !pr.dup_of && p.kind !== 'copy';
  cats.card(p.id, $('i-cats'));
  $('i-do').hidden = !can; $('i-do').textContent = p.status === 'review' ? 'Check it now' : p.status === 'needs_photo' ? 'Add a photo' : 'Change name or photo';
  $('i-do').onclick = () => { $('item').close(); openAgain(p.id, true); };
  $('i-wait').textContent = ''; $('i-pb').hidden = p.kind === 'archived' || p.kind === 'copy'; $('i-pb').onclick = () => openPB(p, null);
  rpc('odoo_edit_get', { p_id: p.id }).then(e => { if (mine !== itemAsked || !e) return; const t = pbText({ ...e, odoo_price: p.price, odoo_barcode: p.barcode }); $('i-wait').textContent = t ? 'Waiting for Odoo: ' + t : ''; $('i-pb').onclick = () => openPB(p, e); }).catch(() => {});
  $('i-count').hidden = p.kind === 'archived'; $('i-count').onclick = () => openCount({ id: p.id, name: p.name, old: p.old, barcode: p.barcode, price: p.price, stock: p.stock || {}, counted: p.counted, last: f.last });
  const row = (cells, cls) => { const tr = el('tr', null, cls); cells.forEach((c, i) => tr.append(el(i ? 'td' : 'th', c))); return tr; };
  const stock = Object.entries(SHOPS).filter(([k]) => (p.stock || {})[k] || p.counted?.[k]);
  $('i-stock').replaceChildren(row(['Shop', 'Odoo', 'Counted'], 'head'), ...(stock.length ? stock.map(([k, name]) => { const tr = row([name, whole(p.stock?.[k] || 0), p.counted?.[k] ? whole(p.counted[k].n) + ' (' + who(p.counted[k].by) + ', ' + ago(p.counted[k].at) + ')' : '']); if ((p.stock?.[k] || 0) < 0) tr.children[1].className = 'low'; return tr; }) : [row(['No stock in any shop', '', ''])]), row(['In all', whole(p.total || 0), ''], 'foot'));
  const by = Object.entries(f.by || {}).sort((a, b) => b[1].n - a[1].n);
  $('i-sales').replaceChildren(row(['Shop', 'Sold', 'Last sold'], 'head'), ...(by.length ? by.map(([s, v]) => row([s, num(v.n), dt(v.last)])) : [row(['Never sold', '', ''])]));
  $('i-hist').replaceChildren(...(p.history?.length ? p.history.map(h => { const li = el('li'); li.append(el('strong', (ACTION[h.action] || h.action.replace(/_/g, ' ')) + (h.name ? ': ' + h.name : '')), el('small', who(h.by) + ' · ' + dt(h.at) + (h.note ? ' · ' + h.note : ''))); return li; }) : [el('li', 'Nothing done to this product yet.', 'soft')]));
  if (!$('item').open) $('item').showModal(); $('item').scrollTop = 0;
}
// A product a worker made in Odoo today: not in our tables until the night update (21:00), so show what the live read saw.
function openNew(id, c) {
  closeSearch(); const pr = /Rs ([\d,.]+)/.exec(c.detail || ''), bc = /barcode (\S+)/.exec(c.detail || '');
  $('i-img').hidden = !c.img; $('i-none').hidden = !!c.img; c.img ? $('i-img').src = c.img : $('i-img').removeAttribute('src');
  $('i-kind').replaceChildren(el('span', 'New in Odoo today', 'i-newtag'));
  $('i-name').textContent = c.name; $('i-old').textContent = '';
  $('i-price').textContent = pr ? 'Rs ' + pr[1] : ''; $('i-code').textContent = bc ? 'Barcode ' + bc[1].replace(/[\u00b7,]$/, '') : '';
  $('i-facts').replaceChildren(...pairs([['What happened', c.detail], ['By', c.by + ', today ' + c.at.slice(11)], ['Odoo number', String(id)],
    ['Full card', 'Comes with the night update at 21:00 today: sales, stock, categories and history will show here then.']]));
  $('i-cats').replaceChildren(); $('i-do').hidden = true; $('i-pb').hidden = true; $('i-count').hidden = true; $('i-wait').textContent = '';
  const row = t => { const tr = el('tr'); const td = el('td', t, 'soft'); td.colSpan = 3; tr.append(td); return tr; };
  $('i-stock').replaceChildren(row('Stock comes with the night update.')); $('i-sales').replaceChildren(row('Sales come with the night update.')); $('i-hist').replaceChildren(el('li', 'Made in Odoo today by ' + c.by + '.', 'soft'));
  if (!$('item').open) $('item').showModal(); $('item').scrollTop = 0;
}
// Change price or barcode (v68): saved in public.odoo_edits by rpc set_price_barcode (the same check the Duplicates page uses), sent by Upload to Odoo.
let pbItem = null, pbSure = false;
function openPB(p, e) {
  pbItem = p; pbSure = false; $('pb-name').textContent = p.name; $('pb-sub').textContent = 'In Odoo now: ' + money(p.price) + ' \u00b7 ' + (p.barcode ? 'barcode ' + p.barcode : 'no barcode');
  $('pb-price').value = String(e?.price ?? p.price ?? ''); $('pb-code').value = e?.barcode != null ? e.barcode : (p.barcode || '').replace(/\s+/g, ''); $('pb-keep').checked = !!e?.keep_old; $('pb-note').value = e?.note || '';
  $('pb-old').textContent = p.barcode || ''; $('pb-undo').hidden = !e; $('pb-err').textContent = ''; pbKeep(); $('pb').showModal(); $('pb-price').select();
}
function pbKeep() { const old = (pbItem.barcode || '').replace(/\s+/g, ''), v = $('pb-code').value.replace(/\s+/g, ''); show('pb-keep-l', !!old && !!v && v !== old); }
$('pb-code').oninput = () => { pbKeep(); pbSure = false; };
async function pbSave(price, code, keep, note, msg) {
  const r = await rpc('set_price_barcode', { p_id: pbItem.id, p_price: price, p_barcode: code, p_keep_old: keep, p_note: note });
  $('pb').close(); toast(msg || (r.waiting ? 'Saved. It goes to Odoo with the Upload to Odoo button.' : 'Nothing to change: Odoo already has this.')); refreshCounts();
  if ($('item').open) openItem(pbItem.id); if (sessionStorage.getItem('sunsik-at') === 'sync') syncList();
}
$('pb-form').onsubmit = async e => {
  e.preventDefault(); const p = pbItem, b = $('pb-form').querySelector('.primary'); $('pb-err').textContent = '';
  const raw = $('pb-price').value.trim().replace(/^rs\.?\s*/i, '').replace(/,/g, ''), price = Number(raw), code = $('pb-code').value.replace(/\s+/g, '');
  if (!raw || !isFinite(price) || price <= 0) { $('pb-err').textContent = 'Type the price in rupees, as the till shows it (with VAT), for example 125.'; $('pb-price').focus(); return; }
  if (code && !/^[A-Za-z0-9._-]{1,40}$/.test(code)) { $('pb-err').textContent = 'A barcode can only have letters and numbers.'; $('pb-code').focus(); return; }
  if (!code && p.barcode && !pbSure) { pbSure = true; $('pb-err').textContent = 'The barcode box is empty: barcode ' + p.barcode + ' will be taken off in Odoo. Press Save again if that is right.'; return; }
  b.disabled = true; try { await pbSave(price, code, $('pb-keep').checked && !$('pb-keep-l').hidden, $('pb-note').value.trim() || null); } catch (x) { $('pb-err').textContent = x.message; } finally { b.disabled = false; }
};
$('pb-undo').onclick = async () => { try { await pbSave(pbItem.price, pbItem.barcode || '', false, null, 'The waiting change was taken back.'); } catch (x) { $('pb-err').textContent = x.message; } };
$('pb-close').onclick = () => $('pb').close();
$('cancel-open').onclick = async () => { if (!backTo || busy) return; const b = backTo; busy = true; try { await rpc('cancel_open', { p_id: b.id }); } catch (e) { toast(e.message); } busy = false; backTo = null; product = null; goBack(b); };
$('i-x').onclick = () => $('item').close(); $('item').onclick = e => { if (e.target === $('item')) $('item').close(); };

// Search as you type, in the bar at the top (v77): every Odoo product is kept in this browser (rpc search_index, names and numbers only, refreshed every
// 30 minutes, cached in localStorage; photos of the results shown come from rpc search_pics) and searched here on every key, so results come at once. Same matching as rpc browse: every word must
// appear in the name, old name, barcode or number. Order: exact barcode/number/name, then names starting with what was typed, then best sellers.
// Phone: the search opens full screen with a Cancel button. Empty box: the products opened last.
let qSel = -1, qRows = [], qAll = 0, qIdx = null, qIdxAt = 0, qLoading = null;
const QKEY = 'sunsik-qidx2', QPICS = new Map(), QRECENT = 'sunsik-qrecent', phone = () => matchMedia('(max-width:720px)').matches;
function qPrep(rows) { return rows.map(([id, name, old, barcode, price, total, q12, image, kind]) => ({ id, name, old, barcode, price, total, q12, image, kind, hay: (name + ' ' + (old || '') + ' ' + (barcode || '') + ' ' + id).toLowerCase(), ln: (name || '').toLowerCase() })); }
function qLoad(force) {
  if (!force && qIdx && Date.now() - qIdxAt < 1800e3) return Promise.resolve();
  if (!qIdx) { try { const c = JSON.parse(localStorage.getItem(QKEY) || 'null'); if (c?.user === session?.user && c.rows) { qIdx = qPrep(c.rows); qIdxAt = Date.parse(c.at) || 0; if (!force && Date.now() - qIdxAt < 60e3) return Promise.resolve(); }   /* v100: the saved list is shown at once, and a fresh one is asked for on every page load (it was kept 30 minutes, so a refresh did not help) */ } catch { /* no cache */ } }
  return qLoading ||= rpc('search_index').then(r => { qIdx = qPrep(r.rows); qIdxAt = Date.now(); try { localStorage.setItem(QKEY, JSON.stringify({ user: session?.user, at: new Date().toISOString(), rows: r.rows })); } catch { /* storage full: keep in memory */ } if (document.activeElement === $('q') || !$('q-results').hidden) search(); })
    .catch(() => null).finally(() => { qLoading = null; });
}
// v98 (Yash: a new name or photo did not show in the search until a refresh): a saved name or photo is put into the search list at once.
function qPatch(name, a) {
  // kind as private.items() gives it: approved = done, needs_photo = photo, review = check (v99: the tag "Needs a photo" stayed after a photo was added)
  const ch = name === 'decide' ? [{ id: a.p_id, name: a.p_action === 'skip' ? null : a.p_name, pic: !!a.p_image, kind: a.p_action === 'approve' ? 'done' : a.p_action === 'needs_photo' ? 'check' : null }]   /* v110: Needs a photo now waits in Check products */
    : name === 'quick_photo' ? [{ id: a.p_id, pic: true }]
    : name === 'decide_quick' ? (a.p_items || []).map(x => ({ id: x.id, name: x.ok ? x.name : null, pic: !!x.image, kind: x.ok ? 'auto' : null })) : [];
  if (!ch.length || !qIdx) return; let hit = false;
  for (const c of ch) { const p = qIdx.find(x => x.id === c.id); if (!p) continue; hit = true; QPICS.delete(c.id);
    if (c.pic) p.image = true; if (c.kind && ['done', 'photo', 'check', 'rs1'].includes(p.kind)) p.kind = c.kind === 'auto' ? (p.image ? 'done' : 'photo') : c.kind; if (c.name && c.name.trim()) { if (!p.old && p.name !== c.name.trim()) p.old = p.name; p.name = c.name.trim(); p.ln = p.name.toLowerCase(); p.hay = (p.name + ' ' + (p.old || '') + ' ' + (p.barcode || '') + ' ' + p.id).toLowerCase(); } }
  if (!hit) return;
  try { const c = JSON.parse(localStorage.getItem(QKEY) || 'null'); if (c?.rows) { c.rows = qIdx.map(p => [p.id, p.name, p.old, p.barcode, p.price, p.total, p.q12, p.image, p.kind]); localStorage.setItem(QKEY, JSON.stringify(c)); } } catch { /* memory only */ }
  if (!$('q-results').hidden && $('q').value.trim()) search();
}
function qFind(v) {
  const q = v.toLowerCase(), words = q.split(/\s+/).filter(Boolean), out = [];
  for (const p of qIdx) { let ok = true; for (const w of words) if (!p.hay.includes(w)) { ok = false; break; } if (ok) out.push(p); }
  const rank = p => p.barcode === v || String(p.id) === v || p.ln === q ? 0 : p.ln.startsWith(q) ? 1 : p.ln.startsWith(words[0]) || p.ln.includes(' ' + words[0]) ? 2 : 3;
  const kindLast = p => p.kind === 'archived' || p.kind === 'copy' ? 1 : 0;
  out.sort((a, b) => kindLast(a) - kindLast(b) || rank(a) - rank(b) || (b.q12 || 0) - (a.q12 || 0));
  return out;
}
function hl(text, words) {   // the typed words in bold
  const f = document.createDocumentFragment(), low = text.toLowerCase(), marks = [];
  for (const w of words) { let i = low.indexOf(w); while (w && i >= 0) { marks.push([i, i + w.length]); i = low.indexOf(w, i + w.length); } }
  marks.sort((a, b) => a[0] - b[0]); let at = 0;
  for (const [x, y] of marks) { if (y <= at) continue; const s0 = Math.max(x, at); if (s0 > at) f.append(text.slice(at, s0)); const m = el('mark', text.slice(s0, y)); f.append(m); at = y; }
  f.append(text.slice(at)); return f;
}
function qOpen(on) { document.body.classList.toggle('searching', on && phone()); }
function closeSearch() { show('q-results', false); $('q').setAttribute('aria-expanded', 'false'); $('q').removeAttribute('aria-activedescendant'); qSel = -1; }
function qMark() { const o = [...$('q-results').querySelectorAll('[role=option]')]; o.forEach((x, i) => x.setAttribute('aria-selected', i === qSel)); if (qSel >= 0) { $('q').setAttribute('aria-activedescendant', 'qo' + qSel); o[qSel]?.scrollIntoView({ block: 'nearest' }); } else $('q').removeAttribute('aria-activedescendant'); }
function qGo(p) { try { const r = JSON.parse(localStorage.getItem(QRECENT) || '[]').filter(id => id !== p.id); r.unshift(p.id); localStorage.setItem(QRECENT, JSON.stringify(r.slice(0, 8))); } catch { /* fine */ }
  closeSearch(); qOpen(false); $('q').blur(); openItem(p.id); }
function qRow(p, i, words) {
  const o = el('div', null, 'q-opt'), t = el('span'), name = el('strong'); o.id = 'qo' + i; o.setAttribute('role', 'option');
  name.append(hl(p.name, words));
  const meta = el('small'); meta.append(el('b', money(p.price)), ' \u00b7 Stock ' + whole(p.total || 0) + (p.barcode ? ' \u00b7 ' : '')); if (p.barcode) meta.append(hl(p.barcode, words));
  t.append(name, meta); if (p.old && words.some(w => !p.name.toLowerCase().includes(w) && p.old.toLowerCase().includes(w))) { const od = el('small', null, 'q-old'); od.append('Odoo: ', hl(p.old, words)); t.append(od); }
  const ph = QPICS.has(p.id) ? pic(QPICS.get(p.id)) : el('span', null, 'noimg'); if (p.image && !QPICS.has(p.id)) ph.dataset.pic = p.id;
  o.append(ph, t, kindTag(p.kind)); o.onmousedown = e => e.preventDefault(); o.onclick = () => qGo(p); return o;
}
async function qPhotos() {   // photos for the rows on screen, asked once per product
  const want = [...$('q-results').querySelectorAll('[data-pic]')].map(x => +x.dataset.pic).filter(id => !QPICS.has(id)); if (!want.length) return;
  want.forEach(id => QPICS.set(id, null));
  try { const r = await rpc('search_pics', { p_ids: want }); for (const id of want) QPICS.set(id, r[id] || null); } catch { want.forEach(id => QPICS.delete(id)); return; }
  for (const x of $('q-results').querySelectorAll('[data-pic]')) { const u = QPICS.get(+x.dataset.pic); if (u) x.replaceWith(pic(u)); }
}
function search() {
  const v = $('q').value.trim(); show('q-clear', !!$('q').value); qSel = -1;
  if (!v) {   // empty: the products opened last
    let ids = []; try { ids = JSON.parse(localStorage.getItem(QRECENT) || '[]'); } catch { /* none */ }
    qRows = qIdx ? ids.map(id => qIdx.find(p => p.id === id)).filter(Boolean) : []; qAll = 0;
    if (!qRows.length) { if (phone() && document.body.classList.contains('searching')) { $('q-results').replaceChildren(el('p', 'Type a name, a barcode or a number.', 'q-hint')); show('q-results', true); } else closeSearch(); return; }
    $('q-results').replaceChildren(el('p', 'Opened lately', 'q-head'), ...qRows.map((p, i) => qRow(p, i, []))); show('q-results', true); $('q').setAttribute('aria-expanded', 'true'); qPhotos(); return;
  }
  if (!qIdx) { $('q-results').replaceChildren(el('p', 'Getting the products ready\u2026', 'q-hint')); show('q-results', true); qLoad(); return; }
  const found = qFind(v), words = v.toLowerCase().split(/\s+/).filter(Boolean); qAll = found.length; qRows = found.slice(0, phone() ? 30 : 10);
  const all = el('button', qAll ? 'See all ' + num(qAll) + (qAll === 1 ? ' result' : ' results') + ' \u2192' : 'Nothing found for \u201c' + v + '\u201d', 'q-all'); all.type = 'button'; all.disabled = !qAll; all.onmousedown = e => e.preventDefault(); all.onclick = seeAll;
  $('q-results').replaceChildren(...qRows.map((p, i) => qRow(p, i, words)), all); $('q-results').scrollTop = 0; show('q-results', true); $('q').setAttribute('aria-expanded', 'true');
  clearTimeout(qPhotos.t); qPhotos.t = setTimeout(qPhotos, 150);
}
function seeAll() { const v = $('q').value.trim(); closeSearch(); qOpen(false); $('q').blur(); openBrowse({ q: v, kind: '' }); }
$('q').oninput = () => { if (!document.body.classList.contains('searching')) qOpen(true); search(); };
$('q').onpointerdown = () => { if (!document.body.classList.contains('searching')) qOpen(true); };
$('q').onfocus = () => { qOpen(true); qLoad(); search(); };
$('q').onblur = () => { if (!document.body.classList.contains('searching')) setTimeout(closeSearch, 120); };
$('q-clear').onmousedown = e => e.preventDefault();
$('q-clear').onclick = () => { $('q').value = ''; $('q').focus(); search(); };
$('q-cancel').onclick = () => { $('q').value = ''; show('q-clear', false); closeSearch(); qOpen(false); $('q').blur(); };
$('q-results').addEventListener('touchstart', () => { if (phone()) $('q').blur(); }, { passive: true });   // scrolling the list hides the keyboard
$('q').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if ($('q-results').hidden) return search(); e.preventDefault(); const n = qRows.length; qSel = !n ? -1 : e.key === 'ArrowDown' ? (qSel + 1 >= n ? -1 : qSel + 1) : (qSel - 1 < -1 ? n - 1 : qSel - 1); qMark(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (qSel >= 0 && qRows[qSel]) qGo(qRows[qSel]); else if (qRows.length === 1 && qAll === 1) qGo(qRows[0]); else if ($('q').value.trim()) seeAll(); }
  else if (e.key === 'Escape') { if ($('q').value) { $('q').value = ''; search(); } else { closeSearch(); qOpen(false); $('q').blur(); } }
};
addEventListener('keydown', e => { if (e.key === '/' && session && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && !document.querySelector('dialog[open]')) { e.preventDefault(); $('q').focus(); $('q').select(); } });
setTimeout(() => { if (session) qLoad(); }, 4000);   // get the list ready soon after the page opens

// Menus in the bar: To do, and the account.
const MENUS = [['work-btn', 'work-menu'], ['me-btn', 'me-menu']];
function closeMenus(except) { for (const [b, m] of MENUS) if (b !== except) { show(m, false); $(b).setAttribute('aria-expanded', 'false'); } }
for (const [b, m] of MENUS) $(b).onclick = () => { const open = $(m).hidden; closeMenus(b); show(m, open); $(b).setAttribute('aria-expanded', open); if (open) $(m).querySelector('button')?.focus(); };
document.addEventListener('click', e => { if (!e.target.closest('.menu')) closeMenus(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && MENUS.some(([, m]) => !$(m).hidden)) { const open = MENUS.find(([, m]) => !$(m).hidden); closeMenus(); $(open[0]).focus(); } });

// Login: show or hide the password.
$('pw-eye').onclick = () => { const on = $('password').type === 'password'; $('password').type = on ? 'text' : 'password'; $('pw-eye').textContent = on ? 'Hide' : 'Show'; $('pw-eye').setAttribute('aria-pressed', on); $('password').focus(); };
setInterval(() => { if (session && !document.hidden && !$('home').hidden && !document.querySelector('dialog[open]')) home(); }, 60000);
// Categories: our plan for the till buttons and product categories (cats.js).
const cats = initCats({ nav: st => { if (sessionStorage.getItem('sunsik-at') === 'cats') navPush(st); }, rpc, api, toast, num, money, pic, who, dt, me: () => session?.user, URL_, openItem, $ });
start();

// Back to top: a round button in the bottom right corner, on every page, once the page is scrolled down.
{
  const up = document.createElement('button');
  up.type = 'button'; up.id = 'to-top'; up.hidden = true; up.title = 'Back to top'; up.setAttribute('aria-label', 'Back to top');
  up.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  up.onclick = () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  document.body.append(up);
  let ticking = false;
  addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { up.hidden = scrollY < 500; ticking = false; }); }, { passive: true });
}

// Chrome Back/Forward move between the pages of this site (tabs and open categories), instead of leaving it.
function navPush(st) {
  const key = JSON.stringify(st); if (NAV.now === key) return; NAV.now = key;
  const url = location.pathname + location.search + '#' + st.tab + (st.tab === 'cats' && st.sel != null ? '/' + st.kind + '/' + st.sel : '');
  NAV.first ? history.replaceState(st, '', url) : history.pushState(st, '', url); NAV.first = false;
}
addEventListener('popstate', e => {
  const st = e.state; if (!st || !st.tab || !session) return;
  NAV.now = JSON.stringify(st);
  if (st.tab === 'cats') { if (sessionStorage.getItem('sunsik-at') === 'cats') cats.back(st.kind, st.sel); else { cats.go(st.kind, st.sel); tab('cats', true); } }
  else tab(st.tab, true);
});
