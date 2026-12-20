// Three.js view of the simulation: live floor model and the four simulated CCTV feeds.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { ROOM } from './sim.js';

const C = { floor: '#dfe5de', wall: '#f5f7f3', wood: '#a9683c', woodDark: '#7d4a29', chair: '#24533f', steel: '#b9c2bd', waiter: '#e9a713', cleaner: '#3f7fa6', chef: '#ffffff', billing: '#7c4d79', apron: '#1b2a23' };
export const TABLE_COLOR = { free: '#b4beb6', ok: '#1f8a5f', wait: '#e9a713', over: '#c2311d' };
const GUEST = ['#8fa9b8', '#c08f86', '#8d9a6f', '#a894b5', '#c7b08a', '#6f8c93', '#b5a0a0'], SKIN = ['#8a5a3b', '#a8714b', '#74492f', '#bd8a62'], HAIR = ['#1d1714', '#2d211b', '#3b3634'];
export const CAMS = [
  { name: 'Entrance and billing', pos: [4.2, 3.3, -1.2], look: [8.2, 0.5, 4.2] },
  { name: 'Dining, front', pos: [-9.6, 3.4, 6.7], look: [-1.5, 0.2, 1.2] },
  { name: 'Dining, rear', pos: [7.2, 3.4, -4.6], look: [-2.5, 0.1, 1.2] },
  { name: 'Kitchen and pass', pos: [0.9, 3.3, -2.9], look: [-4.3, 0.7, -5.9] },
];

const G = {
  body: new THREE.CapsuleGeometry(0.19, 0.42, 4, 12), head: new THREE.SphereGeometry(0.145, 16, 12), hair: new THREE.SphereGeometry(0.155, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
  leg: new THREE.CapsuleGeometry(0.075, 0.5, 3, 8).translate(0, -0.3, 0), arm: new THREE.CapsuleGeometry(0.055, 0.36, 3, 8).translate(0, -0.2, 0), box: new THREE.BoxGeometry(1, 1, 1),
  hat: new THREE.CylinderGeometry(0.15, 0.12, 0.2, 14), plate: new THREE.CylinderGeometry(0.15, 0.11, 0.03, 18), food: new THREE.SphereGeometry(0.09, 10, 6, 0, 7, 0, 1.5), ring: new THREE.RingGeometry(0.36, 0.47, 36).rotateX(-Math.PI / 2),
};
const mats = {}, mat = (c, r = 0.8) => (mats[c + r] ||= new THREE.MeshStandardMaterial({ color: c, roughness: r }));

function terrazzo() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = C.floor; g.fillRect(0, 0, 512, 512);
  const chips = ['#c3cec5', '#eef2ec', '#b7a58d', '#9fb3a8', '#d1bfa6'];
  for (let i = 0; i < 900; i++) { g.fillStyle = chips[i % 5]; g.globalAlpha = 0.75; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3.4, 1 + Math.random() * 2, Math.random() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 0.5; g.strokeStyle = '#b5c0b7'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(ROOM.w / 2.5, ROOM.d / 2.5); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class FloorScene {
  constructor(canvas, overlay, sim) {
    this.sim = sim; this.canvas = canvas; this.overlay = overlay; this.ctx = overlay.getContext('2d');
    this.mode = 'floor'; this.solo = null; this.people = new Map(); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.75 : 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color('#d3ddd5');
    s.add(new THREE.HemisphereLight('#ffffff', '#b9c8bd', 1.9));
    const sun = new THREE.DirectionalLight('#fff1d8', 2.5); sun.position.set(9, 17, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 13, bottom: -13, near: 1, far: 45 }); s.add(sun);
    this.cam = new THREE.PerspectiveCamera(27, 1, 0.5, 140); this.cctv = CAMS.map(c => { const k = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 60); k.position.set(...c.pos); k.lookAt(...c.look); k.updateMatrixWorld(); return k; });
    this.ctl = new OrbitControls(this.cam, canvas); Object.assign(this.ctl, { enableDamping: true, enablePan: false, minPolarAngle: 0.35, maxPolarAngle: 1.2, minDistance: 9, maxDistance: 80, enableZoom: innerWidth >= 900 });
    this.ctl.addEventListener('start', () => { this.goal = null; });
    this.build(); this.resize(); this.home(true);
    new ResizeObserver(() => { this.resize(); if (!this.moved) this.home(true); }).observe(canvas.parentElement);
  }
  box(w, h, d, x, y, z, m, shadow = true) { const b = new THREE.Mesh(G.box, typeof m === 'string' ? mat(m) : m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; this.scene.add(b); return b; }

  build() {
    const { w, d } = ROOM, s = this.scene;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.13 })); ground.position.y = -0.4; ground.receiveShadow = true; s.add(ground);
    this.box(w + 0.6, 0.38, d + 0.6, 0, -0.2, 0, '#c4cfc6');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: terrazzo(), roughness: 0.65 })); floor.receiveShadow = true; s.add(floor);
    const kf = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.1).rotateX(-Math.PI / 2), mat('#c9d1cd')); kf.position.set(-4.5, 0.006, -5.95); kf.receiveShadow = true; s.add(kf);
    this.box(w + 0.3, 2.6, 0.2, 0, 1.3, -d / 2 - 0.1, C.wall); this.box(0.2, 2.6, d, -w / 2 - 0.1, 1.3, 0, C.wall);
    this.box(w + 0.3, 0.9, 0.04, 0, 0.45, -d / 2 + 0.02, '#2b5f49', false); this.box(0.04, 0.9, d, -w / 2 + 0.02, 0.45, 0, '#2b5f49', false);
    this.box(0.2, 0.35, d, w / 2 + 0.1, 0.17, 0, C.wall); this.box(16.6, 0.35, 0.2, -1.8, 0.17, d / 2 + 0.1, C.wall); this.box(0.7, 0.35, 0.2, 9.75, 0.17, d / 2 + 0.1, C.wall);
    this.tall = [this.box(0.2, 3.6, d, w / 2 + 0.12, 1.8, 0, '#e6ebe5', false), this.box(16.6, 3.6, 0.2, -1.8, 1.8, d / 2 + 0.12, '#e6ebe5', false)]; this.tall.forEach(t => (t.visible = false));
    // entrance
    for (const x of [6.6, 9.4]) this.box(0.14, 2.4, 0.2, x, 1.2, d / 2 + 0.1, C.woodDark); this.box(2.94, 0.16, 0.2, 8, 2.45, d / 2 + 0.1, C.woodDark); this.box(2.2, 0.02, 1.1, 8, 0.012, 6.2, '#8c3a2c', false);
    // kitchen: pass, range, shelf, hood
    this.box(9.6, 0.95, 0.6, -4.2, 0.47, -4.85, C.steel); this.box(9.8, 0.06, 0.75, -4.2, 0.98, -4.85, C.woodDark); this.box(9.4, 0.9, 0.55, -4.5, 0.45, -6.65, '#98a49e');
    this.box(3.4, 0.5, 0.7, -5.4, 2.3, -6.6, C.steel); this.box(0.15, 2.6, 2.1, 1.1, 1.3, -5.95, C.wall);
    for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.22, 18), mat(i % 2 ? '#3a4641' : '#c58a4c', 0.4)); p.position.set(-7.4 + i * 1.1, 1.01, -6.6); p.castShadow = true; s.add(p); }
    this.passFood = Array.from({ length: 6 }, (_, i) => { const g = this.dish(i); g.position.set(-5 + i * 0.75, 1.03, -4.85); s.add(g); return g; });
    // service station, billing counter, plants
    this.box(4.6, 0.9, 0.5, 4.4, 0.45, -5, C.wood); this.box(4.7, 0.05, 0.6, 4.4, 0.92, -5, C.woodDark); for (let i = 0; i < 4; i++) this.box(0.3, 0.14 + i * 0.03, 0.3, 3 + i * 0.8, 1.02, -5, '#f1f3ee');
    this.box(0.65, 1.05, 2.8, 8.7, 0.52, 0.1, C.wood); this.box(0.8, 0.06, 2.95, 8.7, 1.08, 0.1, C.woodDark); this.box(0.06, 0.34, 0.5, 8.75, 1.32, 0.1, '#17231d'); this.box(0.2, 0.06, 0.2, 8.75, 1.14, 0.1, '#17231d');
    for (const [x, z] of [[9.3, -6.2], [-9.3, 6.2], [9.3, 5], [-9.3, -3.3]]) this.plant(x, z);
    for (const [x, z, a] of [[4.2, -6.8, 0.4], [-9.75, 6.7, 2.3], [7.2, -6.8, -0.4], [1.3, -4.95, 0]]) { const c = this.box(0.16, 0.14, 0.34, x, 2.42, z, '#22302a'); c.rotation.set(0.35, a, 0); }
    // chairs (instanced) and tables
    const seats = this.sim.tables.flatMap(T => Array.from({ length: T.seats }, (_, i) => ({ x: T.x + (i % 2 ? 0.95 : -0.95), z: T.z + (Math.floor(i / 2) - (T.seats / 2 - 1) / 2) * 0.74, s: i % 2 ? 1 : -1 })));
    const M = new THREE.Matrix4(), parts = [[0.46, 0.06, 0.48, 0, 0.45], [0.06, 0.5, 0.46, 0.22, 0.72], [0.34, 0.42, 0.36, 0, 0.21]];
    parts.forEach(([a, b, c, ox, y], k) => { const im = new THREE.InstancedMesh(G.box, mat(k === 2 ? C.woodDark : C.chair), seats.length); im.castShadow = im.receiveShadow = true; seats.forEach((q, i) => im.setMatrixAt(i, M.makeScale(a, b, c).setPosition(q.x + ox * q.s, y, q.z))); s.add(im); });
    this.tables = this.sim.tables.map(T => {
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.05, T.depth + 0.85).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TABLE_COLOR.free, transparent: true, opacity: 0.3, depthWrite: false })); pad.position.set(T.x, 0.015, T.z); s.add(pad);
      this.box(1.05, 0.07, T.depth, T.x, 0.76, T.z, C.wood); this.box(0.16, 0.72, Math.max(0.3, T.depth - 0.7), T.x, 0.37, T.z, C.woodDark);
      const pos = Array.from({ length: T.seats }, (_, i) => [T.x + (i % 2 ? 0.3 : -0.3), T.z + (Math.floor(i / 2) - (T.seats / 2 - 1) / 2) * 0.74]);
      const menus = pos.map(([x, z]) => { const m = this.box(0.22, 0.03, 0.3, x, 0.815, z, '#8c2f22'); m.visible = false; return m; });
      const plates = pos.map(([x, z], i) => { const g = this.dish(i + T.id); g.position.set(x, 0.81, z); g.visible = false; s.add(g); return g; });
      return { T, pad, menus, plates };
    });
  }
  dish(i) { const g = new THREE.Group(), p = new THREE.Mesh(G.plate, mat('#ffffff', 0.35)), f = new THREE.Mesh(G.food, mat(['#d58a2b', '#b8472a', '#7f9a3a', '#e3bf6a'][i % 4])); f.position.y = 0.01; p.castShadow = true; g.add(p, f); g.food = f; return g; }
  plant(x, z) {
    const g = new THREE.Group(), pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.5, 18), mat('#b5603c')); pot.position.y = 0.25; pot.castShadow = true; g.add(pot);
    const leaf = new THREE.SphereGeometry(0.5, 10, 8).scale(0.22, 1, 0.07).translate(0, 0.5, 0);
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(leaf, mat(i % 2 ? '#2f7d55' : '#48996c')); l.position.y = 0.45; l.rotation.set(0, i * 2.4, 0); l.rotateX(0.25 + (i % 3) * 0.25); l.castShadow = true; g.add(l); }
    g.position.set(x, 0, z); this.scene.add(g);
  }
  makePerson(p) {
    const g = new THREE.Group(), rig = new THREE.Group(), staff = !!p.role, k = staff ? p.id.charCodeAt(0) + p.id.length : p.look;
    const col = { Waiter: C.waiter, Cleaner: C.cleaner, Chef: C.chef, Billing: C.billing }[p.role] || GUEST[k % GUEST.length];
    const add = (geo, m, x, y, z, par = rig) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    add(G.body, mat(col), 0, 1.05, 0).scale.z = 0.8; add(G.head, mat(SKIN[k % 4], 0.6), 0, 1.6, 0); p.role === 'Chef' ? add(G.hat, mat('#ffffff'), 0, 1.79, 0) : add(G.hair, mat(HAIR[k % 3]), 0, 1.625, -0.015);
    const pants = mat(staff ? '#24302b' : ['#3d4a5c', '#5a5046', '#38433d'][k % 3]);
    g.legs = [-0.1, 0.1].map(x => add(G.leg, pants, x, 0.72, 0)); g.arms = [-0.25, 0.25].map(x => add(G.arm, mat(col), x, 1.3, 0));
    if (staff) {
      add(G.box, mat(C.apron), 0, 0.86, 0.1).scale.set(0.32, 0.4, 0.16);
      g.tray = new THREE.Group(); const t = add(new THREE.CylinderGeometry(0.27, 0.25, 0.03, 20), mat('#4b5751', 0.35), 0, 0, 0, g.tray); t.castShadow = true; for (const x of [-0.11, 0.12]) { const d = this.dish(x > 0 ? 1 : 2); d.scale.setScalar(0.75); d.position.set(x, 0.03, 0); g.tray.add(d); }
      g.tray.position.set(0, 1.15, 0.42); rig.add(g.tray); g.menu = add(G.box, mat('#8c2f22'), 0, 1.15, 0.33); g.menu.scale.set(0.26, 0.34, 0.04); g.cloth = add(G.box, mat('#e8f1f4'), 0.22, 1, 0.36); g.cloth.scale.set(0.16, 0.05, 0.16);
      if (p.floor) { g.halo = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: TABLE_COLOR.ok, transparent: true, opacity: 0.9 })); g.halo.position.y = 0.03; g.add(g.halo); }
    }
    g.add(rig); g.rig = rig; g.position.set(p.x, 0, p.z); g.rotation.y = p.h; this.scene.add(g); return g;
  }

  sync(dt, speed, tableTone) {
    const now = performance.now() / 1000, live = new Set();
    for (const p of [...this.sim.staff, ...this.sim.guests]) {
      live.add(p.id); let g = this.people.get(p.id); if (!g) this.people.set(p.id, (g = this.makePerson(p)));
      g.position.x = p.x; g.position.z = p.z; let a = p.h - g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); g.rotation.y += a * Math.min(1, dt * 9);
      const walk = p.path.length > 0 && speed > 0, sw = walk ? Math.sin(now * 9 * Math.min(speed, 1.6) + g.id) * 0.6 : 0;
      g.rig.position.y = p.seated ? -0.22 : walk ? Math.abs(sw) * 0.05 : 0;
      g.legs.forEach((l, i) => { l.rotation.x = p.seated ? -1.45 : i ? sw : -sw; });
      const hold = p.carry || (p.role === 'Chef' && p.state === 'working'), eat = p.seated ? Math.sin(now * 1.6 + g.id) * 0.18 : 0;
      g.arms.forEach((l, i) => { l.rotation.x = hold ? -1.25 + (p.role === 'Chef' ? Math.sin(now * 5 + i * 2) * 0.2 : 0) : p.seated ? -0.85 + (i ? eat : -eat) : i ? -sw : sw; });
      if (p.role) { g.tray.visible = p.carry === 'tray'; g.menu.visible = p.carry === 'menu'; g.cloth.visible = p.carry === 'cloth'; }
      if (g.halo) { const bad = p.state === 'idle' && p.flag; g.halo.visible = this.mode === 'floor'; g.halo.material.color.set(p.onBreak ? '#6b7a72' : bad ? TABLE_COLOR.over : p.state === 'idle' ? TABLE_COLOR.wait : TABLE_COLOR.ok); g.halo.scale.setScalar(bad && !this.still ? 1.25 + Math.sin(now * 5) * 0.25 : 1); }
    }
    for (const [id, g] of this.people) if (!live.has(id)) { this.scene.remove(g); g.halo?.material.dispose(); this.people.delete(id); }
    for (const { T, pad, menus, plates } of this.tables) {
      pad.material.color.set(TABLE_COLOR[tableTone(T)]); pad.visible = this.mode === 'floor';
      const n = T.party.length || T.seats / 2; menus.forEach((m, i) => (m.visible = i < n && ['menu', 'ready'].includes(T.stage)));
      plates.forEach((p, i) => { p.visible = i < n && ['served', 'wantsbill', 'billed', 'dirty'].includes(T.stage); p.food.visible = T.stage === 'served'; });
    }
    const r = this.sim.tables.filter(T => T.stage === 'foodready').length * 2; this.passFood.forEach((p, i) => (p.visible = i < r));
  }

  resize() { const { clientWidth: w, clientHeight: h } = this.canvas.parentElement; if (!w || !h) return; this.w = w; this.h = h; this.renderer.setSize(w, h, false); const d = Math.min(devicePixelRatio, 2); this.overlay.width = w * d; this.overlay.height = h * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  setMode(m) { this.mode = m; this.tall.forEach(t => (t.visible = m === 'cctv')); this.ctl.enabled = m === 'floor'; this.ctx.clearRect(0, 0, 9999, 9999); this.last = 0; }
  fly(x, z, dist) { const dir = (this.w < this.h ? new THREE.Vector3(0.74, 0.95, 0.14) : new THREE.Vector3(0.42, 0.86, 0.72)).normalize(), to = new THREE.Vector3(x, 0.3, z); this.goal = { t: to, p: to.clone().addScaledVector(dir, dist) }; if (this.still) { this.cam.position.copy(this.goal.p); this.ctl.target.copy(to); this.goal = null; } }
  home(snap) { this.moved = false; const a = (this.w || 1) / (this.h || 1); this.fly(0.2, 0.1, this.w < this.h ? 37 * Math.max(1, 0.94 / a) : 37 * Math.max(1, 1.62 / a)); if (snap && this.goal) { this.cam.position.copy(this.goal.p); this.ctl.target.copy(this.goal.t); this.goal = null; } }
  focus(x, z) { this.moved = true; this.fly(x, z, 17 * Math.max(1, 1.1 / (this.w / this.h))); }
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  feedRects() {
    if (this.solo != null) return [{ i: this.solo, x: 0, y: 0, w: this.w, h: this.h }];
    const cols = this.w < 640 ? 1 : 2, rows = 4 / cols, gap = 4, w = (this.w - gap * (cols - 1)) / cols, h = (this.h - gap * (rows - 1)) / rows;
    return CAMS.map((_, i) => ({ i, x: (i % cols) * (w + gap), y: Math.floor(i / cols) * (h + gap), w, h }));
  }
  render(dt) {
    const r = this.renderer;
    if (this.mode === 'floor') {
      if (this.goal) { const k = 1 - Math.exp(-dt * 3.2); this.cam.position.lerp(this.goal.p, k); this.ctl.target.lerp(this.goal.t, k); if (this.cam.position.distanceTo(this.goal.p) < 0.05) this.goal = null; }
      this.ctl.update(); r.setScissorTest(false); r.setViewport(0, 0, this.w, this.h); r.render(this.scene, this.cam); return;
    }
    const now = performance.now(); if (now - (this.last || 0) < 66) return; this.last = now; // CCTV runs at about 15 fps
    r.setScissorTest(false); r.setViewport(0, 0, this.w, this.h); r.setScissorTest(true); this.ctx.clearRect(0, 0, this.w, this.h);
    for (const f of this.feedRects()) {
      const c = this.cctv[f.i], y = this.h - f.y - f.h; c.aspect = f.w / f.h; c.updateProjectionMatrix();
      r.setViewport(f.x, y, f.w, f.h); r.setScissor(f.x, y, f.w, f.h); r.render(this.scene, c); this.detect(f, c);
    }
  }
  detect(f, cam) {
    const x = this.ctx, v = new THREE.Vector3(); x.save(); x.beginPath(); x.rect(f.x, f.y, f.w, f.h); x.clip(); x.font = '600 12px "Anek Latin", sans-serif'; x.textBaseline = 'middle';
    for (const p of [...this.sim.guests, ...this.sim.staff]) {
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9, ok = true; const top = p.seated ? 1.6 : 1.85, e = cam.matrixWorld.elements;
      for (const X of [-0.32, 0.32]) for (const Y of [p.seated ? 0.4 : 0, top]) { v.set(p.x + e[0] * X, Y, p.z + e[2] * X).project(cam); if (v.z > 1 || v.z < -1) ok = false; const px = f.x + (v.x + 1) / 2 * f.w, py = f.y + (1 - v.y) / 2 * f.h; a = Math.min(a, px); c = Math.max(c, px); b = Math.min(b, py); d = Math.max(d, py); }
      if (!ok || c < f.x + 6 || a > f.x + f.w - 6 || d < f.y + 6 || b > f.y + f.h - 6 || d - b > f.h * 1.3) continue;
      const staff = !!p.role, bad = staff && p.flag && p.state === 'idle', col = !staff ? '#ffffff' : bad ? '#ff6a52' : p.state === 'idle' ? '#ffc93d' : '#5fe0a5';
      x.globalAlpha = staff ? 1 : 0.5; x.strokeStyle = col; x.lineWidth = staff ? 2 : 1; x.strokeRect(a, b, c - a, d - b);
      if (staff && d - b > 46) { const s = `${p.name}, ${p.onBreak ? 'on break' : p.state}`, w = x.measureText(s).width + 10, lx = Math.min(Math.max(a - 1, f.x), f.x + f.w - w), ly = Math.max(b - 18, f.y + 34); x.fillStyle = col; x.fillRect(lx, ly, w, 18); x.fillStyle = '#10201a'; x.fillText(s, lx + 5, ly + 10); }
    }
    x.restore();
  }
}
