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

let reader = null;
async function makeReader() {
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

// Opens the camera. Gives back the code, or null when closed. nameOf(code) = text to show when it is found.
export function scanCamera(nameOf = () => '') {
  readySound();
  return new Promise(done => {
    const dlg = document.createElement('dialog'); dlg.className = 'scan'; dlg.setAttribute('aria-label', 'Scan a barcode');
    dlg.innerHTML = `<video playsinline muted></video><div class="frame"></div><div class="flash"></div><header><button class="round x" type="button" aria-label="Close">${icon('x')}</button><button class="round light" type="button" aria-label="Light" aria-pressed="false" hidden>${icon('light')}</button></header>
      <p class="say" role="status">Opening the camera…</p><form><input class="in" inputmode="numeric" autocomplete="off" placeholder="Or type the code" aria-label="Type the code"><button class="btn">OK</button></form>`;
    const tips = scanTips(); dlg.querySelector('form').before(tips);
    document.body.append(dlg); dlg.showModal(); dlg.querySelector('.x').focus();
    const video = dlg.querySelector('video'), say = dlg.querySelector('.say'), light = dlg.querySelector('.light'), form = dlg.querySelector('form'); let stream = null, over = false, last = '', times = 0, misses = 0;
    const end = code => { if (over) return; over = true; stream?.getTracks().forEach(t => t.stop()); dlg.close(); dlg.remove(); done(code); };
    const found = code => { if (over === 'hit') return; const keep = over; over = 'hit'; beep(); dlg.classList.add('hit'); say.textContent = code; const n = nameOf(code); if (n) { const s = document.createElement('small'); s.textContent = n; say.append(s); } video.pause(); setTimeout(() => { over = keep; end(code); }, 650); };
    dlg.querySelector('.x').onclick = () => end(null); dlg.oncancel = e => { e.preventDefault(); end(null); };
    form.onsubmit = e => { e.preventDefault(); const c = clean(form.querySelector('input').value); if (!c) return; if (checkCode(c) === 'bad') { say.textContent = 'A barcode only has numbers and letters.'; return; } found(c); };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('No camera here. Type the code below.');
        [stream, reader] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }).catch(e => { throw new Error(e.name === 'NotAllowedError' ? 'The camera is blocked. Tap the sign left of the page address, then Permissions, then Camera, then Allow. Or type the code below.' : 'Oops, the camera did not open. Close other apps that use the camera and try again, or type the code below.'); }),
          reader || makeReader()]);
        if (over) { stream.getTracks().forEach(t => t.stop()); return; }
        video.srcObject = stream; await video.play(); say.textContent = 'Put the barcode in the box';
        const track = stream.getVideoTracks()[0], can = track.getCapabilities?.() || {};
        if (can.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
        if (can.torch) { light.hidden = false; light.onclick = async () => { const on = light.getAttribute('aria-pressed') !== 'true'; try { await track.applyConstraints({ advanced: [{ torch: on }] }); light.setAttribute('aria-pressed', on); } catch { light.hidden = true; } }; }
        const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }), t0 = Date.now();
        while (!over) {
          // only the middle band of the picture (the box, a bit wider): faster, and a second barcode beside it is not read
          const w = video.videoWidth, h = video.videoHeight;
          if (w && h) {
            const k = Math.max(innerWidth / w, innerHeight / h), sw = Math.min(w, Math.min(innerWidth * 0.94, 480) / k), sh = Math.min(h, Math.min(innerWidth * 0.6, 300) / k), sx = (w - sw) / 2, sy = Math.max(0, Math.min(h - sh, h / 2 + (0.42 - 0.5) * innerHeight / k - sh / 2));
            const z = Math.min(2, Math.max(0.6, 1000 / sw)); cv.width = Math.round(sw * z); cv.height = Math.round(sh * z); cx.drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
            let r = []; try { r = await reader.d.detect(cv); } catch { /* next picture */ }
            const c = clean(r[0]?.rawValue);
            if (c && r.length === 1 && checkCode(c) === 'ok') { misses = 0; if (c === last) times++; else { last = c; times = 1; } if (times >= 2 && !over) { found(c); return; } }
            else if (++misses > 8) { last = ''; times = 0; }
            if (r.length > 1 && !over) say.textContent = 'Two barcodes. Show only one.'; else if (!over && Date.now() - t0 > 9000) say.textContent = 'Not found yet. Move closer or further, and hold still.';
          }
          await new Promise(r => setTimeout(r, 60));
        }
      } catch (e) { if (!over) say.textContent = e.message; }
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
