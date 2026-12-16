/* Mejorador de imágenes con IA · EDITABLESGRAFICOS
   Quitar fondo: U²-Netp (Apache-2.0) con ONNX Runtime Web + refinado de bordes,
   varita mágica, quitar color, pincel inteligente y limpieza automática.
   Se carga desde js/app.js y usa su estado a través de window.__APP. */
(function (A) {
if (!A) return;
const { S, view, tick, pickEP, upd, prog, msg, layout, scaleNow, setZoom, show, drawHist } = A, $ = s => document.querySelector(s);
/* ---------- máscara IA (U²-Netp con ONNX Runtime) + refinado de bordes ---------- */
let U2S = null;
async function u2Session() {
  if (U2S) return U2S;
  const ep = await pickEP(), url = 'models/u2netp.onnx';
  try { U2S = await ort.InferenceSession.create(url, { executionProviders: [ep], graphOptimizationLevel: 'all' }); }
  catch (e) { if (ep !== 'webgpu') throw e; U2S = await ort.InferenceSession.create(url, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); }
  return U2S;
}
async function shrinkPx(src, w, h) { // reducción de alta calidad del navegador → RGBA
  const bmp = await createImageBitmap(src, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
  return x.getImageData(0, 0, w, h).data;
}
function boxMean(a, w, h, r) { // promedio en ventana (2r+1)², sin contar lo que cae fuera de la imagen
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w; let s = 0, n = 0;
    for (let x = 0; x <= Math.min(r, w - 1); x++) { s += a[row + x]; n++; }
    for (let x = 0; x < w; x++) {
      t[row + x] = s / n;
      const add = x + r + 1, sub = x - r;
      if (add < w) { s += a[row + add]; n++; }
      if (sub >= 0) { s -= a[row + sub]; n--; }
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) { s += t[y * w + x]; n++; }
    for (let y = 0; y < h; y++) {
      o[y * w + x] = s / n;
      const add = y + r + 1, sub = y - r;
      if (add < h) { s += t[add * w + x]; n++; }
      if (sub >= 0) { s -= t[sub * w + x]; n--; }
    }
  }
  return o;
}
function resizeBil(src, sw, sh, dw, dh, out) { // bilineal con centros de píxel (como PyTorch)
  const kx = sw / dw, ky = sh / dh, X0 = new Int32Array(dw), X1 = new Int32Array(dw), FX = new Float32Array(dw);
  for (let x = 0; x < dw; x++) { const f = Math.min(sw - 1, Math.max(0, (x + 0.5) * kx - 0.5)); X0[x] = f | 0; X1[x] = Math.min(sw - 1, X0[x] + 1); FX[x] = f - X0[x]; }
  for (let y = 0; y < dh; y++) {
    const f = Math.min(sh - 1, Math.max(0, (y + 0.5) * ky - 0.5)), y0 = f | 0, y1 = Math.min(sh - 1, y0 + 1), ty = f - y0, r0 = y0 * sw, r1 = y1 * sw, o = y * dw;
    for (let x = 0; x < dw; x++) {
      const a = src[r0 + X0[x]] + (src[r0 + X1[x]] - src[r0 + X0[x]]) * FX[x], b = src[r1 + X0[x]] + (src[r1 + X1[x]] - src[r1 + X0[x]]) * FX[x];
      out[o + x] = a + (b - a) * ty;
    }
  }
  return out;
}
async function bgSoftAlpha(canvas, w, h, onp) {
  // 1) máscara IA a 320×320
  const sess = await u2Session(); onp(0.4);
  const p320 = await shrinkPx(canvas, 320, 320), P = 320 * 320, inp = new Float32Array(3 * P);
  const M = [0.485, 0.456, 0.406], SD = [0.229, 0.224, 0.225];
  for (let i = 0; i < P; i++) for (let c = 0; c < 3; c++) inp[c * P + i] = (p320[i * 4 + c] / 255 - M[c]) / SD[c];
  const res = await sess.run({ [sess.inputNames[0]]: new ort.Tensor('float32', inp, [1, 3, 320, 320]) });
  const t = res[sess.outputNames[0]], m = Float32Array.from(await t.getData());
  for (const k in res) if (res[k].dispose) res[k].dispose();
  let lo = Infinity, hi = -Infinity; for (const v of m) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < P; i++) m[i] = (m[i] - lo) / Math.max(1e-6, hi - lo);
  onp(0.6); await tick();
  // 2) refinado guiado por la imagen (pega el borde a los contornos reales)
  const k = Math.min(1, 2048 / Math.max(w, h)), ww = Math.max(1, Math.round(w * k)), wh = Math.max(1, Math.round(h * k)), N = ww * wh;
  const gp = await shrinkPx(canvas, ww, wh), I = new Float32Array(N);
  for (let i = 0; i < N; i++) I[i] = (gp[i * 4] * 0.299 + gp[i * 4 + 1] * 0.587 + gp[i * 4 + 2] * 0.114) / 255;
  const p = resizeBil(m, 320, 320, ww, wh, new Float32Array(N));
  const r = Math.max(2, Math.round(Math.max(ww, wh) / 256)), eps = 1e-3;
  const Ip = new Float32Array(N), II = new Float32Array(N); for (let i = 0; i < N; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const mI = boxMean(I, ww, wh, r), mp = boxMean(p, ww, wh, r), mIp = boxMean(Ip, ww, wh, r), mII = boxMean(II, ww, wh, r);
  const A = Ip, B = II; // reutiliza memoria
  for (let i = 0; i < N; i++) { const a = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); A[i] = a; B[i] = mp[i] - a * mI[i]; }
  const mA = boxMean(A, ww, wh, r), mB = boxMean(B, ww, wh, r), q = mI; // reutiliza
  for (let i = 0; i < N; i++) q[i] = Math.min(1, Math.max(0, mA[i] * I[i] + mB[i])) * 255 + 0.5; // +0,5: redondea al pasar a enteros
  onp(0.8); await tick();
  // 3) máscara al tamaño real
  const out = new Uint8Array(w * h);
  if (ww === w && wh === h) out.set(q); else resizeBil(q, ww, wh, w, h, out);
  return out;
}

/* ---------- recorte sin semitransparencias ---------- */
// Pinta en el lienzo la zona [x0,x1)×[y0,y1) con alfa 0 o 255 (sin semitransparencias)
function bgRender(st, x0, y0, x1, y1, toArr) {
  const { w, h, soft, edits, px } = st, thr = Math.round(st.thr * 2.55), g = st.grow, m = Math.abs(g) + 1;
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) return;
  const ex0 = Math.max(0, x0 - m), ey0 = Math.max(0, y0 - m), ex1 = Math.min(w, x1 + m), ey1 = Math.min(h, y1 + m), EW = ex1 - ex0, EH = ey1 - ey0;
  const b = new Uint8Array(EW * EH);
  for (let y = 0; y < EH; y++) { let s = (ey0 + y) * w + ex0, o = y * EW; for (let x = 0; x < EW; x++) b[o + x] = soft[s + x] >= thr ? 1 : 0; }
  let keep = b;
  if (g !== 0) { // distancia chaflán 3-4: contraer o expandir |g| px con esquinas redondeadas
    const seed = g > 0 ? 1 : 0, D = new Float32Array(EW * EH), INF = 1e9;
    for (let i = 0; i < D.length; i++) D[i] = b[i] === seed ? 0 : INF;
    for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
      const i = y * EW + x; let v = D[i]; if (!v) continue;
      if (x > 0) v = Math.min(v, D[i - 1] + 3);
      if (y > 0) { v = Math.min(v, D[i - EW] + 3); if (x > 0) v = Math.min(v, D[i - EW - 1] + 4); if (x < EW - 1) v = Math.min(v, D[i - EW + 1] + 4); }
      D[i] = v;
    }
    for (let y = EH - 1; y >= 0; y--) for (let x = EW - 1; x >= 0; x--) {
      const i = y * EW + x; let v = D[i]; if (!v) continue;
      if (x < EW - 1) v = Math.min(v, D[i + 1] + 3);
      if (y < EH - 1) { v = Math.min(v, D[i + EW] + 3); if (x < EW - 1) v = Math.min(v, D[i + EW + 1] + 4); if (x > 0) v = Math.min(v, D[i + EW - 1] + 4); }
      D[i] = v;
    }
    keep = new Uint8Array(EW * EH); const lim = Math.abs(g) * 3;
    if (g > 0) for (let i = 0; i < D.length; i++) keep[i] = D[i] <= lim ? 1 : 0;
    else for (let i = 0; i < D.length; i++) keep[i] = D[i] > lim ? 1 : 0;
  }
  const RW = x1 - x0, RH = y1 - y0;
  if (toArr) { // solo la máscara final (0/1), para la limpieza automática
    for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) { const gi = (y0 + y) * w + x0 + x, e = edits[gi]; toArr[gi] = e === 1 ? 1 : e === 2 ? 0 : keep[(y0 + y - ey0) * EW + x0 + x - ex0]; }
    return;
  }
  const out = new ImageData(RW, RH), od = out.data;
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
    const gi = (y0 + y) * w + x0 + x, e = edits[gi], k = (y0 + y - ey0) * EW + x0 + x - ex0, o = (y * RW + x) * 4, s = gi * 4;
    const a = e === 1 ? 1 : e === 2 ? 0 : keep[k];
    if (a) { od[o] = px[s]; od[o + 1] = px[s + 1]; od[o + 2] = px[s + 2]; od[o + 3] = 255; }
  }
  st.ctx.putImageData(out, x0, y0);
}
/* ---------- quitar fondo ---------- */
const BG = { tool: 'move', size: 40, cur: null, stroke: null, view: 'chk', t: 0 };
const loadImg = url => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('no se pudo leer la imagen')); i.src = url; });
function bgThumb(r) {
  const cv = r.bg.cv, k = Math.min(1, 144 / Math.max(cv.width, cv.height)), t = document.createElement('canvas');
  t.width = Math.max(1, Math.round(cv.width * k)); t.height = Math.max(1, Math.round(cv.height * k));
  const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, t.width, t.height);
  r.url = t.toDataURL('image/png');
}
function bgSel(r) {
  const lay = $('#after'); lay.querySelectorAll('canvas').forEach(c => c.remove());
  BG.cur = r && r.bg ? r : null;
  $('#imgA').hidden = !!BG.cur; $('#tagA').textContent = BG.cur ? 'Sin fondo' : 'Mejorada';
  view.classList.toggle('bgres', !!BG.cur);
  if (BG.cur) {
    // estilos propios del lienzo: no dependen de que el navegador tenga el CSS nuevo
    r.bg.cv.style.cssText = 'position:absolute;left:0;top:0;max-width:none;transform-origin:0 0;pointer-events:none';
    lay.append(r.bg.cv);
  }
  setTool('move');
  bgUpd(); layout(); bgSync();
}
function bgSync() { // copia tamaño y posición de la imagen original al lienzo del recorte
  const c = BG.cur && BG.cur.bg.cv, b = $('#imgB'); if (!c) return;
  c.style.width = b.style.width; c.style.height = b.style.height; c.style.transform = b.style.transform;
}
new MutationObserver(bgSync).observe($('#imgB'), { attributes: true, attributeFilter: ['style'] });
function bgUpd() {
  const go = $('#bgGo'); if (!go) return;
  const base = S.res ? (S.res.bg ? S.res.bg.baseRes : S.res) : null;
  go.disabled = !S.src || S.busy;
  go.textContent = S.busy ? 'Procesando…' : BG.cur ? 'Volver a quitar el fondo' : base ? 'Quitar fondo a la imagen mejorada' : 'Quitar fondo';
  $('#bgCtl').hidden = !BG.cur;
  if (BG.cur) {
    const st = BG.cur.bg;
    $('#bgTh').value = st.thr; $('#bgThO').textContent = st.thr;
    $('#bgGr').value = st.grow; $('#bgGrO').textContent = (st.grow > 0 ? '+' : '') + st.grow + ' px';
    $('#bgUndo').disabled = !st.undo.length; $('#bgClear').disabled = !st.painted; updCleanLabel();
  }
}
function bgRenderAll(st) { for (let y = 0; y < st.h; y += 512) bgRender(st, 0, y, st.w, y + 512); }
async function bgBlob(r) {
  const b = await new Promise(ok => r.bg.cv.toBlob(ok, 'image/png'));
  if (!b) throw new Error('el navegador no pudo crear el PNG (demasiado grande)');
  return b;
}
async function bgRun() {
  if (S.busy || !S.src) return;
  const baseRes = S.res ? (S.res.bg ? S.res.bg.baseRes : S.res) : null, t0 = Date.now();
  S.busy = true; S.cancel = false; upd(); prog(true, 0.05);
  try {
    const im = baseRes ? await loadImg(baseRes.url) : S.src.img, w = im.naturalWidth, h = im.naturalHeight;
    if (w * h > 50e6) throw new Error('la imagen supera los 50 megapíxeles. Quita el fondo antes de agrandar, o usa x2 en lugar de x3.');
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    const raw = x.getImageData(0, 0, w, h), px = raw.data; let hasA = false;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { hasA = true; break; }
    const alpha0 = hasA ? new Uint8Array(w * h) : null;
    if (hasA) { // aplana sobre blanco para la IA y recuerda la transparencia original
      for (let i = 0, j = 0; i < px.length; i += 4, j++) { const a = px[i + 3]; alpha0[j] = a; if (a < 255) { const k = a / 255; px[i] = px[i] * k + 255 * (1 - k); px[i + 1] = px[i + 1] * k + 255 * (1 - k); px[i + 2] = px[i + 2] * k + 255 * (1 - k); px[i + 3] = 255; } }
      x.putImageData(raw, 0, 0);
    }
    msg('Cargando el modelo de recorte…'); prog(true, 0.15); await tick();
    const soft = await bgSoftAlpha(c, w, h, f => { prog(true, f); msg('La IA está separando la figura del fondo…'); });
    if (hasA) for (let j = 0; j < soft.length; j++) if (alpha0[j] < 128) soft[j] = 0;
    msg('Recortando bordes…'); prog(true, 0.9); await tick();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const st = { w, h, soft, px, edits: new Uint8Array(w * h), thr: 45, grow: -1, cv, ctx: cv.getContext('2d'), undo: [], undoBytes: 0, baseRes };
    bgRenderAll(st);
    const lab = baseRes ? (baseRes.scale === 1 ? 'mejorada' : 'x' + baseRes.scale) + '_' : '';
    const res = { bg: st, blob: null, url: '', w, h, ext: 'png', scale: baseRes ? baseRes.scale : 1, src: S.src, sw: S.w, sh: S.h, name: S.name, label: lab + 'sin_fondo' };
    bgThumb(res); $('#imgA').src = res.url;
    S.res = res; S.hist.unshift(res); S.pos = 0.5;
    bgSel(res); setZoom('fit'); show(); drawHist();
    msg(`Fondo quitado en ${Math.round((Date.now() - t0) / 1000)} s. Ajusta el recorte o corrige con la varita, el color o el pincel. El PNG sale sin semitransparencias.`);
  } catch (e) {
    console.error(e);
    msg('No se pudo quitar el fondo: ' + (/memory|alloc|buffer|device/i.test(e.message) ? 'la imagen es demasiado grande para la memoria de este equipo. Prueba con la imagen original o con x2.' : e.message), true);
  } finally { S.busy = false; prog(false); upd(); }
}
$('#bgGo').addEventListener('click', bgRun);

/* ajustes del recorte */
function bgLater() { clearTimeout(BG.t); BG.t = setTimeout(() => { if (!BG.cur) return; bgRenderAll(BG.cur.bg); bgThumb(BG.cur); drawHist(); }, 90); }
$('#bgTh').addEventListener('input', e => { if (!BG.cur) return; BG.cur.bg.thr = +e.target.value; $('#bgThO').textContent = e.target.value; bgLater(); });
$('#bgGr').addEventListener('input', e => { if (!BG.cur) return; const v = +e.target.value; BG.cur.bg.grow = v; $('#bgGrO').textContent = (v > 0 ? '+' : '') + v + ' px'; bgLater(); });

/* vista: cuadriculado, blanco o negro */
document.querySelectorAll('#bgView button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('#bgView button').forEach(x => x.setAttribute('aria-pressed', x === b));
  view.classList.remove('vw', 'vk'); if (b.dataset.v !== 'chk') view.classList.add(b.dataset.v);
}));

/* ---------- herramientas de corrección ---------- */
const HINTS = {
  move: 'Arrastra para comparar antes y después.',
  wand: 'Haz clic en una zona: se selecciona todo lo conectado de color parecido. Alt+clic hace lo contrario.',
  color: 'Haz clic en un color: se aplica a ese color en toda la imagen (sirve para los huecos de letras). Alt+clic hace lo contrario.',
  brush: 'Pinta sobre el borde: solo afecta a los colores parecidos al que tocaste al empezar, así no se come el diseño.'
};
BG.mode = 'erase'; BG.tol = 15;
function setTool(t) {
  const was = BG.tool; BG.tool = t;
  document.querySelectorAll('#bgTool button').forEach(x => x.setAttribute('aria-pressed', x.dataset.t === t));
  view.classList.toggle('ghost', t !== 'move' && !!BG.cur);
  view.classList.toggle('pick', t === 'wand' || t === 'color');
  if (t !== 'move' && BG.cur && was === 'move') { BG.pos = S.pos; S.pos = 0; layout(); }
  if (t === 'move' && was !== 'move') { S.pos = BG.pos > 0.02 && BG.pos < 0.98 ? BG.pos : 0.5; layout(); } // vuelve el comparador
  $('#bgCur').hidden = true;
  const r = $('#bgOpts'); if (r) {
    r.hidden = t === 'move';
    $('#bgContRow').hidden = t !== 'wand'; $('#bgSzRow').hidden = $('#bgSz').hidden = t !== 'brush'; $('#bgEdgeRow').hidden = t === 'brush';
    $('#bgHint').textContent = HINTS[t] + (t === 'move' ? '' : ' Lo quitado se ve atenuado; para comparar antes y después, vuelve a «Mover».');
  }
}
document.querySelectorAll('#bgTool button').forEach(b => b.addEventListener('click', () => setTool(b.dataset.t)));
document.querySelectorAll('#bgMode button').forEach(b => b.addEventListener('click', () => {
  BG.mode = b.dataset.m; document.querySelectorAll('#bgMode button').forEach(x => x.setAttribute('aria-pressed', x === b));
}));
$('#bgSz').addEventListener('input', e => { BG.size = +e.target.value; $('#bgSzO').textContent = e.target.value + ' px'; });
$('#bgTol').addEventListener('input', e => { BG.tol = +e.target.value; $('#bgTolO').textContent = e.target.value; });
function imgXY(e) { const r = view.getBoundingClientRect(), k = scaleNow(); return [(e.clientX - r.left - S.pan.x) / k, (e.clientY - r.top - S.pan.y) / k, k]; }
function bgCursor(e) {
  const c = $('#bgCur'), on = !!BG.cur && BG.tool === 'brush';
  c.hidden = !on; if (!on) return;
  const r = view.getBoundingClientRect();
  c.style.width = c.style.height = BG.size + 'px';
  c.style.transform = `translate(${e.clientX - r.left - BG.size / 2}px,${e.clientY - r.top - BG.size / 2}px)`;
  c.classList.toggle('erase', BG.mode === 'erase');
}
/* parecido de color: distancia RGB contra un umbral que crece con la tolerancia */
const tolD2 = t => { const d = Math.pow(t / 100, 1.5) * 442; return d * d; };
function refColor(st, x, y) { // promedio 3×3 para no depender de un píxel con ruido
  let r = 0, g = 0, b = 0, n = 0;
  for (let yy = Math.max(0, y - 1); yy <= Math.min(st.h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(st.w - 1, x + 1); xx++) { const i = (yy * st.w + xx) * 4; r += st.px[i]; g += st.px[i + 1]; b += st.px[i + 2]; n++; }
  return [r / n, g / n, b / n];
}
/* deshacer por bloques de 64×64 */
const TILE = 64;
function recTiles(st, rec, x0, y0, x1, y1) {
  for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y1 - 1) / TILE); ty++) for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x1 - 1) / TILE); tx++) {
    const key = ty * 1e5 + tx; if (rec.has(key)) continue;
    const bx = tx * TILE, by = ty * TILE, bw = Math.min(TILE, st.w - bx), bh = Math.min(TILE, st.h - by), cp = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) cp.set(st.edits.subarray((by + y) * st.w + bx, (by + y) * st.w + bx + bw), y * bw);
    rec.set(key, { bx, by, bw, bh, cp });
  }
}
function pushUndo(st, rec) {
  if (!rec.size) return;
  const tiles = [...rec.values()]; tiles.bytes = tiles.reduce((a, t) => a + t.cp.length, 0);
  st.undo.push(tiles); st.undoBytes = (st.undoBytes || 0) + tiles.bytes;
  while (st.undo.length > 40 || (st.undoBytes > 3e8 && st.undo.length > 1)) st.undoBytes -= st.undo.shift().bytes;
  st.painted = true;
}
/* aplica una selección (Uint8Array 0/1) a los retoques, con deshacer */
function applySel(st, sel, bb, val, edge) {
  let [x0, y0, x1, y1] = bb;
  if (edge) { // incluye 1 px de borde: atrapa los píxeles de transición que deja el suavizado
    const add = [];
    for (let y = Math.max(0, y0 - 1); y < Math.min(st.h, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x < Math.min(st.w, x1 + 1); x++) {
      const i = y * st.w + x; if (sel[i]) continue;
      if ((x > 0 && sel[i - 1]) || (x < st.w - 1 && sel[i + 1]) || (y > 0 && sel[i - st.w]) || (y < st.h - 1 && sel[i + st.w])) add.push(i);
    }
    for (const i of add) sel[i] = 1;
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(st.w, x1 + 1); y1 = Math.min(st.h, y1 + 1);
  }
  const rec = new Map(); recTiles(st, rec, x0, y0, x1, y1);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * st.w + x; if (sel[i]) st.edits[i] = val; }
  pushUndo(st, rec);
  for (let y = y0; y < y1; y += 512) bgRender(st, x0, y, x1, Math.min(y1, y + 512));
}
/* varita mágica (relleno por renglones) y quitar color (toda la imagen) */
function bgWand(st, sx, sy, val, contiguous) {
  const { w, h, px } = st, [R, G, B] = refColor(st, sx, sy), D = tolD2(BG.tol), sel = new Uint8Array(w * h);
  const ok = i => { const p = i * 4, dr = px[p] - R, dg = px[p + 1] - G, db = px[p + 2] - B; return dr * dr + dg * dg + db * db <= D; };
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  if (!contiguous) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (ok(i)) { sel[i] = 1; if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; } }
  } else {
    const stack = [[sx, sy]];
    while (stack.length) {
      const [x, y] = stack.pop(), row = y * w; if (sel[row + x] || !ok(row + x)) continue;
      let l = x, r = x;
      while (l > 0 && !sel[row + l - 1] && ok(row + l - 1)) l--;
      while (r < w - 1 && !sel[row + r + 1] && ok(row + r + 1)) r++;
      for (let i = l; i <= r; i++) sel[row + i] = 1;
      if (l < x0) x0 = l; if (r + 1 > x1) x1 = r + 1; if (y < y0) y0 = y; if (y + 1 > y1) y1 = y + 1;
      for (const ny of [y - 1, y + 1]) {
        if (ny < 0 || ny >= h) continue; const nr = ny * w; let inRun = false;
        for (let i = l; i <= r; i++) { const can = !sel[nr + i] && ok(nr + i); if (can && !inRun) stack.push([i, ny]); inRun = can; }
      }
    }
  }
  if (x1 <= x0) return 0;
  applySel(st, sel, [x0, y0, x1, y1], val, $('#bgEdge').checked);
  let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += sel[y * w + x]; return n;
}
/* pincel inteligente: solo toca colores parecidos al del inicio del trazo */
function bgDab(st, cx, cy, rad, val, rec, ref) {
  const x0 = Math.max(0, Math.floor(cx - rad)), y0 = Math.max(0, Math.floor(cy - rad)), x1 = Math.min(st.w, Math.ceil(cx + rad + 1)), y1 = Math.min(st.h, Math.ceil(cy + rad + 1));
  if (x1 <= x0 || y1 <= y0) return null;
  recTiles(st, rec, x0, y0, x1, y1);
  const r2 = rad * rad, [R, G, B] = ref, D = tolD2(BG.tol), px = st.px;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy; if (dx * dx + dy * dy > r2) continue;
    const i = y * st.w + x, p = i * 4, dr = px[p] - R, dg = px[p + 1] - G, db = px[p + 2] - B;
    if (dr * dr + dg * dg + db * db <= D) st.edits[i] = val;
  }
  return [x0, y0, x1, y1];
}
function bgPaint(e) {
  const s = BG.stroke, st = s.st, [ix, iy, k] = imgXY(e), rad = Math.max(0.5, BG.size / 2 / k);
  const [lx, ly] = s.last || [ix, iy], dist = Math.hypot(ix - lx, iy - ly), n = Math.max(1, Math.ceil(dist / Math.max(1, rad / 3)));
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let i = s.last ? 1 : 0; i <= n; i++) {
    const b = bgDab(st, lx + (ix - lx) * i / n, ly + (iy - ly) * i / n, rad, s.val, s.rec, s.ref);
    if (b) { bx0 = Math.min(bx0, b[0]); by0 = Math.min(by0, b[1]); bx1 = Math.max(bx1, b[2]); by1 = Math.max(by1, b[3]); }
  }
  s.last = [ix, iy];
  if (bx1 > bx0) bgRender(st, bx0, by0, bx1, by1);
}
view.addEventListener('pointerdown', e => {
  if (!BG.cur || BG.tool === 'move' || e.button !== 0 || e.target.closest('label,button,#handle')) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const st = BG.cur.bg, [ix, iy] = imgXY(e), x = Math.floor(ix), y = Math.floor(iy);
  let val = BG.mode === 'keep' ? 1 : 2; if (e.altKey) val = 3 - val;
  if (BG.tool === 'brush') {
    if (x < 0 || y < 0 || x >= st.w || y >= st.h) return;
    BG.stroke = { st, rec: new Map(), last: null, val, ref: refColor(st, x, y) };
    view.setPointerCapture(e.pointerId); bgPaint(e); return;
  }
  if (x < 0 || y < 0 || x >= st.w || y >= st.h) return;
  const n = bgWand(st, x, y, val, BG.tool === 'wand' && $('#bgCont').checked);
  bgThumb(BG.cur); drawHist(); bgUpd();
  msg(n ? `${val === 2 ? 'Borrados' : 'Recuperados'} ${n.toLocaleString('es-AR')} píxeles. Ctrl+Z deshace.` : 'No se encontró nada parecido: sube la tolerancia.');
}, true);
view.addEventListener('pointermove', e => { bgCursor(e); if (BG.stroke) { e.stopImmediatePropagation(); bgPaint(e); } }, true);
function bgEnd() {
  const s = BG.stroke; if (!s) return; BG.stroke = null;
  pushUndo(s.st, s.rec); bgThumb(BG.cur); drawHist(); bgUpd();
}
view.addEventListener('pointerup', bgEnd, true);
view.addEventListener('pointercancel', bgEnd, true);
view.addEventListener('pointerleave', () => { $('#bgCur').hidden = true; });
function bgUndo() {
  if (!BG.cur) return; const st = BG.cur.bg, tiles = st.undo.pop(); if (!tiles) return;
  st.undoBytes -= tiles.bytes;
  for (const t of tiles) { for (let y = 0; y < t.bh; y++) st.edits.set(t.cp.subarray(y * t.bw, (y + 1) * t.bw), (t.by + y) * st.w + t.bx); bgRender(st, t.bx, t.by, t.bx + t.bw, t.by + t.bh); }
  bgThumb(BG.cur); drawHist(); bgUpd();
}
$('#bgUndo').addEventListener('click', bgUndo);
$('#bgClear').addEventListener('click', () => {
  if (!BG.cur) return; const st = BG.cur.bg;
  st.edits.fill(0); st.undo = []; st.undoBytes = 0; st.painted = false; bgRenderAll(st); bgThumb(BG.cur); drawHist(); bgUpd();
});
document.addEventListener('keydown', e => { if (BG.cur && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.closest('input,select,textarea')) { e.preventDefault(); bgUndo(); } });

/* ---------- limpieza automática: motas sueltas y huecos internos ---------- */
const cleanArea = st => Math.max(4, Math.round(st.w * st.h * Math.pow(+$('#bgCl').value / 100, 2) * 0.01));
function updCleanLabel() { if (BG.cur) $('#bgClO').textContent = '≤ ' + cleanArea(BG.cur.bg).toLocaleString('es-AR') + ' px'; }
$('#bgCl').addEventListener('input', updCleanLabel);
function bgClean(kind) {
  if (!BG.cur || S.busy) return;
  const st = BG.cur.bg, { w, h } = st, maxA = cleanArea(st), A = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 512) bgRender(st, 0, y, w, Math.min(h, y + 512), A);
  const want = kind === 'specks' ? 1 : 0, seen = new Uint8Array(w * h), sel = new Uint8Array(w * h), comp = [];
  let x0 = w, y0 = h, x1 = 0, y1 = 0, count = 0;
  for (let s0 = 0; s0 < w * h; s0++) {
    if (seen[s0] || A[s0] !== want) continue;
    // recorre la región; si supera el tamaño máximo se descarta sin guardar sus píxeles
    let n = 0, big = false, edge = false; const q = [s0]; seen[s0] = 1; comp.length = 0;
    const diag = want === 1; // la figura se une también en diagonal; los huecos, solo en cruz
    while (q.length) {
      const i = q.pop(), x = i % w, y = (i / w) | 0; n++;
      if (!big) { if (n > maxA) big = true; else comp.push(i); }
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || (!diag && dx && dy)) continue;
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          const j = yy * w + xx; if (!seen[j] && A[j] === want) { seen[j] = 1; q.push(j); }
        }
      }
    }
    if (big || (want === 0 && edge)) continue; // los huecos que tocan el borde de la imagen son fondo real
    count++;
    for (const i of comp) { sel[i] = 1; const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
  }
  if (!count) { msg(kind === 'specks' ? 'No hay motas de ese tamaño.' : 'No hay huecos de ese tamaño.'); return; }
  applySel(st, sel, [x0, y0, x1, y1], want === 1 ? 2 : 1, false);
  bgThumb(BG.cur); drawHist(); bgUpd();
  msg(`${kind === 'specks' ? 'Quitadas' : 'Rellenados'} ${count.toLocaleString('es-AR')} ${kind === 'specks' ? 'motas' : 'huecos'}. Ctrl+Z deshace.`);
}
$('#bgSpecks').addEventListener('click', () => bgClean('specks'));
$('#bgHoles').addEventListener('click', () => bgClean('holes'));
window.BGX = { sel: bgSel, upd: bgUpd, blob: bgBlob };
upd();
})(window.__APP);
