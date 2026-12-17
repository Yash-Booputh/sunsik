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
function buttons() { $('add').textContent = $('photo').dataset.url ? 'Change photo' : 'Add photo'; $('add').disabled = busy; for (const b of $('options').children) b.setAttribute('aria-pressed', b.dataset.name === $('name').value.trim()); $('approve').disabled = busy || !$('name').value.trim() || !$('photo').dataset.ok; $('needs').disabled = $('skip').disabled = busy; }

// Shrinks the photo, then saves it under this product. The database refuses it if someone else has the product open.
async function addPhoto(file) {
  if (!file || busy || !product) return;
  const p = product; busy = true; buttons(); $('err').textContent = ''; const before = $('photo-msg').textContent; $('photo-msg').textContent = 'Adding the photo...';
  try {
    let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Fail('This file is not a photo the page can open. Try a JPG or PNG.'); }
    if (Math.min(bmp.width, bmp.height) < 150) throw new Fail('This photo is too small. Use a bigger one.');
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
  l.textContent = !s ? 'Nothing found online.' : s.confidence === 'confirmed' ? 'Barcode matches' : 'Not certain, look carefully';
  if (/^https:\/\//.test(source || '')) { const k = document.createElement('a'); k.href = source; k.target = '_blank'; k.rel = 'noopener noreferrer'; k.textContent = new URL(source).hostname.replace('www.', ''); l.append(' · ', k); }
  if (s?.note) { const n = document.createElement('small'); n.textContent = s.note; l.append(n); }
  setPhoto(s?.image_url);
}
async function next() {
  product = null; show('card', false); show('empty', false); $('err').textContent = $('msg').textContent = '';
  try {
    const [p] = await rpc('claim_next'); refreshCounts();
    if (!p) return show('empty', true);
    const sugg = await api('/rest/v1/suggestions?select=*&order=id&product_id=eq.' + p.id);
    product = p; lastKeep = Date.now();
    $('price').textContent = p.price == null ? 'Not set' : 'Rs ' + Number(p.price).toFixed(2); $('code').textContent = p.barcode || 'None';
    $('google').hidden = !p.barcode; $('google').href = 'https://www.google.com/search?q=' + encodeURIComponent(p.barcode || ''); $('gimg').href = 'https://www.google.com/search?udm=2&q=' + encodeURIComponent([/^97802013[78]/.test(p.barcode || '') ? '' : p.barcode, sugg[0]?.name || p.old_name].filter(Boolean).join(' '));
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
  try { await rpc('open_product', { p_id: id }); product = null; tab('review'); } catch (e) { toast(e.message); if (!$('done').hidden) done(); }
}
function toast(text, undoId) {
  clearTimeout(toast.t); $('toast-text').textContent = text; $('undo').hidden = !undoId; show('toast', true); toast.t = setTimeout(() => show('toast', false), 6000);
  $('undo').onclick = () => { show('toast', false); openAgain(undoId); };
}
async function refreshCounts() {
  try {
    const rows = await api('/rest/v1/products?select=status,locked_by,locked_until,old_name&limit=10000');
    const n = s => rows.filter(r => r.status === s).length, who = [];
    for (const r of rows) if (r.locked_by && r.locked_by !== session.user && new Date(r.locked_until) > new Date()) who.push((members[r.locked_by] || 'Someone') + ' is checking: ' + r.old_name.slice(0, 50));
    $('left').textContent = n('review'); $('counts').textContent = n('approved') + ' approved, ' + n('needs_photo') + ' need a photo, ' + n('applied') + ' in Odoo'; $('who').textContent = who.join(' · ');
  } catch { /* the main action reports problems */ }
}
async function done() {
  const q = $('find').value.trim().toLowerCase();
  try {
    const rows = (await api('/rest/v1/products?select=*&status=neq.review&order=decided_at.desc&limit=10000')).filter(p => (!$('only').checked || p.status === 'needs_photo') && (!q || [p.new_name, p.old_name, p.barcode].join(' ').toLowerCase().includes(q)));
    $('list').replaceChildren(...rows.slice(0, 200).map(p => {
      const li = document.createElement('li'), t = document.createElement('div'), s = document.createElement('strong'), m = document.createElement('small'); let i;
      if (p.image_url) { i = document.createElement('img'); i.src = p.image_url; i.alt = ''; i.loading = 'lazy'; } else { i = document.createElement('span'); i.className = 'noimg'; }
      s.textContent = p.new_name || p.old_name; m.textContent = [{ approved: 'Approved', needs_photo: 'Needs a photo', applied: 'In Odoo' }[p.status], members[p.decided_by], 'was: ' + p.old_name, p.note].filter(Boolean).join(' · '); t.append(s, m); li.append(i, t);
      if (p.status !== 'applied') { const b = document.createElement('button'); b.textContent = p.status === 'needs_photo' ? 'Add photo' : 'Change'; b.onclick = () => openAgain(p.id); li.append(b); }
      return li;
    }));
    if (!rows.length) { const li = document.createElement('li'); li.textContent = q ? 'Nothing matches that.' : 'Nothing here yet.'; $('list').append(li); }
  } catch (e) { $('list').textContent = e.message; }
}
function tab(which) { for (const t of ['review', 'done']) { show(t, t === which); t === which ? $('tab-' + t).setAttribute('aria-current', 'page') : $('tab-' + t).removeAttribute('aria-current'); } if (which === 'done') done(); else if (!product) next(); else refreshCounts(); }
async function start() {
  show('login', !session); show('nav', !!session); show('review', false); show('done', false); product = null;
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
$('approve').onclick = () => decide('approve', 'Approved'); $('needs').onclick = () => decide('needs_photo', 'Sent for a shop photo'); $('skip').onclick = () => decide('skip', 'Skipped');
$('name').oninput = buttons; $('image').onchange = () => setPhoto($('image').value.trim()); $('again').onclick = next;
$('tab-review').onclick = () => tab('review'); $('tab-done').onclick = () => tab('done'); $('only').onchange = done;
$('add').onclick = () => $('file').click(); $('file').onchange = () => { addPhoto($('file').files[0]); $('file').value = ''; };
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f && !$('review').hidden) { e.preventDefault(); addPhoto(f); } });
for (const t of ['dragover', 'drop']) addEventListener(t, e => { e.preventDefault(); if (t === 'drop' && !$('review').hidden) addPhoto([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
$('find').oninput = () => { clearTimeout(done.t); done.t = setTimeout(done, 300); };
for (const ev of ['pointerdown', 'keydown', 'pointermove', 'scroll']) addEventListener(ev, active, { passive: true });
const net = () => show('offline', !navigator.onLine); addEventListener('online', net); addEventListener('offline', net); net();
setInterval(() => { if (session && !document.hidden && !$('review').hidden) refreshCounts(); }, 30000);
start();
