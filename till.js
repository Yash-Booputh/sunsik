// THE till photo recipe, used by the review page (site/till.js) and pasted into an Odoo tab by the sunsik-odoo-update skill (tools/till-photo.js is a copy made by tools/till-sync.mjs).
// Till photo for Odoo (agreed with Yash 19 Dec 2026 after test batches 1-5). Runs in a browser tab (canvas).
// The Odoo 18 till shows image_128 stretched over the tile, so the photo must be square, trimmed and sharp:
//   - white edges (all channels >= 235) are cut off, the product is contained in 512 x 512 with a 0.96 pad, white background
//   - light unsharp mask (amount 0.9, 5-point blur), then JPEG 0.92 -> storage product-photos/<id>/till-v1.jpg
//   - general photos (not the exact product): product in the top 434 px, coral band #e8684a 78 px at the bottom, "GENERAL IMAGE"
//   - small items that look too big (Camlin Supreme Sharpener 16018, Yash 20 Dec): use zoomOut(canvas, 0.7)
// Usage in the page: let c = till(await createImageBitmap(blob), isGeneral); c.toBlob(cb, 'image/jpeg', .92)
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export const till = (img, general) => {
  const k0 = Math.min(1, 1600 / Math.max(img.width, img.height)), W = Math.max(1, Math.round(img.width * k0)), H = Math.max(1, Math.round(img.height * k0));
  const cc = cv(W, H), x = cc.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
  let t = H, b = 0, l = W, r = 0; for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const i = (y * W + X) * 4; if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) { if (y < t) t = y; if (y > b) b = y; if (X < l) l = X; if (X > r) r = X; } }
  if (r <= l || b <= t) { l = 0; t = 0; r = W - 1; b = H - 1; }
  const cw = r - l + 1, ch = b - t + 1, BH = general ? 78 : 0, boxW = 512, boxH = 512 - BH, pad = 0.96;
  const k = Math.min(boxW * pad / cw, boxH * pad / ch), dw = Math.round(cw * k), dh = Math.round(ch * k);
  const m = cv(512, 512), mx = m.getContext('2d'); mx.fillStyle = '#fff'; mx.fillRect(0, 0, 512, 512); mx.imageSmoothingQuality = 'high';
  mx.drawImage(cc, l, t, cw, ch, Math.round((boxW - dw) / 2), Math.round((boxH - dh) / 2), dw, dh);
  const id = mx.getImageData(0, 0, 512, 512), p = id.data, o = new Uint8ClampedArray(p), A = 0.9;
  for (let y = 1; y < 511; y++) for (let X = 1; X < 511; X++) { const i = (y * 512 + X) * 4; for (let q = 0; q < 3; q++) { const bl = (o[i + q - 4] + o[i + q + 4] + o[i + q - 2048] + o[i + q + 2048] + o[i + q] * 4) / 8; p[i + q] = o[i + q] + A * (o[i + q] - bl); } }
  mx.putImageData(id, 0, 0);
  if (general) { mx.fillStyle = '#e8684a'; mx.fillRect(0, 512 - BH, 512, BH); mx.fillStyle = '#fff'; mx.font = '900 50px "Segoe UI", Arial, sans-serif'; mx.textAlign = 'center'; mx.textBaseline = 'middle'; mx.fillText('GENERAL IMAGE', 256, 512 - BH / 2 + 2); }
  return m;
};

// Shrink the product inside an existing till photo (keeps the GENERAL IMAGE band if there is one).
export const zoomOut = (src, s = 0.7, general = true) => {
  const BH = general ? 78 : 0, c = cv(512, 512), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); x.imageSmoothingQuality = 'high';
  const w = 512 * s, h = (512 - BH) * s; x.drawImage(src, 0, 0, 512, 512 - BH, (512 - w) / 2, (512 - BH - h) / 2, w, h);
  if (BH) x.drawImage(src, 0, 512 - BH, 512, BH, 0, 512 - BH, 512, BH);
  return c;
};

// For a labelled general-v1.jpg with no original: paint white over the old corner label first:
//   x.fillRect(0, 0, 300 * w / 600, 78 * w / 600) on a copy, then till(copy, true).
