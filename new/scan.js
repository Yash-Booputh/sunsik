// Barcode scanning. Phone: the camera, read by the phone's own reader when it has one (Android), else by zxing (vendor/).
// The same code must be read twice in a row before it counts. Only shop barcodes are read, never QR links.
// Shop computer: the USB scanner types like a very fast keyboard and ends with Enter; onUsbScan() catches it anywhere on the page.
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'codabar'];
export const clean = s => String(s || '').replace(/\s+/g, '');
// Two spellings of one barcode are the same: a till scanner may drop the zeros in front.
export const codeKey = s => { const c = clean(s).toLowerCase(); return /^\d+$/.test(c) ? c.replace(/^0+/, '') || '0' : c; };
// 'ok' = nothing to say, 'digit' = a normal shop barcode whose last digit does not fit, 'bad' = letters or signs a barcode cannot have
export function checkCode(code) {
  const c = clean(code); if (!/^[A-Za-z0-9._-]{1,40}$/.test(c)) return 'bad';
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(c)) return 'ok';
  const d = [...c].reverse().map(Number), sum = d.slice(1).reduce((t, x, i) => t + x * (i % 2 ? 1 : 3), 0);
  return (10 - sum % 10) % 10 === d[0] ? 'ok' : 'digit';
}

let audio = null;
export function readySound() { try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { /* no sound on this device */ } }
export function beep() {
  try { navigator.vibrate?.(70); } catch { /* no vibration */ }
  if (!audio) return; const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();   // as loud as a web page can be, at the pitch a phone speaker plays best
  o.type = 'square'; o.frequency.value = 2700; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.004); g.gain.setValueAtTime(1, t + 0.19); g.gain.linearRampToValueAtTime(0, t + 0.21);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.22);
}

let reader = null, making = null;
const makeReader = () => making ||= findReader().catch(e => { making = null; throw e; });
async function findReader() {
  if ('BarcodeDetector' in window) { try { const can = await window.BarcodeDetector.getSupportedFormats(); if (can.includes('ean_13')) return { name: 'phone', d: new window.BarcodeDetector({ formats: FORMATS.filter(f => can.includes(f)) }) }; } catch { /* use ours */ } }
  await new Promise((ok, no) => { if (window.BarcodeDetectionAPI) return ok(); const s = document.createElement('script'); s.src = new URL('vendor/barcode-detector.js', import.meta.url); s.onload = ok; s.onerror = () => no(new Error('The scanner did not load. Type the code instead.')); document.head.append(s); });
  const api = window.BarcodeDetectionAPI; api.prepareZXingModule({ overrides: { locateFile: (p, prefix) => p.endsWith('.wasm') ? new URL('vendor/zxing_reader.wasm', import.meta.url).href : prefix + p } });
  return { name: 'zxing', d: new api.BarcodeDetector({ formats: FORMATS }) };
}
// Three small drawings: whole and flat = good, cut or folded = not good.
export function scanTips() {
  const d = document.createElement('div'); d.className = 'tips'; const bars = 'M12 12v22M16 12v22M21 12v22M24 12v22M29 12v22M34 12v22M37 12v22M42 12v22M47 12v22M51 12v22';
  const tip = (ok, text, art) => `<div class="${ok ? 'yes' : 'no'}"><svg viewBox="0 0 64 46" aria-hidden="true">${art}</svg><b>${ok ? 'Good' : 'Not good'}</b><span>${text}</span></div>`;
  d.innerHTML = tip(true, 'All the bars show', `<rect x="4" y="5" width="56" height="36" rx="3"/><path d="${bars}"/>`) + tip(false, 'Half is hidden', `<rect x="4" y="5" width="56" height="36" rx="3"/><path d="M12 12v22M16 12v22M21 12v22M24 12v22M29 12v22"/><path class="fill" d="M34 3h28v40H30z"/>`) + tip(false, 'Folded or creased', '<path d="M4 8l18-4 18 9 20-6v32l-20 6-18-9-18 4z"/><path d="M11 12v21M15 11v21M19 10v21M27 13v20M31 15v20M35 17v20M45 18v18M50 16v18M55 15v18"/>'); return d;
}
const icon = id => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent), PHONE = IPHONE || /Android/.test(navigator.userAgent), wait = ms => new Promise(r => setTimeout(r, ms));

// 'granted' = goes straight to the camera, 'prompt' = the phone will ask, 'denied' = blocked. Browsers that cannot tell: only the first time counts as 'prompt'.
async function allowed() {
  try { return await navigator.permissions.query({ name: 'camera' }); } catch { let was = false; try { was = !!localStorage.getItem('sunsik-cam'); } catch { /* private window */ } return { state: was ? 'granted' : 'prompt' }; }
}
// What the person sees before the phone asks for the camera, and when the camera does not open.
const PAGE_STEPS = IPHONE ? ['Tap the sign next to the page address.', 'Tap Website Settings, then Camera.', 'Choose Allow, then come back here.'] : PHONE ? ['Tap the small sign on the left of the page address.', 'Tap Permissions, then Camera.', 'Turn it on, then come back here.'] : ['Click the small sign on the left of the page address.', 'Turn Camera on.', 'Come back here.'];
const PHONE_STEPS = IPHONE ? ['Open the Settings of your phone.', 'Find your browser (Safari or Chrome) and tap it.', 'Turn Camera on, then come back here.'] : ['Open the Settings of your phone.', 'Tap Apps, then Chrome, then Permissions.', 'Tap Camera and choose Allow, then come back here.'];
const ASK = {
  first: { title: 'Allow the camera', text: 'The camera reads the barcode for you. No photo or video is kept.', steps: ['Tap the button below.', IPHONE ? 'Your phone asks a question. Tap Allow.' : `${PHONE ? 'Your phone' : 'The browser'} asks a question. Choose “Allow while visiting the site”.`, ...(PHONE && !IPHONE ? ['If it asks a second time for Chrome, choose “While using the app”.'] : [])], go: 'Turn on the camera' },
  again: { title: 'The camera is still off', text: 'Tap the button and choose Allow. If no question comes:', steps: PHONE_STEPS, go: 'Turn on the camera' },
  page: { title: 'The camera is blocked', text: 'It was refused before, so the phone does not ask any more. To turn it on:', steps: PAGE_STEPS, go: 'Try again' },
  phone: { title: 'The camera is blocked', text: PHONE ? 'Your phone does not let the browser use the camera. To turn it on:' : 'This computer does not let the browser use the camera.', steps: PHONE ? PHONE_STEPS : [], go: 'Try again' },
  busy: { title: 'Oops, the camera did not open', text: 'Another app may be using it.', steps: ['Close the other apps that use the camera.', 'Tap Try again.', 'Still nothing? Type the code below.'], go: 'Try again' },
  none: { title: 'No camera here', text: 'Type the code below, or use the barcode scanner of the shop.', steps: [], go: '' },
};
// Looks at the picture in the box: 'dark', 'shiny', 'blurry' or ''. Blurry = the sharpest edges take many pixels to go from dark to light.
export function look(cx, w, h, z) {
  const d = cx.getImageData(0, 0, w, h).data, hist = new Uint32Array(256), steps = new Uint32Array(256); let n = 0, sum = 0, m = 0;
  const at = (x, y) => { let s = 0; for (let k = 0; k < 3; k++) { const i = ((y + k * 2) * w + x) * 4; s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; } return s / 3; };
  for (let y = 0; y < h - 6; y += 14) { let a = at(0, y), b = at(1, y); for (let x = 2; x < w; x++) { const c = at(x, y); hist[c | 0]++; steps[Math.min(255, Math.abs(c - a)) | 0]++; sum += c; n++; m++; a = b; b = c; } }
  const from = (t, part) => { let k = part * n; for (let i = 255; i >= 0; i--) { k -= t[i]; if (k <= 0) return i; } return 0; };
  const top = from(hist, 0.02), low = from(hist, 0.98), white = from(hist, 0.3);
  if (sum / m < 55 && top < 125) return 'dark'; if (white >= 250) return 'shiny';
  return top - low > 45 && (top - low) * 2 / Math.max(1, from(steps, 0.003)) / z > 9 ? 'blurry' : '';
}

// Opens the camera. Gives back the code, or null when closed. nameOf(code) = text to show when it is found.
export function scanCamera(nameOf = () => '') {
  readySound();
  return new Promise(done => {
    const dlg = document.createElement('dialog'); dlg.className = 'scan'; dlg.setAttribute('aria-label', 'Scan a barcode');
    dlg.innerHTML = `<video playsinline muted></video><button class="frame" type="button" aria-label="Focus the camera"><i></i></button><div class="flash"></div><header><button class="round x" type="button" aria-label="Close">${icon('x')}</button><button class="round light" type="button" aria-label="Light" aria-pressed="false" hidden>${icon('light')}</button></header>
      <p class="say" role="status"></p><section class="ask" hidden></section><form><input class="in" inputmode="numeric" autocomplete="off" placeholder="Or type the code" aria-label="Type the code"><button class="btn">OK</button></form>`;
    document.body.append(dlg); dlg.showModal(); dlg.querySelector('.x').focus();
    const video = dlg.querySelector('video'), frame = dlg.querySelector('.frame'), say = dlg.querySelector('.say'), light = dlg.querySelector('.light'), form = dlg.querySelector('form'), ask = dlg.querySelector('.ask');
    let stream = null, over = false, last = '', times = 0, misses = 0, perm = null, asked = 0, opening = false, aiming = false, until = 0, n = 0, seen = '';
    const track = () => stream?.getVideoTracks()[0], caps = () => { try { return track()?.getCapabilities?.() || {}; } catch { return {}; } }, isLit = () => light.getAttribute('aria-pressed') === 'true';
    const tell = (text, ms) => { if (over) return; until = Date.now() + ms; if (say.textContent === text) return; say.textContent = text; say.classList.remove('new'); void say.offsetWidth; say.classList.add('new'); };
    const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
    const end = code => { if (over === true) return; over = true; if (perm) perm.onchange = null; removeEventListener('visibilitychange', back, true); stop(); dlg.close(); dlg.remove(); done(code); };
    const found = code => { if (over) return; over = 'hit'; ask.hidden = true; dlg.classList.remove('asking', 'aim'); beep(); dlg.classList.add('hit'); say.textContent = code; const name = nameOf(code); if (name) { const s = document.createElement('small'); s.textContent = name; say.append(s); } video.pause(); setTimeout(() => end(code), 650); };
    dlg.querySelector('.x').onclick = () => { if (!over) end(null); }; dlg.oncancel = e => { e.preventDefault(); if (!over) end(null); };
    form.onsubmit = e => { e.preventDefault(); const c = clean(form.querySelector('input').value); if (!c) return; let bad = form.querySelector('.bad'); if (checkCode(c) === 'bad') { if (!bad) { bad = document.createElement('p'); bad.className = 'bad'; bad.setAttribute('role', 'alert'); form.prepend(bad); } bad.textContent = 'A barcode only has numbers and letters.'; return; } bad?.remove(); found(c); };

    const show = kind => {
      if (over) return; const a = ASK[kind]; stop(); light.hidden = true; dlg.classList.add('asking'); ask.dataset.kind = kind; ask.hidden = false;
      ask.innerHTML = `<span class="pic">${icon('cam')}</span><h2>${a.title}</h2><p>${a.text}</p>${a.steps.length ? `<ol>${a.steps.map(s => `<li>${s}</li>`).join('')}</ol>` : ''}${a.go ? `<button class="btn big pri" type="button">${a.go}</button>` : ''}`;
      const go = ask.querySelector('button'); if (go) { go.onclick = () => { readySound(); asked++; open(); }; go.focus(); }
    };
    // Coming back from the settings of the phone: try again without a tap.
    const back = async () => { if (document.visibilityState !== 'visible' || over || ask.hidden || !/page|phone|again/.test(ask.dataset.kind)) return; if ((await allowed()).state === 'granted') open(); };
    addEventListener('visibilitychange', back, true);
    const getCamera = () => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    const play = async () => { video.srcObject = stream; await video.play(); const c = caps(); if (c.focusMode?.includes('continuous')) await track().applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); light.hidden = !caps().torch; };
    light.onclick = async () => { const on = !isLit(); try { await track().applyConstraints({ advanced: [{ torch: on }] }); light.setAttribute('aria-pressed', on); until = 0; seen = ''; } catch { light.hidden = true; } };

    // Tap to focus. Chrome does nothing with a "focus once" order while it films, so: set the lens to a hand away, then back to automatic on the middle of the picture. That makes the phone look for the sharp point again.
    // The middle and not the finger: Chrome does not turn the point with the phone, and the barcode is in the box anyway. A phone without that choice: the camera is opened again, which also focuses again.
    const canFocus = () => !!caps().focusMode?.includes('continuous');
    const aim = async () => {
      if (over || aiming || !stream || !ask.hidden) return; if (!canFocus()) { tell('Move the phone back a little and hold still', 3000); return; }
      aiming = true; dlg.classList.add('aim'); tell('Focusing. Hold still', 1600); const c = caps(), lit = isLit() ? { torch: true } : {};
      try {
        if (c.focusMode.includes('manual') && c.focusDistance) { const { min, max } = c.focusDistance; await track().applyConstraints({ advanced: [{ focusMode: 'manual', focusDistance: Math.min(max, Math.max(min, 0.15)), ...lit }] }); await wait(300); if (!over) await track()?.applyConstraints({ advanced: [{ focusMode: 'continuous', pointsOfInterest: [{ x: 0.5, y: 0.5 }], ...lit }] }); }
        else { stop(); const s = await getCamera(); if (over) { s.getTracks().forEach(t => t.stop()); return; } stream = s; await play(); if (lit.torch) await track().applyConstraints({ advanced: [lit] }); }
        await wait(700);
      } catch { if (!over && !stream) show('busy'); } finally { aiming = false; dlg.classList.remove('aim'); seen = ''; }
    };
    dlg.addEventListener('click', e => { if (e.target === frame || !e.target.closest('button,form,.ask')) aim(); });

    // One line of text that changes: first what is wrong with the picture now, else the next tip.
    const tips = () => ['Put the barcode in the box', 'Hold still, about a hand away', ...(canFocus() ? ['Not sharp? Tap the box'] : []), 'All the bars must show', 'Folded? Make it flat with your fingers', 'Torn? Type the numbers below'];
    const wrong = { dark: () => light.hidden ? 'Too dark. Go where there is more light' : isLit() ? 'Still dark. Move a little closer' : 'Too dark. Tap the light at the top', shiny: () => isLit() ? 'Too bright. Turn the light off' : 'Too shiny. Turn the product a little', blurry: () => canFocus() ? 'Blurry. Hold still or tap the box' : 'Blurry. Hold still, a little further away', two: () => 'Two barcodes. Show only one' };

    async function open() {
      if (opening || over) return; opening = true;
      try {
        if (!navigator.mediaDevices?.getUserMedia) return show('none');
        ask.hidden = true; dlg.classList.remove('asking'); tell('Opening the camera…', 60000);
        let s; try { s = await getCamera(); } catch (e) {
          if (over) return; if (e.name === 'NotFoundError') return show('none'); if (e.name !== 'NotAllowedError') return show('busy');
          const { state } = await allowed(); return show(state === 'denied' ? 'page' : state === 'granted' || /system/i.test(e.message) ? 'phone' : 'again');
        }
        if (over) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s; try { localStorage.setItem('sunsik-cam', '1'); } catch { /* asks again next time */ }
        try { reader ||= await makeReader(); } catch (e) { stop(); dlg.classList.add('asking'); say.textContent = e.message; return; }
        await play(); n = 0; tell(tips()[n++], 3000); read();
      } catch { if (!over) show('busy'); } finally { opening = false; }
    }
    let reading = false;
    async function read() {
      if (reading) return; reading = true; const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }); let checked = 0;
      while (!over && ask.hidden) {
        // only the middle band of the picture (the box, a bit wider): faster, and a second barcode beside it is not read
        const w = video.videoWidth, h = video.videoHeight;
        if (w && h && stream) {
          const k = Math.max(innerWidth / w, innerHeight / h), sw = Math.min(w, Math.min(innerWidth * 0.94, 480) / k), sh = Math.min(h, Math.min(innerWidth * 0.6, 300) / k), sx = (w - sw) / 2, sy = Math.max(0, Math.min(h - sh, h / 2 + (0.42 - 0.5) * innerHeight / k - sh / 2));
          const z = Math.min(2, Math.max(0.6, 1000 / sw)); cv.width = Math.round(sw * z); cv.height = Math.round(sh * z); cx.drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
          let r = []; try { r = await reader.d.detect(cv); } catch { /* next picture */ }
          const c = clean(r[0]?.rawValue);
          if (c && r.length === 1 && checkCode(c) === 'ok') { misses = 0; if (c === last) times++; else { last = c; times = 1; } if (times >= 2 && !over) { found(c); return; } }
          else if (++misses > 8) { last = ''; times = 0; }
          if (!over && !aiming && Date.now() - checked > 350) {
            checked = Date.now(); const now = r.length > 1 ? 'two' : look(cx, cv.width, cv.height, z), sure = now && now === seen; seen = now;   // seen twice in a row before we say it
            if (sure && say.textContent !== wrong[now]() && Date.now() > until - 1800) tell(wrong[now](), 2600); else if (sure && Date.now() > until - 400) until = Date.now() + 1200; else if (Date.now() > until) { const t = tips(); tell(t[n++ % t.length], 3600); }
          }
        }
        await wait(60);
      }
      reading = false;
    }
    makeReader().then(r => { reader ||= r; }).catch(() => { /* tried again when the camera is open */ });
    (async () => {
      perm = await allowed(); if (over) return; perm.onchange = () => { if (perm.state === 'granted' && !ask.hidden) open(); };
      if (!navigator.mediaDevices?.getUserMedia) show('none'); else if (perm.state === 'denied') show('page'); else if (perm.state === 'prompt') show('first'); else open();
    })();
  });
}

// The scanner of the shop computer. cb(code, field): field = the box the letters fell into, already cleaned again.
export function onUsbScan(cb) {
  let buf = '', at = 0, field = null, before = '';
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const now = performance.now(), a = document.activeElement, box = /INPUT|TEXTAREA/.test(a?.tagName || '') ? a : null;
    if (e.key === 'Enter') { const code = buf; buf = ''; if (code.length >= 6 && now - at < 60) { e.preventDefault(); e.stopPropagation(); if (box && box === field) { box.value = before; box.dispatchEvent(new Event('input', { bubbles: true })); } readySound(); beep(); cb(clean(code), box); } return; }
    if (e.key.length !== 1) return;
    if (now - at > 45) { buf = ''; field = box; before = box ? box.value : ''; }   // too slow for a scanner: a person is typing
    buf += e.key; at = now;
  }, true);
}
