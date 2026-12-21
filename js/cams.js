// CCTV camera wall. Real clips play like CCTV feeds, with camera name, date and time.
// An object detector (EfficientDet-Lite2, COCO classes, MediaPipe) runs in the
// browser. It finds guests, staff, plates, cups and food, works out each table's
// stage and estimates food left on plates. It saves short clips and photos.

export const CAMS = [
  { id: 'hall', name: 'Main hall', src: 'hall', kind: 'hall', roi: [0.3, 0.05, 0.45, 0.6] },
  { id: 't4', name: 'Table 4', src: 'table4', kind: 'table' },
  { id: 't7', name: 'Table 7', src: 'table7', kind: 'table' },
  { id: 't9', name: 'Table 9', src: 'table9', kind: 'table' },
  { id: 'family', name: 'Family hall', src: 'table12', kind: 'table' },
  { id: 'meals', name: 'Meals hall', src: 'meals', kind: 'hall' },
  { id: 'ac', name: 'AC hall', src: 'achall', kind: 'hall', laid: true },
  { id: 'party', name: 'Party hall', src: 'party', kind: 'hall', laid: true },
  { id: 'tea', name: 'Tea counter', src: 'tea', kind: 'counter', on: 'Tea master working', off: 'No one at the tea counter' },
  { id: 'snacks', name: 'Snacks counter', src: 'snacks', kind: 'kitchen', on: 'Frying snacks', off: 'No one at the snacks counter' },
  { id: 'sweets', name: 'Sweets counter', src: 'sweets', kind: 'kitchen', on: 'Making jalebi', off: 'No one at the sweets counter' },
  { id: 'parcel', name: 'Parcel counter', src: 'parcel', kind: 'counter', on: 'Packing parcels', off: 'No one at the parcel counter' },
  { id: 'tiffin', name: 'Tiffin kitchen', src: 'tiffin', kind: 'kitchen', on: 'Idli steaming', off: 'No cook seen' },
  { id: 'kitchen', name: 'Main kitchen', src: 'kitchen', kind: 'kitchen', on: 'Big pots on the stove', off: 'No cook seen' },
  { id: 'billing', name: 'Billing counter', src: 'billing', kind: 'billing' },
  { id: 'outside', name: 'Outside seating', src: 'outside', kind: 'outside' },
];

const FOOD = new Set(['pizza', 'sandwich', 'cake', 'hot dog', 'donut', 'broccoli', 'carrot', 'banana', 'apple', 'orange']);
const KIND = c => (c === 'person' ? 'person' : c === 'dining table' ? 'table' : c === 'bowl' ? 'plate' : c === 'cup' || c === 'wine glass' ? 'cup' : FOOD.has(c) ? 'food' : c === 'cell phone' ? 'device' : null);
const COLOR = { Guest: '#3ddc97', Staff: '#ffc233', Cook: '#ffc233', plate: '#ffffff', cup: '#bfe3ff', food: '#ff8a3d', table: '#8fb5ff', device: '#bfe3ff' };
export const STAGE = { free: 'Free', waiting: 'Waiting for food', eating: 'Eating', left: 'Plates left. Clean the table', cooking: 'Cooking', idle: 'No one working', carrying: 'Food going to a table', empty: 'No one at the counter', paying: 'Customer paying', nobill: 'No one at billing', outside: 'Guests outside', quiet: 'No one outside' };
export const WASTE = p => (p == null ? '' : p >= 55 ? 'Plate is still full' : p >= 25 ? 'Half eaten' : p >= 8 ? 'A little left' : 'Clean plate');
const DINING = k => k === 'table' || k === 'hall';

const iou = (a, b) => { const x = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])), y = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])), i = x * y; return i / (a[2] * a[3] + b[2] * b[3] - i || 1); };
const n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`;
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], p2 = v => String(v).padStart(2, '0');
const stamp = d => `${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()} ${DAYS[d.getDay()]} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;

export function createCams(root, { onEvent = () => {}, onClip = () => {} } = {}) {
  const canvas = root.querySelector('#cam'), g = canvas.getContext('2d'), note = root.querySelector('#camnote'), strip = document.querySelector('#camstrip');
  const mo = document.createElement('canvas'); mo.width = 32; mo.height = 18; const mg = mo.getContext('2d', { willReadFrequently: true });
  const det = document.createElement('canvas'); det.width = 640; det.height = 360; const dg = det.getContext('2d', { willReadFrequently: true });
  const small = () => innerWidth < 900;
  const cams = CAMS.map((c, i) => ({ ...c, i, tracks: [], next: 1, count: {}, stage: { kitchen: 'on', counter: 'off', billing: 'nobill', outside: 'quiet' }[c.kind] || 'free', want: null, wantAt: 0, waste: null, staffAt: false, checked: 0, cool: {} }));
  const S = { cams, active: 0, mode: 'wall', visible: false, ready: false, failed: false, detector: null, clips: [], photos: [], recording: false, fps: 0, layout: null };

  // Camera tiles. Each holds the real <video>; clips start at different points so the wall looks live.
  strip.innerHTML = '<button class="camtile wallbtn" data-wall><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 4h7v6H3zM12 4h7v6h-7zM3 12h7v6H3zM12 12h7v6h-7z"/></svg><b>All cameras</b><span>CCTV wall</span></button>'
    + cams.map(c => `<button class="camtile" data-cam="${c.i}"><video muted loop playsinline autoplay preload="auto" poster="clips/${c.src}.jpg" src="clips/${c.src}.mp4"></video><b>${p2(c.i + 1)} ${c.name}</b><span></span></button>`).join('')
    + '<button class="camtile add" id="camdevice"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 6h11v9H3zM14 9l5-3v9l-5-3"/></svg><b>Use my camera</b><span>Try it live</span></button>';
  cams.forEach(c => { c.video = strip.querySelector(`[data-cam="${c.i}"] video`); c.tile = c.video.parentElement; c.video.addEventListener('loadedmetadata', () => { c.video.currentTime = (c.i * 2.7) % Math.max(1, c.video.duration - 1); }, { once: true }); });
  strip.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'camdevice') return useDevice(); if ('wall' in b.dataset) return wall(); select(+b.dataset.cam); });
  canvas.addEventListener('click', e => { if (S.mode !== 'wall' || !S.layout) return; const r = canvas.getBoundingClientRect(), s = Math.min(r.width / canvas.width, r.height / canvas.height), ox = (r.width - canvas.width * s) / 2, oy = (r.height - canvas.height * s) / 2;
    const x = (e.clientX - r.left - ox) / s, y = (e.clientY - r.top - oy) / s, { cols, cw, ch } = S.layout, i = Math.floor(y / ch) * cols + Math.floor(x / cw); if (x >= 0 && y >= 0 && cams[i] && Math.floor(x / cw) < cols) select(i); });
  root.querySelector('#camclip').addEventListener('click', () => clip('Saved by you'));
  root.querySelector('#camphoto').addEventListener('click', () => photo('Saved by you'));
  root.querySelector('#camwall').addEventListener('click', () => (S.mode === 'wall' ? select(S.active) : wall()));

  const top = () => { if (small() && S.visible && root.getBoundingClientRect().top < 0) root.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  function select(i) { S.mode = 'one'; S.active = i; changed(); top(); }
  function wall() { S.mode = 'wall'; changed(); top(); }
  function changed() { root.classList.toggle('wallmode', S.mode === 'wall'); root.querySelector('#camwall').textContent = S.mode === 'wall' ? 'One camera' : 'All cameras'; play(); paintTiles(); draw(true); onClip(); }
  function play() { for (const c of cams) { const on = S.visible && (S.mode === 'wall' || c.i === S.active || !small()); if (on && c.video.paused) c.video.play().catch(() => {}); else if (!on && !c.video.paused) c.video.pause(); } }
  function paintTiles() { strip.querySelector('[data-wall]').toggleAttribute('aria-current', S.mode === 'wall'); for (const c of cams) { c.tile.toggleAttribute('aria-current', S.mode === 'one' && c.i === S.active); const s = c.tile.querySelector('span'), t = say(c); if (s.textContent !== t) s.textContent = t; } }

  async function useDevice() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1280 }, audio: false });
      let c = cams.find(x => x.id === 'device');
      if (!c) { const b = document.createElement('button'); b.className = 'camtile'; b.dataset.cam = cams.length; b.innerHTML = `<video muted playsinline></video><b>${p2(cams.length + 1)} My camera</b><span></span>`; strip.insertBefore(b, strip.querySelector('#camdevice'));
        c = { id: 'device', name: 'My camera', kind: 'table', i: cams.length, tracks: [], next: 1, count: {}, stage: 'free', cool: {}, checked: 0, video: b.querySelector('video'), tile: b }; cams.push(c); }
      c.video.srcObject = stream; await c.video.play(); select(c.i); boot();
    } catch { flash('The camera is blocked. Allow the camera in the browser and try again.'); }
  }
  function flash(t) { note.textContent = t; note.hidden = false; setTimeout(() => { if (S.ready) note.hidden = true; }, 5000); }

  async function boot() {
    if (S.detector || S.loading) return; S.loading = true; note.hidden = false; note.textContent = 'Starting the AI camera check…';
    try {
      const { FilesetResolver, ObjectDetector } = await import('../vendor/mediapipe/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe/wasm', import.meta.url).href);
      for (const delegate of ['GPU', 'CPU']) {
        try { S.detector = await ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: new URL('../vendor/mediapipe/efficientdet_lite2.tflite', import.meta.url).href, delegate }, scoreThreshold: 0.3, maxResults: 30, runningMode: 'IMAGE' }); break; } catch (e) { if (delegate === 'CPU') throw e; }
      }
      S.ready = true; note.hidden = true; loop();
    } catch (e) { console.error('Camera check unavailable:', e); S.failed = true; note.textContent = 'The AI check cannot start on this device. You can still watch the cameras.'; setTimeout(() => { note.hidden = true; }, 6000); }
  }

  // Detection: on the wall every camera in turn; on one camera that camera often, the others now and then.
  let turn = 0;
  async function loop() {
    if (!S.visible) { S.idle = true; return; } S.idle = false;
    const a = performance.now(); turn++;
    if (S.mode === 'wall') detect(cams[turn % cams.length]);
    else { detect(cams[S.active]); if (turn % 4 === 0) { const o = cams[(S.active + 1 + (turn / 4) % (cams.length - 1)) % cams.length]; if (o.i !== S.active) detect(o); } }
    const dt = performance.now() - a; S.fps = Math.round(1000 / Math.max(dt + 40, 2 * dt)); setTimeout(loop, Math.max(40, 2 * dt));
  }
  function detect(c) {
    const v = c.video; if (v.readyState < 2 || !v.videoWidth) return;
    const W = v.videoWidth, H = v.videoHeight, r = c.roi || [0, 0, 1, 1];
    dg.drawImage(v, r[0] * W, r[1] * H, r[2] * W, r[3] * H, 0, 0, 640, 360);
    // Movement: hands, ladles and steam move even when a person is only partly in view.
    mg.drawImage(det, 0, 0, 32, 18); const px = mg.getImageData(0, 0, 32, 18).data, gray = new Uint8Array(576); for (let j = 0; j < 576; j++) gray[j] = (px[j * 4] + px[j * 4 + 1] + px[j * 4 + 2]) / 3;
    if (c.prev) { let d = 0; for (let j = 0; j < 576; j++) d += Math.abs(gray[j] - c.prev[j]); c.motion = c.motion == null ? d / 576 : c.motion * 0.6 + (d / 576) * 0.4; } c.prev = gray;
    let res; try { res = S.detector.detect(det); } catch { return; }
    const now = performance.now() / 1000, found = [];
    for (const d of res.detections) { const cat = d.categories[0], k = KIND(cat.categoryName); if (!k || (k === 'food' && cat.score < 0.55) || (k === 'device' && c.kind !== 'billing') || (!DINING(c.kind) && k !== 'person' && k !== 'device') || (k === 'person' && cat.score < (DINING(c.kind) ? 0.35 : 0.22))) continue; const b = d.boundingBox;
      found.push({ k, name: cat.categoryName, score: cat.score, b: [r[0] + (b.originX / 640) * r[2], r[1] + (b.originY / 360) * r[3], (b.width / 640) * r[2], (b.height / 360) * r[3]], px: [b.originX, b.originY, b.width, b.height] }); }
    track(c, found, now, W / H); think(c, now);
  }
  function track(c, found, now, ar) {
    for (const t of c.tracks) t.hit = false;
    for (const f of found.sort((x, y) => y.score - x.score)) {
      let best = null, bi = 0.25; for (const t of c.tracks) { if (t.hit || t.k !== f.k) continue; const o = iou(t.b, f.b); if (o > bi) { bi = o; best = t; } }
      if (best) { best.b = best.b.map((x, j) => x * 0.45 + f.b[j] * 0.55); best.hits++; best.last = now; best.hit = true; best.name = f.name; best.px = f.px; }
      else c.tracks.push({ id: c.next++, k: f.k, name: f.name, b: f.b, px: f.px, first: now, last: now, hits: 1, hit: true });
    }
    const keep = S.mode === 'wall' ? 4.5 : 1.2; c.tracks = c.tracks.filter(t => now - t.last < keep);
    const people = c.tracks.filter(t => t.k === 'person');
    // Staff stand: a tall box, or a head clearly above the seated guests while the feet stay in view.
    for (const t of people) { const tall = (t.b[3] / t.b[2]) / ar > 1.75, others = people.filter(o => o !== t), above = others.length && t.b[1] < Math.min(...others.map(o => o.b[1])) - 0.08 && t.b[1] + t.b[3] < 0.95 && t.b[3] > 0.5;
      t.role = c.kind === 'kitchen' ? 'Cook' : c.kind === 'counter' || c.kind === 'billing' ? 'Staff' : c.kind === 'outside' ? 'Guest' : tall || above ? 'Staff' : 'Guest'; }
    // Food left on a plate: compare the middle of the plate with its rim.
    if (DINING(c.kind)) for (const t of c.tracks) if (t.k === 'plate' && t.hit) t.left = t.left == null ? leftover(t.px) : t.left * 0.8 + leftover(t.px) * 0.2;
  }
  function leftover([x, y, w, h]) {
    x = Math.max(0, x | 0); y = Math.max(0, y | 0); w = Math.min(640 - x, w | 0); h = Math.min(360 - y, h | 0); if (w < 8 || h < 6) return 0;
    const px = dg.getImageData(x, y, w, h).data; let rim = [0, 0, 0], rn = 0; const inner = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (i + 0.5) / w * 2 - 1, dy = (j + 0.5) / h * 2 - 1, d = dx * dx + dy * dy, o = (j * w + i) * 4;
      if (d > 0.7 && d < 1) { rim[0] += px[o]; rim[1] += px[o + 1]; rim[2] += px[o + 2]; rn++; } else if (d < 0.45) inner.push(o); }
    if (!rn || !inner.length) return 0; rim = rim.map(v => v / rn);
    let food = 0; for (const o of inner) { const a = px[o] - rim[0], b = px[o + 1] - rim[1], q = px[o + 2] - rim[2]; if (a * a + b * b + q * q > 55 * 55) food++; }
    return Math.round((food / inner.length) * 100);
  }
  function think(c, now) {
    const seen = c.tracks.filter(t => t.hits >= 2), cnt = k => seen.filter(t => t.k === k || t.role === k).length;
    c.count = { guests: cnt('Guest'), staff: cnt('Staff') + cnt('Cook'), plates: cnt('plate'), cups: cnt('cup'), food: cnt('food'), tables: cnt('table'), device: cnt('device') };
    const plates = DINING(c.kind) ? seen.filter(t => t.k === 'plate' && t.left != null) : []; c.waste = plates.length ? Math.round(plates.reduce((a, t) => a + t.left, 0) / plates.length) : null;
    const k = c.count, want = c.kind === 'kitchen' || c.kind === 'counter' ? (k.staff || c.motion > 6 ? 'on' : 'off') : c.kind === 'billing' ? (k.staff + k.device || c.motion > 6 ? 'paying' : 'nobill') : c.kind === 'outside' ? (k.guests ? 'outside' : 'quiet')
      : k.guests && k.plates + k.food ? 'eating' : k.guests ? 'waiting' : k.plates + k.cups + k.food && !c.laid ? 'left' : 'free';
    c.staffAt = DINING(c.kind) && k.staff > 0 && k.guests > 0;
    if (want !== c.want) { c.want = want; c.wantAt = now; }
    if (want !== c.stage && now - c.wantAt > (['off', 'nobill', 'quiet'].includes(want) ? 6 : 1.2)) { c.stage = want; event(c, want); }
    if (c.waste != null && now - c.checked > 25) { c.checked = now; wasteCheck(c, plates); }
    const s = c.tile.querySelector('span'), t = say(c); if (s.textContent !== t) s.textContent = t;
  }
  const lab = c => (c.stage === 'on' ? c.on : c.stage === 'off' ? c.off : STAGE[c.stage]);
  const say = c => (!S.ready ? (S.failed ? 'Live' : 'Starting…') : c.kind === 'kitchen' ? (c.stage === 'on' && c.count.staff ? `${lab(c)}, ${n(c.count.staff, 'cook')}` : lab(c)) : c.kind === 'outside' ? n(c.count.guests || 0, 'person') + ' outside' : !DINING(c.kind) ? lab(c) : `${STAGE[c.stage].split('.')[0]}${c.count.guests ? `, ${n(c.count.guests, 'guest')}` : ''}`);
  const line = c => { const k = c.count; if (c.kind === 'kitchen') return c.stage === 'on' ? (k.staff ? `${c.on}  ·  ${n(k.staff, 'cook')} working` : `${c.on}  ·  work going on`) : c.off; if (c.kind === 'outside') return `${n(k.guests || 0, 'person')} outside`; if (!DINING(c.kind)) return lab(c);
    return [STAGE[c.stage], k.guests && n(k.guests, 'guest'), k.plates && n(k.plates, 'plate'), c.staffAt && 'waiter at table', c.waste != null && c.stage !== 'free' && `food left about ${c.waste}%`].filter(Boolean).join('  ·  '); };

  function snap(c, crop) {
    const s = document.createElement('canvas'), v = c.video; if (!v.videoWidth) return '';
    const [x, y, w, h] = crop || [0, 0, 1, 1]; s.width = 320; s.height = Math.round(320 * (h * v.videoHeight) / (w * v.videoWidth)) || 180;
    s.getContext('2d').drawImage(v, x * v.videoWidth, y * v.videoHeight, w * v.videoWidth, h * v.videoHeight, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', 0.72);
  }
  function event(c, stage) {
    const now = performance.now() / 1000; if (now - (c.cool[stage] || -99) < 45) return; c.cool[stage] = now;
    const text = { waiting: `${c.name}: guests are waiting for food`, eating: `${c.name}: food is on the table`, left: `${c.name}: guests left. Plates are still on the table`, free: `${c.name}: table is free`, on: `${c.name}: ${(c.on || '').toLowerCase()}`, off: `${c.name}: ${(c.off || '').toLowerCase()}`, paying: 'Billing counter: customer is paying', nobill: 'Billing counter: no one there', outside: 'Outside seating: guests are outside', quiet: 'Outside seating: no one outside' }[stage];
    const level = stage === 'waiting' || stage === 'left' || (stage === 'off' && c.kind === 'kitchen') ? 'warn' : 'info';
    const e = { cam: c.name, text, level, stage, at: Date.now(), img: snap(c) }; S.photos.unshift(e); S.photos.length = Math.min(S.photos.length, 24); onEvent(e);
    if (S.visible && level === 'warn' && !c.video.paused) clip(text, c);
  }
  function wasteCheck(c, plates) {
    const b = plates.reduce((a, t) => [Math.min(a[0], t.b[0]), Math.min(a[1], t.b[1]), Math.max(a[2], t.b[0] + t.b[2]), Math.max(a[3], t.b[1] + t.b[3])], [1, 1, 0, 0]);
    const pad = 0.04, crop = [Math.max(0, b[0] - pad), Math.max(0, b[1] - pad), Math.min(1, b[2] + pad) - Math.max(0, b[0] - pad), Math.min(1, b[3] + pad) - Math.max(0, b[1] - pad)];
    onEvent({ cam: c.name, kind: 'waste', text: `${c.name}: ${WASTE(c.waste).toLowerCase()} (about ${c.waste}% food left)`, pct: c.waste, plates: plates.length, level: 'info', at: Date.now(), img: snap(c, crop) });
  }

  // One camera feed drawn like CCTV: picture, AI boxes, camera name, date and time, REC.
  const blink = () => Math.floor(Date.now() / 600) % 2 === 0;
  function text(ctx, t, x, y, size, align = 'left', color = '#fff') { ctx.font = `700 ${size}px ui-monospace,"SF Mono",Menlo,Consolas,monospace`; ctx.textAlign = align; ctx.lineWidth = Math.max(2, size / 5); ctx.strokeStyle = '#000'; ctx.strokeText(t, x, y); ctx.fillStyle = color; ctx.fillText(t, x, y); ctx.textAlign = 'left'; }
  function feed(ctx, c, X, Y, W, H, big, recording) {
    const v = c.video; ctx.fillStyle = '#050807'; ctx.fillRect(X, Y, W, H); if (v.videoWidth) ctx.drawImage(v, X, Y, W, H);
    const u = W / 960, now = performance.now() / 1000; ctx.textBaseline = 'top';
    for (const t of c.tracks) { if (t.hits < 2) continue; const [x, y, w, h] = [X + t.b[0] * W, Y + t.b[1] * H, t.b[2] * W, t.b[3] * H], col = COLOR[t.role || t.k];
      ctx.lineWidth = Math.max(1.5, 2.5 * u); ctx.strokeStyle = col;
      if (t.k === 'table') { ctx.setLineDash([8 * u, 6 * u]); ctx.strokeRect(x, y, w, h); ctx.setLineDash([]); continue; }
      ctx.strokeRect(x, y, w, h); if (!big) continue;
      const label = t.k === 'person' ? `${t.role} ${mmss(now - t.first)}` : t.k === 'plate' ? `Plate${t.left != null ? ` ${Math.round(t.left)}% left` : ''}` : t.k === 'cup' ? 'Cup' : t.k === 'device' ? 'Card machine' : `Food: ${t.name}`;
      ctx.font = `600 ${15 * u}px system-ui,sans-serif`; const tw = ctx.measureText(label).width + 12 * u, ty = y > Y + 24 * u ? y - 22 * u : y; ctx.fillStyle = col; ctx.fillRect(x - 1, ty, tw, 22 * u); ctx.fillStyle = '#10201a'; ctx.fillText(label, x + 6 * u, ty + 4 * u); }
    const fs = big ? 22 * u : (small() ? 30 : 24) * u;
    const narrow = !big && small();
    text(ctx, `CAM ${p2(c.i + 1)}  ${c.name.toUpperCase()}`, X + 14 * u, Y + 12 * u, fs);
    if (!narrow) text(ctx, stamp(new Date()), X + W - 14 * u, Y + 12 * u, fs, 'right');
    if (blink() || recording) { ctx.fillStyle = '#ff2d2d'; ctx.beginPath(); ctx.arc(X + 22 * u, Y + 22 * u + fs * 1.3, 7 * u + 1, 0, 7); ctx.fill(); }
    text(ctx, recording ? 'REC  SAVING CLIP' : narrow ? `REC  ${stamp(new Date())}` : 'REC', X + 36 * u, Y + 14 * u + fs * 1.3, fs * 0.8, 'left', recording ? '#ff6b6b' : '#fff');
    if (S.ready) { const l = big ? line(c) : say(c); if (l) { const s = big ? 18 * u : (small() ? 30 : 20) * u; ctx.font = `600 ${s}px system-ui,sans-serif`; const tw = ctx.measureText(l).width + s * 1.2; ctx.fillStyle = '#000000b0'; ctx.fillRect(X + 12 * u, Y + H - s * 2.3, tw, s * 1.7); ctx.fillStyle = c.stage === 'waiting' || c.stage === 'left' || (c.stage === 'off' && c.kind === 'kitchen') ? '#ffd166' : '#fff'; ctx.fillText(l, X + 12 * u + s * 0.6, Y + H - s * 1.95); } }
  }

  // The big view: one camera, or every camera as a CCTV wall sized to fit the screen.
  let lastDraw = 0;
  function draw(force) {
    const t = performance.now(); if (!force && t - lastDraw < (S.mode === 'wall' ? 66 : 33)) return; lastDraw = t;
    if (S.mode === 'one') { const c = cams[S.active]; if (canvas.width !== 960 || canvas.height !== 540) { canvas.width = 960; canvas.height = 540; } S.layout = null; return feed(g, c, 0, 0, 960, 540, true, S.recording === c); }
    const N = cams.length, box = root.getBoundingClientRect(); let best = { cols: 2, s: 0 };
    for (let cols = 2; cols <= 6; cols++) { const rows = Math.ceil(N / cols), s = small() ? (cols === 2 ? 1 : 0) : Math.min(box.width / cols / 16, box.height / rows / 9); if (s > best.s) best = { cols, s }; }
    const cols = best.cols, rows = Math.ceil(N / cols), cw = 480, ch = 270, gap = 4;
    if (canvas.width !== cols * cw || canvas.height !== rows * ch) { canvas.width = cols * cw; canvas.height = rows * ch; root.style.setProperty('--wall', `${cols * 16}/${rows * 9}`); }
    S.layout = { cols, cw, ch }; g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
    cams.forEach((c, i) => feed(g, c, (i % cols) * cw + gap / 2, Math.floor(i / cols) * ch + gap / 2, cw - gap, ch - gap, false, S.recording === c));
  }

  function photo(reason) { draw(true); const c = cams[S.active], e = { cam: S.mode === 'wall' ? 'All cameras' : c.name, text: reason, level: 'info', at: Date.now(), img: canvas.toDataURL('image/jpeg', 0.8), mine: true }; S.photos.unshift(e); onEvent(e); }
  // A clip records one camera on its own canvas, so it is full size whatever is on screen.
  function clip(reason, c = S.mode === 'wall' ? null : cams[S.active], ms = 6000) {
    if (S.recording || typeof MediaRecorder === 'undefined') return false;
    const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) return false;
    const rc = document.createElement('canvas'); if (!rc.captureStream) return false; rc.width = 960; rc.height = 540; const rg = rc.getContext('2d');
    const paint = () => (c ? feed(rg, c, 0, 0, 960, 540, true, c) : rg.drawImage(canvas, 0, 0, 960, 540));
    paint(); const rec = new MediaRecorder(rc.captureStream(15), { mimeType: type, videoBitsPerSecond: 2_000_000 }), parts = [], poster = rc.toDataURL('image/jpeg', 0.7), timer = setInterval(paint, 66);
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    rec.onstop = () => { clearInterval(timer); S.recording = false; const blob = new Blob(parts, { type: type.split(';')[0] }); const k = { url: URL.createObjectURL(blob), ext: type.includes('mp4') ? 'mp4' : 'webm', cam: c ? c.name : 'All cameras', text: reason, at: Date.now(), poster, size: blob.size };
      S.clips.unshift(k); for (const old of S.clips.splice(10)) URL.revokeObjectURL(old.url); onClip(k); };
    S.recording = c || true; rec.start(500); setTimeout(() => rec.state !== 'inactive' && rec.stop(), ms); return true;
  }

  function frame() { if (S.visible) draw(); requestAnimationFrame(frame); }
  requestAnimationFrame(frame); changed();

  return Object.assign(S, {
    select, wall, clip, photo, say: line, short: say,
    show(on) { if (S.visible === on) return; S.visible = on; play(); if (on) { boot(); if (S.ready && S.idle) loop(); } },
  });
}
