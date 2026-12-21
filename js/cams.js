// Live camera check. Real clips play like CCTV. An object detector
// (EfficientDet-Lite2, COCO classes, MediaPipe) runs in the browser on the
// camera you are watching. It finds guests, staff, plates, cups and food,
// works out each table's stage and estimates food left on plates. It saves
// short video clips and photos of what it sees.

export const CAMS = [
  { id: 'hall', name: 'Dining hall', src: 'hall', kind: 'hall', roi: [0.3, 0.05, 0.45, 0.6] },
  { id: 't4', name: 'Table 4', src: 'table4', kind: 'table' },
  { id: 't7', name: 'Table 7', src: 'table7', kind: 'table' },
  { id: 't9', name: 'Table 9', src: 'table9', kind: 'table' },
  { id: 'kitchen', name: 'Kitchen', src: 'kitchen', kind: 'kitchen' },
  { id: 'counter', name: 'Food counter', src: 'counter', kind: 'counter' },
];

const FOOD = new Set(['pizza', 'sandwich', 'cake', 'hot dog', 'donut', 'broccoli', 'carrot', 'banana', 'apple', 'orange']);
const KIND = c => (c === 'person' ? 'person' : c === 'dining table' ? 'table' : c === 'bowl' ? 'plate' : c === 'cup' || c === 'wine glass' ? 'cup' : FOOD.has(c) ? 'food' : null);
const COLOR = { Guest: '#3ddc97', Staff: '#ffc233', Cook: '#ffc233', plate: '#ffffff', cup: '#bfe3ff', food: '#ff8a3d', table: '#8fb5ff' };
export const STAGE = { free: 'Free', waiting: 'Waiting for food', eating: 'Eating', left: 'Plates left. Clean the table', cooking: 'Cooking', idle: 'No one working', carrying: 'Food going to a table', empty: 'No one at the counter' };
export const WASTE = p => (p == null ? '' : p >= 55 ? 'Plate is still full' : p >= 25 ? 'Half eaten' : p >= 8 ? 'A little left' : 'Clean plate');

const iou = (a, b) => { const x = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])), y = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])), i = x * y; return i / (a[2] * a[3] + b[2] * b[3] - i || 1); };
const n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`;
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createCams(root, { onEvent = () => {}, onClip = () => {} } = {}) {
  const canvas = root.querySelector('#cam'), g = canvas.getContext('2d'), note = root.querySelector('#camnote'), strip = document.querySelector('#camstrip');
  const det = document.createElement('canvas'); det.width = 640; det.height = 360; const dg = det.getContext('2d', { willReadFrequently: true });
  const small = () => innerWidth < 900;
  const cams = CAMS.map((c, i) => ({ ...c, i, tracks: [], next: 1, count: {}, stage: c.kind === 'kitchen' ? 'cooking' : c.kind === 'counter' ? 'empty' : 'free', want: null, wantAt: 0, since: 0, waste: null, staffAt: false, checked: 0, cool: {} }));
  const S = { cams, active: 0, visible: false, ready: false, failed: false, detector: null, clips: [], photos: [], recording: false, t: 0, fps: 0 };

  // Camera tiles under the big view. Each tile holds the real <video> element.
  strip.innerHTML = cams.map(c => `<button class="camtile" data-cam="${c.i}"><video muted loop playsinline preload="auto" poster="clips/${c.src}.jpg" src="clips/${c.src}.mp4"></video><b>${c.name}</b><span></span></button>`).join('') + '<button class="camtile add" id="camdevice"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 6h11v9H3zM14 9l5-3v9l-5-3"/></svg><b>Use my camera</b><span>Try it live</span></button>';
  cams.forEach(c => { c.video = strip.querySelector(`[data-cam="${c.i}"] video`); c.tile = c.video.parentElement; });
  strip.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'camdevice') return useDevice(); select(+b.dataset.cam); });
  root.querySelector('#camclip').addEventListener('click', () => clip('Saved by you'));
  root.querySelector('#camphoto').addEventListener('click', () => photo('Saved by you'));

  function select(i) { S.active = i; play(); paintTiles(); draw(); }
  function play() { for (const c of cams) { const on = S.visible && (c.i === S.active || !small()); if (on && c.video.paused) c.video.play().catch(() => {}); else if (!on && !c.video.paused) c.video.pause(); } }
  function paintTiles() { for (const c of cams) { c.tile.toggleAttribute('aria-current', c.i === S.active); const t = say(c); const s = c.tile.querySelector('span'); if (s.textContent !== t) s.textContent = t; } }

  async function useDevice() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1280 }, audio: false });
      let c = cams.find(x => x.id === 'device');
      if (!c) { const b = document.createElement('button'); b.className = 'camtile'; b.dataset.cam = cams.length; b.innerHTML = '<video muted playsinline></video><b>My camera</b><span></span>'; strip.insertBefore(b, strip.querySelector('#camdevice'));
        c = { id: 'device', name: 'My camera', kind: 'table', i: cams.length, tracks: [], next: 1, count: {}, stage: 'free', cool: {}, since: 0, checked: 0, video: b.querySelector('video'), tile: b }; cams.push(c); }
      c.video.srcObject = stream; await c.video.play(); select(c.i); boot();
    } catch { say2('The camera is blocked. Allow the camera in the browser and try again.'); }
  }
  function say2(t) { note.textContent = t; note.hidden = false; setTimeout(() => { if (S.ready) note.hidden = true; }, 5000); }

  async function boot() {
    if (S.detector || S.loading) return; S.loading = true; note.hidden = false; note.textContent = 'Starting the camera check…';
    try {
      const { FilesetResolver, ObjectDetector } = await import('../vendor/mediapipe/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe/wasm', import.meta.url).href);
      for (const delegate of ['GPU', 'CPU']) {
        try { S.detector = await ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: new URL('../vendor/mediapipe/efficientdet_lite2.tflite', import.meta.url).href, delegate }, scoreThreshold: 0.3, maxResults: 30, runningMode: 'IMAGE' }); break; } catch (e) { if (delegate === 'CPU') throw e; }
      }
      S.ready = true; note.hidden = true; loop();
    } catch (e) { console.error('Camera check unavailable:', e); S.failed = true; note.textContent = 'The camera check cannot start on this device. You can still watch the cameras.'; }
  }

  // Detection: the camera on screen often, the others in turn.
  let turn = 0;
  async function loop() {
    if (!S.visible) { S.idle = true; return; } S.idle = false;
    const a = performance.now();
    detect(cams[S.active]);
    if (++turn % 4 === 0) { const o = cams[(S.active + 1 + (turn / 4) % (cams.length - 1)) % cams.length]; if (o !== cams[S.active]) detect(o); }
    const dt = performance.now() - a; S.fps = Math.round(1000 / Math.max(dt + 40, 2 * dt)); setTimeout(loop, Math.max(40, 2 * dt));
  }
  function detect(c) {
    const v = c.video; if (v.readyState < 2 || !v.videoWidth) return;
    const W = v.videoWidth, H = v.videoHeight, r = c.roi || [0, 0, 1, 1];
    dg.drawImage(v, r[0] * W, r[1] * H, r[2] * W, r[3] * H, 0, 0, 640, 360);
    let res; try { res = S.detector.detect(det); } catch { return; }
    const now = performance.now() / 1000, found = [];
    for (const d of res.detections) { const cat = d.categories[0], k = KIND(cat.categoryName); if (!k || (k === 'food' && cat.score < 0.55) || (k === 'person' && cat.score < 0.35)) continue; const b = d.boundingBox;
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
    c.tracks = c.tracks.filter(t => now - t.last < 1.2);
    const people = c.tracks.filter(t => t.k === 'person');
    // Staff stand: a tall box, or a head clearly above the seated guests while the feet stay in view.
    for (const t of people) { const tall = (t.b[3] / t.b[2]) / ar > 1.75, others = people.filter(o => o !== t), above = others.length && t.b[1] < Math.min(...others.map(o => o.b[1])) - 0.08 && t.b[1] + t.b[3] < 0.95 && t.b[3] > 0.5;
      t.role = c.kind === 'kitchen' ? 'Cook' : c.kind === 'counter' ? 'Staff' : tall || above ? 'Staff' : 'Guest'; }
    // Food left on a plate: compare the middle of the plate with its rim.
    for (const t of c.tracks) if (t.k === 'plate' && t.hit) t.left = t.left == null ? leftover(t.px) : t.left * 0.8 + leftover(t.px) * 0.2;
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
    const seen = c.tracks.filter(t => t.hits >= 2), n = k => seen.filter(t => t.k === k || t.role === k).length;
    c.count = { guests: n('Guest'), staff: n('Staff') + n('Cook'), plates: n('plate'), cups: n('cup'), food: n('food'), tables: n('table') };
    const plates = c.kind === 'table' || c.kind === 'hall' ? seen.filter(t => t.k === 'plate' && t.left != null) : []; c.waste = plates.length ? Math.round(plates.reduce((a, t) => a + t.left, 0) / plates.length) : null;
    const k = c.count, want = c.kind === 'kitchen' ? (k.staff ? 'cooking' : 'idle') : c.kind === 'counter' ? (k.staff ? 'carrying' : 'empty')
      : k.guests && k.plates + k.food ? 'eating' : k.guests ? 'waiting' : k.plates + k.cups + k.food ? 'left' : 'free';
    c.staffAt = c.kind !== 'kitchen' && c.kind !== 'counter' && k.staff > 0 && k.guests > 0;
    if (want !== c.want) { c.want = want; c.wantAt = now; }
    if (want !== c.stage && now - c.wantAt > 1.2) { const was = c.stage; c.stage = want; c.since = now; if (was) event(c, want); }
    if (c.waste != null && (c.kind === 'table' || c.kind === 'hall') && now - c.checked > 25) { c.checked = now; wasteCheck(c, plates); }
    if (c.i === S.active) paintTiles(); else { const s = c.tile.querySelector('span'), t = say(c); if (s.textContent !== t) s.textContent = t; }
  }
  const say = c => (!S.ready ? (S.failed ? '' : 'Starting…') : c.kind === 'kitchen' ? n(c.count.staff || 0, 'cook') : c.kind === 'counter' ? STAGE[c.stage] : `${STAGE[c.stage].split('.')[0]}${c.count.guests ? `, ${n(c.count.guests, 'guest')}` : ''}`);

  function snap(c, crop) {
    const s = document.createElement('canvas'), v = c.video; if (!v.videoWidth) return '';
    const [x, y, w, h] = crop || c.roi || [0, 0, 1, 1]; s.width = 320; s.height = Math.round(320 * (h * v.videoHeight) / (w * v.videoWidth)) || 180;
    s.getContext('2d').drawImage(v, x * v.videoWidth, y * v.videoHeight, w * v.videoWidth, h * v.videoHeight, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', 0.72);
  }
  function event(c, stage) {
    const key = stage, now = performance.now() / 1000; if (now - (c.cool[key] || -99) < 45) return; c.cool[key] = now;
    const text = { waiting: `${c.name}: guests are waiting for food`, eating: `${c.name}: food is on the table`, left: `${c.name}: guests left. Plates are still on the table`, free: `${c.name}: table is free`, idle: 'Kitchen: no cook seen', cooking: 'Kitchen: cooks are working', carrying: 'Food counter: food is going to a table', empty: 'Food counter: no one there' }[stage];
    const level = stage === 'waiting' || stage === 'left' || stage === 'idle' ? 'warn' : 'info';
    const e = { cam: c.name, text, level, stage, at: Date.now(), img: snap(c) }; S.photos.unshift(e); S.photos.length = Math.min(S.photos.length, 24); onEvent(e);
    if (c.i === S.active && S.visible && level === 'warn') clip(text);
  }
  function wasteCheck(c, plates) {
    const b = plates.reduce((a, t) => [Math.min(a[0], t.b[0]), Math.min(a[1], t.b[1]), Math.max(a[2], t.b[0] + t.b[2]), Math.max(a[3], t.b[1] + t.b[3])], [1, 1, 0, 0]);
    const pad = 0.04, crop = [Math.max(0, b[0] - pad), Math.max(0, b[1] - pad), Math.min(1, b[2] + pad) - Math.max(0, b[0] - pad), Math.min(1, b[3] + pad) - Math.max(0, b[1] - pad)];
    onEvent({ cam: c.name, kind: 'waste', text: `${c.name}: ${WASTE(c.waste).toLowerCase()} (about ${c.waste}% food left)`, pct: c.waste, plates: plates.length, level: 'info', at: Date.now(), img: snap(c, crop) });
  }

  // The big view: video plus boxes, drawn into one canvas so clips include the boxes.
  function draw() {
    const c = cams[S.active], v = c.video; if (!v.videoWidth) return;
    if (canvas.width !== v.videoWidth) { canvas.width = v.videoWidth; canvas.height = v.videoHeight; }
    const W = canvas.width, H = canvas.height, u = W / 960; g.drawImage(v, 0, 0, W, H);
    g.lineWidth = 2.5 * u; g.font = `600 ${15 * u}px system-ui,sans-serif`; g.textBaseline = 'top';
    const now = performance.now() / 1000;
    for (const t of c.tracks) { if (t.hits < 2) continue; const [x, y, w, h] = [t.b[0] * W, t.b[1] * H, t.b[2] * W, t.b[3] * H], col = COLOR[t.role || t.k];
      if (t.k === 'table') { g.setLineDash([8 * u, 6 * u]); g.strokeStyle = col; g.strokeRect(x, y, w, h); g.setLineDash([]); continue; }
      g.strokeStyle = col; g.strokeRect(x, y, w, h);
      const label = t.k === 'person' ? `${t.role} ${mmss(now - t.first)}` : t.k === 'plate' ? `Plate${t.left != null && (c.kind === 'table' || c.kind === 'hall') ? ` ${Math.round(t.left)}% left` : ''}` : t.k === 'cup' ? 'Cup' : `Food: ${t.name}`;
      const tw = g.measureText(label).width + 12 * u, ty = y > 24 * u ? y - 22 * u : y; g.fillStyle = col; g.fillRect(x - 1, ty, tw, 22 * u); g.fillStyle = '#10201a'; g.fillText(label, x + 6 * u, ty + 4 * u); }
    if (c.roi && S.ready) { g.strokeStyle = '#ffffff55'; g.lineWidth = 1.5 * u; g.setLineDash([4 * u, 6 * u]); g.strokeRect(c.roi[0] * W, c.roi[1] * H, c.roi[2] * W, c.roi[3] * H); g.setLineDash([]); }
    // Top bar: camera, time. Bottom bar: what the camera sees.
    g.fillStyle = '#000000a0'; g.fillRect(0, 0, W, 34 * u); g.fillStyle = '#fff'; g.font = `600 ${16 * u}px system-ui,sans-serif`; g.fillText(`CAM ${c.i + 1}  ${c.name.toUpperCase()}`, 12 * u, 9 * u);
    const ts = new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit' }); g.textAlign = 'right'; g.fillText(ts, W - 12 * u, 9 * u); g.textAlign = 'left';
    if (S.recording) { g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(W / 2 - 30 * u, 17 * u, 6 * u, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText('REC', W / 2 - 18 * u, 9 * u); }
    if (S.ready) { const line = say3(c); g.font = `600 ${18 * u}px system-ui,sans-serif`; const tw = g.measureText(line).width + 24 * u; g.fillStyle = '#000000b0'; g.fillRect(12 * u, H - 46 * u, tw, 34 * u); g.fillStyle = '#fff'; g.fillText(line, 24 * u, H - 38 * u); }
  }
  const say3 = c => { const k = c.count; if (c.kind === 'kitchen') return `${n(k.staff || 0, 'cook')} working`; if (c.kind === 'counter') return STAGE[c.stage];
    return [STAGE[c.stage], k.guests && n(k.guests, 'guest'), k.plates && n(k.plates, 'plate'), c.staffAt && 'waiter at table', c.waste != null && c.stage !== 'free' && `food left about ${c.waste}%`].filter(Boolean).join('  ·  '); };

  function photo(reason) { const c = cams[S.active]; draw(); const e = { cam: c.name, text: reason, level: 'info', at: Date.now(), img: canvas.toDataURL('image/jpeg', 0.8), mine: true }; S.photos.unshift(e); onEvent(e); }
  function clip(reason, ms = 6000) {
    if (S.recording || !canvas.captureStream || typeof MediaRecorder === 'undefined') return false;
    const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) return false;
    const c = cams[S.active], rec = new MediaRecorder(canvas.captureStream(24), { mimeType: type, videoBitsPerSecond: 2_500_000 }), parts = [], poster = canvas.toDataURL('image/jpeg', 0.7);
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    rec.onstop = () => { S.recording = false; const blob = new Blob(parts, { type: type.split(';')[0] }); const k = { url: URL.createObjectURL(blob), ext: type.includes('mp4') ? 'mp4' : 'webm', cam: c.name, text: reason, at: Date.now(), poster, size: blob.size };
      S.clips.unshift(k); for (const old of S.clips.splice(10)) URL.revokeObjectURL(old.url); onClip(k); };
    S.recording = true; rec.start(500); setTimeout(() => rec.state !== 'inactive' && rec.stop(), ms); return true;
  }

  function frame() { if (S.visible) draw(); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);

  return Object.assign(S, {
    select, clip, photo, say: say3,
    show(on) { if (S.visible === on) return; S.visible = on; play(); if (on) { boot(); if (S.ready && S.idle) loop(); } },
  });
}
