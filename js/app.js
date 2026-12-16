/* Mejorador de imágenes con IA · EDITABLESGRAFICOS
   Motor: Real-ESRGAN (realesr-general-x4v3, BSD-3) ejecutado con ONNX Runtime Web (WebGPU o WASM). */
{
const $ = s => document.querySelector(s);
const tick = () => new Promise(r => setTimeout(r, 0));
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

/* ---------- motor IA ---------- */
const MODEL_SCALE = 4;            // el modelo siempre agranda x4; luego se reduce a x1, x2 o x3
const MAX_X4_MP = 100;            // límite de megapíxeles de la imagen intermedia x4
let EP = null; const SESS = {};
ort.env.wasm.wasmPaths = new URL('vendor/ort/', location.href).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency || 4) : 1;

async function pickEP() {
  if (EP) return EP;
  try { if (navigator.gpu && await navigator.gpu.requestAdapter()) EP = 'webgpu'; } catch (e) {}
  if (!EP) EP = 'wasm';
  return EP;
}
function engineText() {
  $('#engine').textContent = EP === 'webgpu'
    ? 'IA lista · aceleración por placa de video (WebGPU).'
    : `IA lista · sin WebGPU, usando el procesador${ort.env.wasm.numThreads > 1 ? ` con ${ort.env.wasm.numThreads} núcleos` : ''}: funcionará, pero más lento.`;
}
async function session(level) {
  if (SESS[level]) return SESS[level];
  await pickEP();
  const url = `models/realesr-general-x4v3-${level}.onnx`;
  try { SESS[level] = await ort.InferenceSession.create(url, { executionProviders: [EP], graphOptimizationLevel: 'all' }); }
  catch (e) {
    if (EP !== 'webgpu') throw e;
    EP = 'wasm'; SESS[level] = await ort.InferenceSession.create(url, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  }
  engineText();
  return SESS[level];
}

async function upscale4(sess, px, W, H, onp) {
  // Procesa en bloques del mismo tamaño (los bordes se completan repitiendo píxeles) para que el motor no recompile.
  const T = EP === 'webgpu' ? 256 : 128, P = 10, B = T + 2 * P, S = MODEL_SCALE, OW = W * S;
  const out = new Uint8ClampedArray(OW * H * S * 4), inp = new Float32Array(3 * B * B), plane = B * B;
  const tiles = []; for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) tiles.push([x, y]);
  const name = sess.inputNames[0];
  for (let n = 0; n < tiles.length; n++) {
    if (S_.cancel) throw Object.assign(new Error('cancel'), { cancel: true });
    const [x0, y0] = tiles[n];
    for (let yy = 0; yy < B; yy++) {
      const sy = Math.min(H - 1, Math.max(0, y0 - P + yy));
      for (let xx = 0; xx < B; xx++) {
        const sx = Math.min(W - 1, Math.max(0, x0 - P + xx)), i = (sy * W + sx) * 4, o = yy * B + xx;
        inp[o] = px[i] / 255; inp[plane + o] = px[i + 1] / 255; inp[2 * plane + o] = px[i + 2] / 255;
      }
    }
    const res = await sess.run({ [name]: new ort.Tensor('float32', inp, [1, 3, B, B]) });
    const t = res[sess.outputNames[0]], d = await t.getData(), OB = B * S, op = OB * OB;
    const cw = Math.min(T, W - x0) * S, ch = Math.min(T, H - y0) * S, off = P * S;
    for (let yy = 0; yy < ch; yy++) {
      let si = (off + yy) * OB + off, di = ((y0 * S + yy) * OW + x0 * S) * 4;
      for (let xx = 0; xx < cw; xx++, si++, di += 4) { out[di] = d[si] * 255 + 0.5; out[di + 1] = d[op + si] * 255 + 0.5; out[di + 2] = d[2 * op + si] * 255 + 0.5; out[di + 3] = 255; }
    }
    if (t.dispose) t.dispose();
    onp((n + 1) / tiles.length);
    await tick();
  }
  return new ImageData(out, OW, H * S);
}

/* ---------- filtros ---------- */
function autoLevels(d) { // estira niveles por canal (recorta 0,4 %)
  const n = d.length / 4, lo = [], hi = [];
  for (let c = 0; c < 3; c++) {
    const h = new Uint32Array(256); for (let i = c; i < d.length; i += 4) h[d[i]]++;
    let a = 0, s = 0; while (a < 255 && (s += h[a]) < n * 0.004) a++;
    let b = 255; s = 0; while (b > 0 && (s += h[b]) < n * 0.004) b--;
    lo.push(a); hi.push(Math.max(b, a + 1));
  }
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] - lo[c]) * 255 / (hi[c] - lo[c]);
}
function boxBlur(d, w, h, r) {
  const t = new Float32Array(w * h * 3), o = new Float32Array(w * h * 3), n = 2 * r + 1;
  for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
    let s = 0; for (let k = -r; k <= r; k++) s += d[(y * w + Math.min(w - 1, Math.max(0, k))) * 4 + c];
    for (let x = 0; x < w; x++) { t[(y * w + x) * 3 + c] = s / n; s += d[(y * w + Math.min(w - 1, x + r + 1)) * 4 + c] - d[(y * w + Math.max(0, x - r)) * 4 + c]; }
  }
  for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0; for (let k = -r; k <= r; k++) s += t[(Math.min(h - 1, Math.max(0, k)) * w + x) * 3 + c];
    for (let y = 0; y < h; y++) { o[(y * w + x) * 3 + c] = s / n; s += t[(Math.min(h - 1, y + r + 1) * w + x) * 3 + c] - t[(Math.max(0, y - r) * w + x) * 3 + c]; }
  }
  return o;
}
function unsharp(d, w, h, amt, r) {
  if (amt <= 0) return;
  const b = boxBlur(d, w, h, r), a = amt * 1.2;
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) for (let c = 0; c < 3; c++) { const v = d[i + c], diff = v - b[j + c]; if (Math.abs(diff) > 2) d[i + c] = v + diff * a; }
}
function halve(img) { // reduce a la mitad promediando 2×2
  const w = img.width >> 1, h = img.height >> 1, s = img.data, W = img.width, o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = ((2 * y) * W + 2 * x) * 4, b = a + 4, c = a + W * 4, d = c + 4, i = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) o[i + k] = (s[a + k] + s[b + k] + s[c + k] + s[d + k] + 2) >> 2;
  }
  return new ImageData(o, w, h);
}
async function resizeTo(img, w, h) { // reducción de alta calidad del navegador
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').putImageData(img, 0, 0);
  const bmp = await createImageBitmap(c, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  const o = document.createElement('canvas'); o.width = w; o.height = h; const x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
  return x.getImageData(0, 0, w, h);
}

/* ---------- imagen de entrada ---------- */
const S_ = { src: null, w: 0, h: 0, name: 'imagen', res: null, hist: [], busy: false, cancel: false, z: 'fit', pos: 0.5, pan: { x: 0, y: 0 } };
const ST = { scale: 2, clean: 'media' };
function fromBlob(b, name) {
  if (!b || !/^image\//.test(b.type)) { msg('Ese archivo no es una imagen.', true); return; }
  const url = URL.createObjectURL(b), im = new Image();
  im.onload = () => {
    S_.src = { blob: b, url, img: im }; S_.w = im.naturalWidth; S_.h = im.naturalHeight;
    S_.name = (name || b.name || 'imagen').replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '_') || 'imagen';
    S_.res = null; if (window.BGX) BGX.sel(null); $('#imgB').src = url; $('#imgA').removeAttribute('src'); setZoom('fit'); show(); upd(); msg('');
  };
  im.onerror = () => msg('No se pudo abrir esa imagen. Prueba guardarla como JPG o PNG.', true);
  im.src = url;
}
$('#file').addEventListener('change', e => { fromBlob(e.target.files[0]); e.target.value = ''; });
const view = $('#view');
view.addEventListener('dragover', e => { e.preventDefault(); view.classList.add('over'); });
view.addEventListener('dragleave', () => view.classList.remove('over'));
view.addEventListener('drop', e => { e.preventDefault(); view.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) fromBlob(f); else msg('Arrastra el archivo de imagen, o cópiala y pégala con Ctrl+V.', true); });
document.addEventListener('paste', e => {
  const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (it) { e.preventDefault(); fromBlob(it.getAsFile(), 'imagen_pegada'); }
});

/* ---------- comparador ---------- */
function show() {
  const has = !!S_.src, res = !!S_.res;
  $('#empty').hidden = has; $('#before').hidden = !has;
  $('#after').hidden = $('#handle').hidden = $('#tagA').hidden = !res; $('#tagB').hidden = !has;
  layout();
}
const dims = () => S_.res ? [S_.res.w, S_.res.h] : [S_.w, S_.h];
function scaleNow() {
  const [W, H] = dims(), r = view.getBoundingClientRect();
  if (S_.z === 'fit') return Math.min(r.width / W, r.height / H, S_.res ? 99 : 4);
  return (S_.z === '100' ? 1 : 2) / (window.devicePixelRatio || 1);
}
function layout() {
  if (!S_.src) return;
  const [W, H] = dims(), k = scaleNow(), r = view.getBoundingClientRect(), dw = W * k, dh = H * k;
  if (S_.z === 'fit') S_.pan = { x: (r.width - dw) / 2, y: (r.height - dh) / 2 };
  else {
    S_.pan.x = Math.min(Math.max(S_.pan.x, Math.min(0, r.width - dw)), Math.max(0, (r.width - dw) / 2));
    S_.pan.y = Math.min(Math.max(S_.pan.y, Math.min(0, r.height - dh)), Math.max(0, (r.height - dh) / 2));
  }
  for (const im of [$('#imgB'), $('#imgA'), ...document.querySelectorAll('#after canvas')]) { im.style.width = dw + 'px'; im.style.height = dh + 'px'; im.style.transform = `translate(${S_.pan.x}px,${S_.pan.y}px)`; }
  $('#imgB').style.imageRendering = S_.z === 'fit' ? 'auto' : 'pixelated';
  const p = S_.pos * 100;
  $('#after').style.clipPath = `inset(0 0 0 ${p}%)`; $('#handle').style.left = p + '%'; $('#handle').setAttribute('aria-valuenow', Math.round(p));
}
function setZoom(z) {
  const r = view.getBoundingClientRect(), k0 = S_.src ? scaleNow() : 1;
  S_.z = z;
  if (z !== 'fit' && S_.src) { const k1 = scaleNow(), cx = r.width * S_.pos, cy = r.height / 2; S_.pan.x = cx - (cx - S_.pan.x) * k1 / k0; S_.pan.y = cy - (cy - S_.pan.y) * k1 / k0; }
  for (const [id, v] of [['#zFit', 'fit'], ['#z100', '100'], ['#z200', '200']]) $(id).setAttribute('aria-pressed', z === v);
  layout();
}
$('#zFit').addEventListener('click', () => setZoom('fit'));
$('#z100').addEventListener('click', () => setZoom('100'));
$('#z200').addEventListener('click', () => setZoom('200'));
new ResizeObserver(layout).observe(view);
let drag = null;
view.addEventListener('pointerdown', e => {
  if (!S_.src || e.target.closest('label,button')) return;
  drag = { mode: e.target.closest('#handle') || (S_.z === 'fit' && S_.res) ? 'slide' : 'pan', x: e.clientX, y: e.clientY, px: S_.pan.x, py: S_.pan.y };
  view.setPointerCapture(e.pointerId); move(e);
});
function move(e) {
  if (!drag) return;
  const r = view.getBoundingClientRect();
  if (drag.mode === 'slide') S_.pos = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  else { S_.pan.x = drag.px + e.clientX - drag.x; S_.pan.y = drag.py + e.clientY - drag.y; }
  layout();
}
view.addEventListener('pointermove', move);
view.addEventListener('pointerup', () => drag = null);
view.addEventListener('pointercancel', () => drag = null);
view.addEventListener('wheel', e => { if (!S_.res) return; e.preventDefault(); setZoom(e.deltaY < 0 ? (S_.z === 'fit' ? '100' : '200') : (S_.z === '200' ? '100' : 'fit')); }, { passive: false });
$('#handle').addEventListener('keydown', e => {
  const d = { ArrowLeft: -0.05, ArrowRight: 0.05, Home: -1, End: 1 }[e.key]; if (d == null) return;
  e.preventDefault(); S_.pos = Math.min(1, Math.max(0, S_.pos + d)); layout();
});

/* ---------- opciones ---------- */
const PRESETS = { pin: ['media', 10, false], foto: ['suave', 0, false], arte: ['fuerte', 10, false], max: ['fuerte', 25, true] };
function pressSeg(id, attr, val) { document.querySelectorAll(`#${id} button`).forEach(x => x.setAttribute('aria-pressed', x.dataset[attr] === val)); }
function seg(id, attr, cb) {
  document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { pressSeg(id, attr, b.dataset[attr]); cb(b.dataset[attr]); upd(); }));
}
const clearPreset = () => document.querySelectorAll('#presets button').forEach(x => x.setAttribute('aria-pressed', false));
seg('scaleSeg', 's', v => ST.scale = +v);
seg('cleanSeg', 'c', v => { ST.clean = v; clearPreset(); });
seg('presets', 'p', v => { const [c, s, a] = PRESETS[v]; ST.clean = c; pressSeg('cleanSeg', 'c', c); $('#sh').value = s; $('#shO').textContent = s; $('#auto').checked = a; });
$('#sh').addEventListener('input', e => { $('#shO').textContent = e.target.value; clearPreset(); });
['#fmt', '#dpi'].forEach(s => $(s).addEventListener('change', upd));
const fmtPx = (w, h) => `${w.toLocaleString('es-AR')} × ${h.toLocaleString('es-AR')} px`;
const cm = (px, dpi) => (px / dpi * 2.54).toFixed(1).replace('.', ',');
function estimate() { // segundos por megapíxel de entrada medidos en este equipo
  const v = parseFloat(LS.get('eg_sec_per_mp_' + (EP || ''))); if (!v || !S_.src) return '';
  const s = Math.max(1, Math.round(v * S_.w * S_.h / 1e6));
  return s < 60 ? `≈ ${s} s` : `≈ ${Math.round(s / 60)} min`;
}
function upd() {
  const dpi = +$('#dpi').value, has = !!S_.src, ow = S_.w * ST.scale, oh = S_.h * ST.scale;
  const big = S_.w * S_.h * MODEL_SCALE * MODEL_SCALE / 1e6 > MAX_X4_MP, est = estimate();
  $('#info').textContent = has ? (S_.res ? `Original ${fmtPx(S_.w, S_.h)} → ${S_.res.bg ? 'sin fondo' : 'mejorada'} ${fmtPx(S_.res.w, S_.res.h)}` : `Original ${fmtPx(S_.w, S_.h)}`) : 'Sin imagen';
  $('#sum').innerHTML = has ? `
    <dt>Hoy se imprime a ${dpi} dpi</dt><dd>${cm(S_.w, dpi)} × ${cm(S_.h, dpi)} cm</dd>
    <dt>Resultado</dt><dd>${fmtPx(ow, oh)}</dd>
    <dt>Se imprimirá a ${dpi} dpi</dt><dd>${cm(ow, dpi)} × ${cm(oh, dpi)} cm</dd>
    ${est ? `<dt>Tiempo estimado</dt><dd>${est}</dd>` : ''}` : '<dt>Sube una imagen para ver los tamaños.</dt><dd></dd>';
  $('#go').disabled = !has || S_.busy || big || location.protocol === 'file:';
  $('#go').textContent = big ? 'Imagen demasiado grande (máx. ~2500 × 2500 px)' : S_.busy ? 'Procesando…' : (ST.scale === 1 ? 'Mejorar imagen' : `Mejorar y agrandar x${ST.scale}`);
  $('#dl').disabled = !S_.res || S_.busy;
  if (window.BGX) BGX.upd();
}

/* ---------- proceso ---------- */
function msg(t, err) { const m = $('#msg'); m.textContent = t; m.className = err ? 'err' : ''; }
function prog(on, f) { $('#prog').hidden = !on; $('#barI').style.width = Math.round((f || 0) * 100) + '%'; }
async function run() {
  if (S_.busy || !S_.src) return;
  S_.busy = true; S_.cancel = false; upd(); $('#cancel').hidden = false; prog(true, 0);
  const scale = ST.scale, clean = ST.clean, sh = $('#sh').value / 100, au = $('#auto').checked, t0 = Date.now();
  try {
    msg('Cargando el modelo de IA…'); await tick();
    const sess = await session(clean);
    const W = S_.w, H = S_.h;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(S_.src.img, 0, 0);
    let px = x.getImageData(0, 0, W, H).data, hasAlpha = false;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { hasAlpha = true; break; }
    if (hasAlpha) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); px = x.getImageData(0, 0, W, H).data; }
    if (au) autoLevels(px);
    const t1 = Date.now();
    let out = await upscale4(sess, px, W, H, f => { prog(true, f); msg(`La IA está reconstruyendo la imagen… ${Math.round(f * 100)} %`); });
    LS.set('eg_sec_per_mp_' + EP, ((Date.now() - t1) / 1000 / (W * H / 1e6)).toFixed(3));
    msg('Ajustando tamaño y nitidez…'); await tick();
    if (scale === 1) out = halve(halve(out)); else if (scale === 2) out = halve(out); else out = await resizeTo(out, W * 3, H * 3);
    unsharp(out.data, out.width, out.height, sh, scale === 3 ? 2 : 1);
    if (hasAlpha) { // conserva la transparencia original, agrandada
      const a = document.createElement('canvas'); a.width = out.width; a.height = out.height;
      const ax = a.getContext('2d', { willReadFrequently: true }); ax.imageSmoothingQuality = 'high'; ax.drawImage(S_.src.img, 0, 0, out.width, out.height);
      const ad = ax.getImageData(0, 0, out.width, out.height).data; for (let i = 3; i < ad.length; i += 4) out.data[i] = ad[i];
    }
    const oc = document.createElement('canvas'); oc.width = out.width; oc.height = out.height; oc.getContext('2d').putImageData(out, 0, 0);
    const fmt = $('#fmt').value;
    const blob = await new Promise(r => oc.toBlob(r, 'image/' + fmt, 0.95));
    if (!blob) throw new Error('el navegador no pudo crear la imagen final (demasiado grande)');
    const url = URL.createObjectURL(blob);
    const res = { blob, url, w: out.width, h: out.height, ext: fmt === 'png' ? 'png' : 'jpg', scale, src: S_.src, sw: S_.w, sh: S_.h, name: S_.name };
    S_.res = res; S_.hist.unshift(res); S_.pos = 0.5;
    $('#imgA').src = url; if (window.BGX) BGX.sel(res); setZoom('fit'); show(); drawHist();
    msg(`Listo en ${Math.round((Date.now() - t0) / 1000)} s · ${scale === 1 ? 'mejorada a mismo tamaño' : 'agrandada x' + scale} · limpieza ${clean}. Arrastra el control para comparar; usa 100% para ver el detalle.`);
  } catch (e) {
    if (e.cancel) msg('Proceso cancelado.');
    else { console.error(e); msg('No se pudo procesar: ' + (/memory|alloc|buffer|device/i.test(e.message) ? 'la imagen es demasiado grande para la memoria de este equipo. Prueba con una imagen más chica.' : e.message), true); }
  } finally { S_.busy = false; $('#cancel').hidden = true; prog(false); upd(); }
}
$('#go').addEventListener('click', run);
$('#cancel').addEventListener('click', () => S_.cancel = true);

function drawHist() {
  const h = $('#hist'); h.textContent = '';
  S_.hist.forEach(r => {
    const b = document.createElement('button'); b.setAttribute('aria-current', r === S_.res); b.title = r.bg ? 'Sin fondo' : r.scale === 1 ? 'Mejorada' : 'x' + r.scale;
    const im = document.createElement('img'); im.src = r.url; im.alt = '';
    const s = document.createElement('small'); s.textContent = r.bg ? 'Sin fondo' : r.scale === 1 ? 'HD' : 'x' + r.scale;
    b.append(im, s);
    b.addEventListener('click', () => {
      S_.res = r; if (S_.src !== r.src) { S_.src = r.src; S_.w = r.sw; S_.h = r.sh; S_.name = r.name; $('#imgB').src = r.src.url; }
      $('#imgA').src = r.url; if (window.BGX) BGX.sel(r); setZoom('fit'); show(); upd(); drawHist();
    });
    h.append(b);
  });
}

/* ---------- descarga con dpi real ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = ~0; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }; })();
function setDpi(buf, dpi) {
  const u = new Uint8Array(buf);
  if (u[0] === 0x89 && u[1] === 0x50) {
    const ppm = Math.round(dpi / 0.0254), parts = [u.subarray(0, 8)], dv = new DataView(buf); let p = 8;
    while (p < u.length) {
      const len = dv.getUint32(p), type = String.fromCharCode(...u.subarray(p + 4, p + 8)), end = p + 12 + len;
      if (type !== 'pHYs') parts.push(u.subarray(p, end));
      if (type === 'IHDR') { const c = new Uint8Array(21), d = new DataView(c.buffer); d.setUint32(0, 9); c.set([0x70, 0x48, 0x59, 0x73], 4); d.setUint32(8, ppm); d.setUint32(12, ppm); c[16] = 1; d.setUint32(17, CRC(c.subarray(4, 17))); parts.push(c); }
      p = end;
    }
    return new Blob(parts, { type: 'image/png' });
  }
  if (u[0] === 0xFF && u[1] === 0xD8) {
    if (u[2] === 0xFF && u[3] === 0xE0 && String.fromCharCode(...u.subarray(6, 10)) === 'JFIF') { const c = u.slice(); c[13] = 1; c[14] = dpi >> 8; c[15] = dpi & 255; c[16] = dpi >> 8; c[17] = dpi & 255; return new Blob([c], { type: 'image/jpeg' }); }
    return new Blob([u.subarray(0, 2), new Uint8Array([0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0]), u.subarray(2)], { type: 'image/jpeg' });
  }
  return new Blob([u]);
}
$('#dl').addEventListener('click', async () => {
  const r = S_.res; if (!r) return;
  const dpi = +$('#dpi').value, fname = `${r.name}_${r.bg ? r.label : r.scale === 1 ? 'mejorada' : 'x' + r.scale}_${dpi}dpi.${r.ext}`;
  let out; try { out = setDpi(await (r.bg ? await BGX.blob(r) : r.blob).arrayBuffer(), dpi); } catch (e) { msg('No se pudo preparar la descarga: ' + e.message, true); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(out); a.download = fname; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); msg(`Descargada: ${fname}`);
});

/* ---------- inicio ---------- */
// «Quitar fondo» vive en js/quitar-fondo.js y usa este estado
window.__APP = { S: S_, view, tick, pickEP, upd, prog, msg, layout, scaleNow, setZoom, show, drawHist };
{ const qf = document.createElement('script'); qf.src = 'js/quitar-fondo.js?v=20261216'; document.body.append(qf); }
upd();
if (location.protocol === 'file:') {
  $('#engine').textContent = 'Abre la app desde GitHub Pages o un servidor local (ver README): el navegador no permite cargar la IA desde un archivo con doble clic.';
  $('#go').disabled = true;
} else {
  pickEP().then(() => { engineText(); upd(); });
}
}
