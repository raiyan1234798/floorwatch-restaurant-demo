// Three.js view of the simulation: restaurant floor, management floor, whole building and simulated CCTV.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ROOM } from './sim.js';

const C = { wall: '#f3f5f0', green: '#2b5f49', wood: '#9a6037', woodDark: '#5f3a22', steel: '#b9c2bd' };
export const TABLE_COLOR = { free: '#aab5ad', ok: '#1f8a5f', wait: '#e9a713', over: '#c2311d' };
export const CAMS = [
  { name: 'Entrance and billing', pos: [3.4, 3.2, -1.6], look: [8.3, 0.4, 3.6] },
  { name: 'Dining front', pos: [-9.6, 3.2, 6.7], look: [-1.5, 0.2, 1.2] },
  { name: 'Dining back', pos: [7.4, 3.2, -4.4], look: [-2.5, 0.1, 1.2] },
  { name: 'Kitchen', pos: [0.8, 3.2, -2.9], look: [-4.3, 0.7, -5.9] },
];
export const ROOMS = [
  { id: 'owner', name: "Owner's office", view: 'insights', x: 6.6, z: 3.4 }, { id: 'accounts', name: 'Salary and accounts', view: 'payroll', x: -0.5, z: 3.4 }, { id: 'staff', name: 'Staff room', view: 'staff', x: -7.2, z: 3.4 },
  { id: 'store', name: 'Store room', view: 'stock', x: -6.6, z: -3.6 }, { id: 'bills', name: 'Bills to pay', view: 'bills', x: 0.6, z: -3.6 }, { id: 'cctv', name: 'Camera room', view: 'cameras', x: 6.9, z: -3.6 },
];
const CAST = { arjun: 'captain_m', meena: 'captain_f', karthik: 'waiter_m', divya: 'waiter_f', selvam: 'cleaner', ravi: 'chef_m', latha: 'chef_f', nisha: 'billing' }, GUESTS = ['guest_a', 'guest_c', 'guest_b', 'guest_d', 'guest_e'];
// People who work upstairs. They are part of the scene only, not the floor simulation.
const OFFICE = [
  { id: 'owner', cast: 'owner', x: 6.9, z: 2.05, h: 0, pose: 'desk' }, { id: 'priya', cast: 'guest_d', x: -2, z: 2.05, h: 0, pose: 'desk' }, { id: 'suresh', cast: 'guest_b', x: -6.5, z: -3.2, h: Math.PI, pose: 'stock' }, { id: 'guard', cast: 'guest_e', x: 6.9, z: -4.15, h: Math.PI, pose: 'desk' },
];
const G = { box: new THREE.BoxGeometry(1, 1, 1), ring: new THREE.RingGeometry(0.36, 0.47, 40).rotateX(-Math.PI / 2), samosa: new THREE.ConeGeometry(0.06, 0.08, 3), mound: new THREE.SphereGeometry(0.085, 12, 6, 0, 7, 0, 1.5),
  plate: new THREE.LatheGeometry([[0, 0], [0.08, 0], [0.1, 0.012], [0.145, 0.02], [0.15, 0.025], [0.1, 0.02], [0, 0.012]].map(a => new THREE.Vector2(...a)), 24), tray: new THREE.CylinderGeometry(0.24, 0.22, 0.02, 24), hat: new THREE.SphereGeometry(0.13, 16, 12).scale(1, 0.75, 1), band: new THREE.CylinderGeometry(0.098, 0.094, 0.1, 18), cup: new THREE.CylinderGeometry(0.035, 0.028, 0.1, 14) };
const mats = {}, mat = (c, r = 0.75, m = 0) => (mats[c + r + m] ||= new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
const steel = () => mat(C.steel, 0.35, 0.6);

export class FloorScene {
  static async create(canvas, overlay, sim, onProgress) {
    const s = new FloorScene(canvas, overlay, sim), names = [...new Set([...Object.values(CAST), ...GUESTS, 'owner'])]; let done = 0; const total = names.length + 1, tick = v => { onProgress(++done / total); return v; };
    const L = new GLTFLoader(), props = L.loadAsync('models/props.glb').then(tick);
    const cast = await Promise.all(names.map(n => L.loadAsync(`models/people/${n}.glb`).then(g => [n, tick(g.scene)])));
    s.cast = Object.fromEntries(cast); s.props = Object.fromEntries((await props).scene.children.map(c => [c.name, c])); s.build(); s.home(true); s.setMode('floor'); s.ready = true; return s;
  }
  constructor(canvas, overlay, sim) {
    this.sim = sim; this.canvas = canvas; this.overlay = overlay; this.ctx = overlay.getContext('2d'); this.mode = 'floor'; this.solo = null; this.people = new Map(); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.queue = {};
    const small = innerWidth < 800, r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio, small ? 1.6 : 2); r.setPixelRatio(this.ratio); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color('#d3ddd5'); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.5; pm.dispose();
    s.add(new THREE.HemisphereLight('#ffffff', '#c2cbb9', 1));
    const sun = this.sun = new THREE.DirectionalLight('#fff0d6', 2.7); sun.position.set(9, 17, 9); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1536 : 2560); sun.shadow.radius = 4; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 13, bottom: -13, near: 1, far: 45 }); s.add(sun);
    this.ground = new THREE.Group(); this.upper = new THREE.Group(); this.indoor = new THREE.Group(); this.ground.add(this.indoor); s.add(this.ground, this.upper);
    this.cam = new THREE.PerspectiveCamera(27, 1, 0.5, 200); this.cctv = CAMS.map(c => { const k = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 60); k.position.set(...c.pos); k.lookAt(...c.look); k.updateMatrixWorld(); return k; });
    this.ctl = new OrbitControls(this.cam, canvas); Object.assign(this.ctl, { enableDamping: true, enablePan: false, minPolarAngle: 0.3, maxPolarAngle: 1.3, minDistance: 5, maxDistance: 130, enableZoom: innerWidth >= 900 });
    this.ctl.addEventListener('start', () => { this.goal = null; this.moved = true; });
    this.resize(); new ResizeObserver(() => { this.resize(); if (!this.moved) this.home(true); }).observe(canvas.parentElement);
  }
  box(w, h, d, x, y, z, m, g = this.ground, shadow = true) { const b = new THREE.Mesh(G.box, typeof m === 'string' ? mat(m) : m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; g.add(b); return b; }
  mesh(geo, m, x, y, z, g) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; }
  // Props are queued, then drawn as instances so 48 chairs cost one draw call
  put(id, x, y, z, ry = 0, s = 1, g = this.ground) { const q = (this.queue[id + g.id] ||= { id, g, m: [] }), v = Array.isArray(s) ? s : [s, s, s]; q.m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(...v))); }
  flush() {
    const t = new THREE.Matrix4();
    for (const { id, g, m } of Object.values(this.queue)) { const root = this.props[id]; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
      root.traverse(o => { if (!o.isMesh) return; const local = inv.clone().multiply(o.matrixWorld), im = new THREE.InstancedMesh(o.geometry, o.material, m.length); m.forEach((k, i) => im.setMatrixAt(i, t.multiplyMatrices(k, local))); im.castShadow = im.receiveShadow = true; g.add(im); }); }
    this.queue = {};
  }
  floorTex(name, w, d, rep) { const t = new THREE.TextureLoader().load(`models/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / rep, d / rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }); }
  plane(w, d, x, y, z, m, g) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); p.position.set(x, y, z); p.receiveShadow = true; g.add(p); return p; }
  board(w, h, px, draw, x, y, z, ry, g) { const c = document.createElement('canvas'); c.width = px; c.height = px * h / w; draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; }
  shell(g) { const { w, d } = ROOM; this.box(w + 0.6, 0.4, d + 0.6, 0, -0.21, 0, '#b9c4bb', g); this.box(w + 0.3, 2.6, 0.2, 0, 1.3, -d / 2 - 0.1, C.wall, g); this.box(0.2, 2.6, d, -w / 2 - 0.1, 1.3, 0, C.wall, g); this.box(0.2, 0.35, d, w / 2 + 0.1, 0.17, 0, C.wall, g); }

  build() {
    const { w, d } = ROOM, g = this.ground;
    const shade = this.plane(260, 260, 0, -0.42, 0, new THREE.ShadowMaterial({ opacity: 0.13 }), this.scene); shade.receiveShadow = true;
    this.shell(g); this.plane(w, d, 0, 0, 0, this.floorTex('dining', w, d, 2.6), g); this.plane(11.1, 2.1, -4.45, 0.008, -5.95, this.floorTex('kitchen', 11, 2.1, 1.6), g);
    this.box(w + 0.3, 0.95, 0.05, 0, 0.47, -d / 2 + 0.02, C.green, g, false); this.box(0.05, 0.95, d, -w / 2 + 0.02, 0.47, 0, C.green, g, false); this.box(16.6, 0.35, 0.2, -1.8, 0.17, d / 2 + 0.1, C.wall); this.box(0.7, 0.35, 0.2, 9.75, 0.17, d / 2 + 0.1, C.wall);
    // full walls, ceiling, lamps and fans: only the CCTV feeds see these
    const I = this.indoor; this.box(0.2, 3.6, d, w / 2 + 0.12, 1.8, 0, '#e9ece5', I, false); this.box(16.6, 3.6, 0.2, -1.8, 1.8, d / 2 + 0.12, '#e9ece5', I, false); this.box(w, 1, 0.2, 0, 3.1, -d / 2 - 0.1, '#e9ece5', I, false); this.box(0.2, 1, d, -w / 2 - 0.1, 3.1, 0, '#e9ece5', I, false); this.box(3, 1.1, 0.2, 8, 3.05, d / 2 + 0.12, '#e9ece5', I, false); this.box(w, 0.1, d, 0, 3.65, 0, '#f4f4ee', I, false);
    for (const x of [-5.6, -1.9, 1.8, 5.6]) for (const z of [0.1, 3.4]) this.put((x * 10 + z * 10) % 2 ? 'ceiling_fan' : 'hanging_industrial_lamp', x, 3.6, z, 0, 0.9, I);
    for (const x of [6.6, 9.4]) this.box(0.14, 2.4, 0.2, x, 1.2, d / 2 + 0.1, C.woodDark); this.box(2.94, 0.16, 0.2, 8, 2.45, d / 2 + 0.1, C.woodDark); this.box(2.2, 0.02, 1.1, 8, 0.012, 6.2, '#7c3327', g, false);
    // kitchen
    this.box(9.6, 0.9, 0.55, -4.2, 0.45, -4.85, steel()); this.box(9.8, 0.05, 0.75, -4.2, 0.95, -4.85, C.woodDark); this.box(2.6, 0.88, 0.6, -8.4, 0.44, -6.6, steel()); this.box(3.2, 0.88, 0.6, -0.9, 0.44, -6.6, steel());
    for (let i = 0; i < 5; i++) { this.put('electric_stove', -6.75 + i * 0.95, 0, -6.6, 0, [1.8, 1.02, 1]); this.put(i % 2 ? 'brass_pan_01' : 'brass_pot_01', -6.75 + i * 0.95, 0.89, -6.55, i, i % 2 ? 1.5 : 1.25); }
    this.box(5, 0.5, 0.75, -4.85, 2.3, -6.6, steel()); this.box(0.15, 2.6, 2.1, 1.1, 1.3, -5.95, C.wall); this.put('propane_tank', 0.6, 0, -6.1, 0, 1.4); this.put('propane_tank', 0.6, 0, -5.6, 1, 1.4);
    this.put('plastic_crate_02', -8.9, 0.88, -6.6); this.put('plastic_crate_02', -8.2, 0.88, -6.6, 0.3); this.put('wooden_bowl_02', -0.4, 0.88, -6.5, 0, 2); this.put('wooden_bowl_02', -1, 0.88, -6.6, 0, 2); this.put('jug_01', -1.7, 0.88, -6.6);
    this.passFood = Array.from({ length: 6 }, (_, i) => { const p = this.dish(i); p.position.set(-5 + i * 0.75, 0.98, -4.85); g.add(p); return p; });
    // service station with menu board
    this.box(4.6, 0.9, 0.5, 4.4, 0.45, -5, C.wood); this.box(4.7, 0.05, 0.6, 4.4, 0.92, -5, C.woodDark); for (let i = 0; i < 4; i++) { this.put('jug_01', 2.6 + i * 0.35, 0.95, -5, i); for (let k = 0; k < 5; k++) this.mesh(G.plate, mat('#ffffff', 0.3), 4.6 + i * 0.4, 0.95 + k * 0.02, -5, g); }
    this.board(3.2, 1.35, 900, (x, W, H) => { x.fillStyle = '#20302a'; x.fillRect(0, 0, W, H); x.strokeStyle = '#8a5a35'; x.lineWidth = 22; x.strokeRect(0, 0, W, H); x.fillStyle = '#f4e3b5'; x.font = '600 46px "Anek Latin",sans-serif'; x.fillText("Today's menu", 48, 76); x.font = '30px "Anek Latin",sans-serif'; x.fillStyle = '#fff'; this.sim.menu.slice(0, 12).forEach((m, i) => { const c = i % 2 * 420 + 48, y = 130 + Math.floor(i / 2) * 41; x.fillText(m.name.replace(', 2 pieces', ''), c, y); x.fillText('₹' + m.rate, c + 310, y); }); }, 4.4, 1.85, -6.98, 0, g);
    this.put('wall_clock', 7.6, 2, -6.98, 0, 1.6); this.put('korean_fire_extinguisher_01', 1.5, 0, -6.6);
    // billing counter with the till, snack counter with samosas
    this.box(0.65, 1.02, 2.8, 8.7, 0.51, 0.1, C.wood); this.box(0.8, 0.05, 2.95, 8.7, 1.04, 0.1, C.woodDark); this.put('CashRegister_01', 8.7, 1.06, 0.1, Math.PI / 2, 0.85);
    this.box(0.75, 0.85, 1.9, 9.2, 0.42, 3.3, C.green); const glass = new THREE.MeshPhysicalMaterial({ color: '#dff2ee', transparent: true, opacity: 0.22, roughness: 0.05 }); this.box(0.7, 0.5, 1.85, 9.2, 1.1, 3.3, glass, g, false); this.box(0.75, 0.03, 1.9, 9.2, 1.36, 3.3, steel());
    for (let i = 0; i < 44; i++) { const s = this.mesh(G.samosa, mat(i % 3 ? '#c98432' : '#b87022'), 8.98 + (i % 4) * 0.14, 0.9 + (i > 27 ? 0.07 : 0), 2.5 + Math.floor((i % 28) / 4) * 0.25, g); s.rotation.y = i * 1.7; s.scale.setScalar(1.15); }
    for (const [x, z, k] of [[9.4, -6.3, 6], [-9.4, 6.4, 6.5], [9.4, 5.4, 5.5], [-9.4, -3.4, 6]]) this.put('potted_plant_04', x, 0, z, x, k);
    for (const [x, z, a] of [[2.2, -6.7, 0.5], [-9.6, 6.6, 2.4], [7.4, -6.7, -0.4], [0.9, -4.95, -1]]) this.put('security_camera_01', x, 2.25, z, a, 0.9);
    // stairs to the management floor
    for (let i = 0; i < 7; i++) this.box(1.3, 0.2 * (i + 1), 0.3, 8.6, 0.1 * (i + 1), -3.9 - i * 0.3, '#cfd5cd');
    const seat = (T, i) => [T.x + (i % 2 ? 1 : -1) * 0.88, T.z + (Math.floor(i / 2) - (T.seats / 2 - 1) / 2) * 0.74];
    this.tables = this.sim.tables.map(T => {
      const pad = this.plane(3.05, T.depth + 0.85, T.x, 0.014, T.z, new THREE.MeshBasicMaterial({ color: TABLE_COLOR.free, transparent: true, opacity: 0.34, depthWrite: false }), g); pad.receiveShadow = false;
      this.put('dining_table', T.x, 0, T.z, Math.PI / 2, [T.depth / 2.25, 0.87, 0.78]); const n = [...Array(T.seats).keys()]; n.forEach(i => this.put('dining_chair_02', ...[seat(T, i)[0], 0, seat(T, i)[1]], i % 2 ? -Math.PI / 2 : Math.PI / 2, 0.98));
      const pos = n.map(i => [T.x + (i % 2 ? 0.28 : -0.28), seat(T, i)[1]]), menus = pos.map(([x, z]) => { const m = this.box(0.21, 0.012, 0.29, x, 0.765, z, '#7d2b20'); m.visible = false; return m; });
      const plates = pos.map(([x, z], i) => { const p = this.dish(i + T.id); p.position.set(x, 0.758, z); p.visible = false; g.add(p); const c = this.mesh(G.cup, mat('#c9d3cf', 0.25, 0.7), 0, 0.05, 0.22, p); c.castShadow = false; return p; });
      return { T, pad, menus, plates };
    });
    this.buildOffice(); this.flush();
  }
  buildOffice() {
    const u = this.upper, { w, d } = ROOM; this.shell(u); this.plane(w, d, 0, 0, 0, this.floorTex('office', w, d, 3), u); this.plane(7.2, 6.8, -6.4, 0.008, -3.6, this.floorTex('kitchen', 7.2, 6.8, 1.6), u); this.box(20.2, 0.35, 0.2, 0, 0.17, d / 2 + 0.1, C.wall, u);
    const wall = (W, D, x, z) => { this.box(W, 1.15, D, x, 0.57, z, '#eef1ea', u); this.box(W + 0.04, 0.05, D + 0.04, x, 1.17, z, C.green, u); };
    for (const [a, b] of [[-10, -8], [-6.6, -0.6], [0.8, 5.4], [6.8, 10]]) wall(b - a, 0.12, (a + b) / 2, -0.1); for (const x of [-4, 2.9]) { wall(0.12, 4.6, x, 4.7); } for (const x of [-2.8, 3.4]) wall(0.12, 4.8, x, -4.6);
    const desk = (x, z, r, lap = true) => { this.put('metal_office_desk', x, 0, z, r, [0.9, 0.96, 0.9], u); if (lap) this.put('classic_laptop', x + 0.1, 0.76, z, r + Math.PI, 0.62, u); };
    // owner's office
    desk(6.9, 2.8, 0); this.put('modern_arm_chair_01', 6.9, 0, 1.95, 0, 0.95, u); for (const x of [6.2, 7.7]) this.put('dining_chair_02', x, 0, 4.05, Math.PI, 1, u); this.put('sofa_02', 4.1, 0, 5.2, Math.PI / 2, 1, u); this.put('painted_wooden_cabinet', 9.5, 0, 4.6, -Math.PI / 2, 1, u); this.put('potted_plant_04', 9.4, 0, 6.4, 0, 6, u); this.put('potted_plant_04', 3.5, 0, 6.5, 2, 5, u);
    // accounts and payroll
    desk(-2, 2.8, 0); this.put('modern_arm_chair_01', -2, 0, 1.95, 0, 0.95, u); desk(1, 2.8, 0); this.put('modern_arm_chair_01', 1, 0, 1.95, 0.4, 0.95, u); for (const z of [4, 5.2, 6.4]) this.put('painted_wooden_cabinet', -3.65, 0, z, Math.PI / 2, 0.92, u);
    for (const [x, z, a, b, c] of [[6.9, 3.4, 4.2, 3.4, '#24503f'], [-0.5, 2.9, 5, 2.6, '#7c3f36'], [-7.2, 3.7, 3.6, 2.4, '#3d6678']]) this.plane(a, b, x, 0.012, z, mat(c, 0.95), u); this.box(0.75, 0.95, 0.7, 2.35, 0.47, 5.9, mat('#3c4a45', 0.4, 0.5), u); this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 20).rotateZ(Math.PI / 2), steel(), 1.96, 0.55, 5.9, u); this.put('cardboard_box_01', 0.6, 0, 6.4, 0.3, 1, u);
    // staff room: lockers, sofa, attendance terminal
    for (let i = 0; i < 4; i++) { this.box(0.6, 1.8, 0.5, -9.65, 0.9, 1 + i * 0.64, mat(i % 2 ? '#4f7d90' : '#5d8da1', 0.5, 0.3), u).rotation.y = Math.PI / 2; } this.put('sofa_02', -6.6, 0, 6.2, Math.PI, 1, u); this.put('dining_table', -7.2, 0, 3.6, 0, [0.7, 0.87, 0.7], u); for (const [x, r] of [[-8.3, Math.PI / 2], [-6.1, -Math.PI / 2]]) this.put('dining_chair_02', x, 0, 3.6, r, 1, u); this.put('long_life_food', -7.2, 0.76, 3.6, 0, 1, u); this.put('wall_clock', -9.98, 2, 5, Math.PI / 2, 1.8, u);
    // store room
    for (let i = 0; i < 5; i++) { const x = -9.3 + i * 1.35; this.put('Shelf_01', x, 0, -6.95, 0, [1.25, 1, 1.9], u); for (let k = 0; k < 3; k++) this.put(['cardboard_box_01', 'plastic_crate_02', 'long_life_food', 'cardboard_box_01'][(i + k) % 4], x + (k % 2 ? 0.18 : -0.15), [0.12, 0.8, 1.45][k], -6.65, (i + k) % 2 ? 0.1 : Math.PI / 2, 0.85, u); }
    for (const [x, z, r] of [[-9.4, -4.4, 0], [-9.4, -3, 0.1], [-8.4, -4.3, 0]]) this.put('wooden_crate_02', x, 0, z, r, 1, u); this.put('plastic_crate_02', -9.4, 0.45, -4.4, 0, 1, u); for (let i = 0; i < 4; i++) this.put('propane_tank', -3.4, 0, -5.9 + i * 0.5, i, 1.5, u); for (let i = 0; i < 3; i++) this.put('cardboard_box_01', -4.3 - i * 0.5, 0, -1, i, 1.1, u);
    // purchases and bills: receiving table with the samosa delivery
    desk(0.4, -5.9, 0, true); this.put('modern_arm_chair_01', 0.4, 0, -6.6, 0, 0.9, u); this.put('dining_table', 0.4, 0, -2.6, 0, [0.9, 0.87, 0.7], u); for (const x of [-0.2, 0.7]) { this.box(0.7, 0.04, 0.5, x, 0.78, -2.6, steel(), u); for (let i = 0; i < 12; i++) { const s = this.mesh(G.samosa, mat('#c98432'), x - 0.25 + (i % 4) * 0.16, 0.84, -2.75 + Math.floor(i / 4) * 0.15, u); s.rotation.y = i; } } this.put('plastic_crate_02', 2.4, 0, -6.4, 0, 1.2, u); this.put('plastic_crate_02', 2.4, 0.3, -6.4, 0.2, 1.2, u); this.put('cardboard_box_01', -2, 0, -6.3, 0, 1.2, u);
    // camera room
    desk(6.9, -5, Math.PI, false); this.put('modern_arm_chair_01', 6.9, 0, -4.15, Math.PI, 0.95, u); for (let i = 0; i < 4; i++) this.board(1.35, 0.78, 300, (x, W, H) => { x.fillStyle = '#2a3833'; x.fillRect(0, 0, W, H); x.fillStyle = '#6c7c74'; x.fillRect(0, H * 0.45, W, H); for (let k = 0; k < 7; k++) { x.strokeStyle = k % 3 ? '#5fe0a5' : '#ffc93d'; x.lineWidth = 3; x.strokeRect(20 + ((k * 71 + i * 37) % 240), 50 + ((k * 23) % 60), 22, 48); } x.fillStyle = '#fff'; x.font = '18px sans-serif'; x.fillText(CAMS[i].name, 10, 24); }, 6.2 + (i % 2) * 1.42, 1.95 - Math.floor(i / 2) * 0.84, -6.97, 0, u);
    for (const x of [9, 9.6]) this.box(0.55, 1.9, 0.7, x, 0.95, -6.5, mat('#1d2724', 0.5, 0.4), u); for (let i = 0; i < 10; i++) this.box(0.04, 0.03, 0.01, 8.85 + (i % 2) * 0.6, 0.5 + i * 0.13, -6.14, new THREE.MeshBasicMaterial({ color: i % 3 ? '#5fe0a5' : '#e9a713' }), u, false);
    this.crew = OFFICE.map(p => { const g = this.person(this.cast[p.cast], p.id.length); g.position.set(p.x, 0, p.z); g.rotation.y = p.h; u.add(g); return { p, g }; });
  }
  dish(i) { const g = new THREE.Group(); this.mesh(G.plate, mat('#ffffff', 0.3), 0, 0, 0, g); const f = this.mesh(i % 4 === 3 ? G.samosa : G.mound, mat(['#e0c27a', '#b4521f', '#86963a', '#c98432'][i % 4]), 0, i % 4 === 3 ? 0.05 : 0.012, 0, g); g.food = f; return g; }

  // One rigged mesh per person, posed from joint angles so steps always match the distance walked
  person(src, k) {
    const g = new THREE.Group(), rig = clone(src), B = {}; rig.traverse(o => { if (o.isBone) B[o.name] = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; g.skin = o; } });
    const A = {}; for (const [s, q] of [['_l', 1], ['_r', -1]]) { const e = B['lowerarm' + s].position.clone().normalize(), f = B['hand' + s].position.clone().normalize(); A[s] = { drop: -q * (Math.PI / 2 - Math.atan2(-e.y, Math.abs(e.x)) - 0.1), fu: Math.atan2(e.z, Math.hypot(e.x, e.y)), ff: Math.atan2(f.z, Math.hypot(f.x, f.y)), axis: f.clone().setZ(0).cross(new THREE.Vector3(0, 0, 1)).normalize(), q }; }
    g.add(rig); Object.assign(g, { rig, B, A, hip: B.pelvis.position.y, hipX: B.pelvis.position.y, ph: k, k, w: 0, sit: 0 }); return g;
  }
  arm(g, s, fwd, bend, out = 0) { const a = g.A[s]; g.B['upperarm' + s].rotation.set(a.fu - fwd, 0, a.drop + a.q * out); g.B['lowerarm' + s].quaternion.setFromAxisAngle(a.axis, bend + a.fu - a.ff); }
  leg(g, s, fwd, bend) { const q = s === '_l' ? 1 : -1; g.B['thigh' + s].rotation.set(-fwd, 0, -q * 0.05); g.B['calf' + s].rotation.x = bend; g.B['foot' + s].rotation.x = Math.max(-0.5, fwd - bend) * 0.6; }
  pose(g, kind, dist, dt, now) {
    const B = g.B, t = now + g.k * 1.7; g.ph += dist * 4.3; const v = dt > 0 ? dist / dt : 0; g.w += ((v > 0.05 ? 1 : 0) - g.w) * Math.min(1, dt * 8); g.sit += ((kind === 'sit' || kind === 'desk' ? 1 : 0) - g.sit) * Math.min(1, dt * 5);
    const w = g.w, s = g.sit, A = 0.5 * w, l = Math.sin(g.ph), c = Math.cos(g.ph), br = Math.sin(t * 1.3) * 0.012;
    this.leg(g, '_l', A * l + s * 1.5, 0.05 + w * 0.8 * Math.max(0, c) + s * 1.42); this.leg(g, '_r', -A * l + s * 1.5, 0.05 + w * 0.8 * Math.max(0, -c) + s * 1.42);
    g.rig.position.y = -s * (g.hip - 0.53) - w * 0.02 + w * Math.abs(c) * 0.025; B.spine_02.rotation.set(0.02 + br + w * 0.05, w * l * 0.1, 0); B.pelvis.rotation.y = -w * l * 0.08; B.head.rotation.set(0, Math.sin(t * 0.37) * 0.28 * (1 - w), 0); B.neck_01.rotation.x = 0;
    const o = Math.sin(t * 3.1), slow = Math.max(0, Math.sin(t * 0.8));
    if (kind === 'sit') { this.arm(g, '_l', 0.5, 0.95, -0.12); this.arm(g, '_r', 0.5 + slow * 0.35, 0.95 + slow * 1.05, -0.12); B.spine_02.rotation.x = 0.1; B.neck_01.rotation.x = 0.12 * slow; }
    else if (kind === 'desk') { this.arm(g, '_l', 0.6 + o * 0.02, 1.15); this.arm(g, '_r', 0.6 - o * 0.02, 1.15); B.neck_01.rotation.x = 0.15; B.head.rotation.y *= 0.4; }
    else if (kind === 'tray') { this.arm(g, '_l', 0.35, 1.35); this.arm(g, '_r', 0.35, 1.35); }
    else if (kind === 'write') { this.arm(g, '_l', 0.45, 1.5, -0.1); this.arm(g, '_r', 0.5 + o * 0.03, 1.55 + o * 0.05, -0.15); B.neck_01.rotation.x = 0.28; }
    else if (kind === 'phone') { this.arm(g, '_l', 0, 0.12); this.arm(g, '_r', 0.45, 1.85, -0.12); B.neck_01.rotation.x = 0.42; B.head.rotation.y *= 0.15; }
    else if (kind === 'wipe') { this.arm(g, '_l', 0.5, 0.5); this.arm(g, '_r', 0.95 + o * 0.22, 0.5, o * 0.15); B.spine_02.rotation.x = 0.45; }
    else if (kind === 'cook') { this.arm(g, '_l', 0.6, 1); this.arm(g, '_r', 0.7 + o * 0.12, 1.05 + Math.cos(t * 3.1) * 0.18); B.neck_01.rotation.x = 0.25; }
    else if (kind === 'stock') { this.arm(g, '_l', 0.5, 1.5); this.arm(g, '_r', 0.9 + slow * 0.6, 0.6); }
    else { this.arm(g, '_l', -0.55 * w * l, 0.14 + w * 0.3); this.arm(g, '_r', 0.55 * w * l, 0.14 + w * 0.3); }
  }
  makePerson(p) {
    const staff = !!p.role, g = this.person(this.cast[staff ? CAST[p.id] : GUESTS[p.id % 5]], staff ? p.id.length + p.x : p.look % 97); g.scale.setScalar(staff ? 1 : 0.96 + (p.look % 9) / 100);
    if (staff) {
      g.tray = new THREE.Group(); this.mesh(G.tray, mat('#4b5751', 0.35, 0.4), 0, 0, 0, g.tray); for (const x of [-0.1, 0.1]) { const d = this.dish(x > 0 ? 0 : 1); d.scale.setScalar(0.72); d.position.set(x, 0.01, 0); g.tray.add(d); } g.tray.position.set(0, 1.08, 0.4); g.add(g.tray);
      const hold = (bone, w, h, d, c, y, z) => { const m = this.box(w, h, d, 0, y, z, c, g.B[bone]); m.visible = false; return m; }; g.pad = hold('hand_l', 0.13, 0.02, 0.19, '#f5f1e2', -0.04, 0.09); g.phone = hold('hand_r', 0.07, 0.14, 0.012, '#10151a', 0.02, 0.07); g.menu = hold('hand_l', 0.2, 0.28, 0.03, '#7d2b20', 0.02, 0.1); g.cloth = hold('hand_r', 0.16, 0.03, 0.14, '#e8f1f4', -0.08, 0.05);
      if (p.role === 'Chef') { const h = g.B.head, y = new THREE.Box3().setFromObject(g.skin).max.y - 0.07; let hy = 0, b = h; while (b?.isBone) { hy += b.position.y; b = b.parent; } this.mesh(G.band, mat('#ffffff'), 0, y - hy, 0.02, h); this.mesh(G.hat, mat('#ffffff'), 0, y - hy + 0.1, 0.02, h); }
      if (p.floor) { g.halo = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: TABLE_COLOR.ok, transparent: true, opacity: 0.9 })); g.halo.position.y = 0.03; g.add(g.halo); }
    }
    g.position.set(p.x, 0, p.z); g.rotation.y = p.h; this.ground.add(g); return g;
  }
  kindOf(p) {
    if (p.seated) return 'sit'; if (!p.role) return ''; if (p.carry === 'tray') return 'tray'; if (p.role === 'Chef') return p.state === 'working' ? 'cook' : ''; if (p.role === 'Billing') return p.state === 'working' ? 'write' : '';
    if (!p.path.length && p.task) return { order: 'write', bill: 'write', clean: 'wipe', menu: 'tray' }[p.task.type] || ''; return p.state === 'idle' && !p.path.length && p.slackUntil > this.sim.t ? 'phone' : p.carry === 'menu' ? 'write' : '';
  }
  sync(dt, speed, tableTone) {
    const now = performance.now() / 1000;
    if (this.mode === 'office' || this.mode === 'building') for (const { p, g } of this.crew) { if (p.pose === 'stock') { const a = -8.6 + (Math.sin(now * 0.12) + 1) * 2.2, dx = a - g.position.x; g.position.x = a; const go = Math.abs(dx) / Math.max(dt, 0.001) > 0.12; g.rotation.y = go ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI; this.pose(g, go ? '' : 'stock', Math.abs(dx), dt, now); } else this.pose(g, p.pose, 0, dt, now); }
    if (this.mode === 'office') return; const live = new Set();
    for (const p of [...this.sim.staff, ...this.sim.guests]) {
      live.add(p.id); let g = this.people.get(p.id); if (!g) { this.people.set(p.id, (g = this.makePerson(p))); g.sit = p.seated ? 1 : 0; }
      const dist = Math.min(0.6, Math.hypot(p.x - g.position.x, p.z - g.position.z)); g.position.x = p.x; g.position.z = p.z; let a = p.h - g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); g.rotation.y += a * Math.min(1, dt * 7);
      const kind = this.kindOf(p); this.pose(g, kind, dist, speed ? dt : 0, now);
      if (p.role) { g.tray.visible = p.carry === 'tray'; g.menu.visible = p.carry === 'menu'; g.pad.visible = kind === 'write' && p.floor && p.carry !== 'menu'; g.phone.visible = kind === 'phone'; g.cloth.visible = p.carry === 'cloth'; }
      if (g.halo) { const bad = p.state === 'idle' && p.flag; g.halo.visible = this.mode !== 'cctv'; g.halo.material.color.set(p.onBreak ? '#6b7a72' : bad ? TABLE_COLOR.over : p.state === 'idle' ? TABLE_COLOR.wait : TABLE_COLOR.ok); g.halo.scale.setScalar(bad && !this.still ? 1.25 + Math.sin(now * 5) * 0.25 : 1); }
    }
    for (const [id, g] of this.people) if (!live.has(id)) { this.ground.remove(g); g.skin.skeleton.dispose(); g.halo?.material.dispose(); this.people.delete(id); }
    for (const { T, pad, menus, plates } of this.tables) {
      pad.material.color.set(TABLE_COLOR[tableTone(T)]); pad.visible = this.mode !== 'cctv'; const n = T.party.length || T.seats / 2; menus.forEach((m, i) => (m.visible = i < n && ['menu', 'ready'].includes(T.stage)));
      plates.forEach((p, i) => { p.visible = i < n && ['served', 'wantsbill', 'billed', 'dirty'].includes(T.stage); p.food.visible = T.stage === 'served'; });
    }
    const r = this.sim.tables.filter(T => T.stage === 'foodready').length * 2; this.passFood.forEach((p, i) => (p.visible = i < r));
  }

  resize() { const { clientWidth: w, clientHeight: h } = this.canvas.parentElement; if (!w || !h) return; this.w = w; this.h = h; this.renderer.setSize(w, h, false); const d = Math.min(devicePixelRatio, 2); this.overlay.width = w * d; this.overlay.height = h * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  setMode(m) {
    const was = this.mode; this.mode = m; this.ground.visible = m !== 'office'; this.upper.visible = m === 'office' || m === 'building'; this.upper.position.y = m === 'building' ? 8.5 : 0; this.indoor.visible = m === 'cctv'; this.sun.castShadow = m !== 'building';
    this.ctl.enabled = m !== 'cctv'; this.ctx.clearRect(0, 0, 9999, 9999); this.last = 0; if (was !== m && m !== 'cctv') this.home(was === 'cctv');
  }
  fly(x, z, dist, y = 0.3) { const dir = (this.mode === 'building' ? new THREE.Vector3(0.5, 0.55, 0.9) : this.w < this.h ? new THREE.Vector3(0.74, 0.95, 0.14) : new THREE.Vector3(0.34, 0.8, 0.78)).normalize(), to = new THREE.Vector3(x, y, z); this.goal = { t: to, p: to.clone().addScaledVector(dir, dist) }; if (this.still) { this.cam.position.copy(this.goal.p); this.ctl.target.copy(to); this.goal = null; } }
  home(snap) { this.moved = false; const a = (this.w || 1) / (this.h || 1), tall = this.w < this.h, b = this.mode !== 'building' ? 1 : tall ? 1.02 : 1.42; this.fly(0.2, 0.1, (tall && b === 1 ? 37 * Math.max(1, 0.94 / a) : 35.5 * Math.max(1, 1.62 / a)) * b, b > 1 ? 4.6 : 0.3); if (snap && this.goal) { this.cam.position.copy(this.goal.p); this.ctl.target.copy(this.goal.t); this.goal = null; } }
  focus(x, z) { this.moved = true; this.fly(x, z, 13 * Math.max(1, 1.1 / (this.w / this.h))); }
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  feedRects() {
    if (this.solo != null) return [{ i: this.solo, x: 0, y: 0, w: this.w, h: this.h }];
    const cols = this.w < 640 ? 1 : 2, rows = 4 / cols, gap = 4, w = (this.w - gap * (cols - 1)) / cols, h = (this.h - gap * (rows - 1)) / rows;
    return CAMS.map((_, i) => ({ i, x: (i % cols) * (w + gap), y: Math.floor(i / cols) * (h + gap), w, h }));
  }
  // Slower devices drop resolution first, then shadows
  govern(dt) { this.slow = (this.slow || 0) * 0.97 + (dt > 0.034 ? 0.03 : 0); if (this.slow > 0.6 && performance.now() > (this.hold || 0)) { this.hold = performance.now() + 3000; this.slow = 0; if (this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.35); this.renderer.setPixelRatio(this.ratio); this.resize(); } else if (this.renderer.shadowMap.autoUpdate) { this.sun.shadow.mapSize.setScalar(1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.renderer.shadowMap.autoUpdate = false; this.skip = 0; } } if (!this.renderer.shadowMap.autoUpdate && !((this.skip = (this.skip + 1) % 3))) this.renderer.shadowMap.needsUpdate = true; }
  render(dt) {
    const r = this.renderer; this.govern(dt);
    if (this.mode !== 'cctv') {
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
    const x = this.ctx, v = new THREE.Vector3(), e = cam.matrixWorld.elements; x.save(); x.beginPath(); x.rect(f.x, f.y, f.w, f.h); x.clip(); x.font = '600 12px "Anek Latin", sans-serif'; x.textBaseline = 'middle';
    for (const p of [...this.sim.guests, ...this.sim.staff]) {
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9, ok = true; const top = p.seated ? 1.36 : 1.8;
      for (const X of [-0.32, 0.32]) for (const Y of [p.seated ? 0.35 : 0, top]) { v.set(p.x + e[0] * X, Y, p.z + e[2] * X).project(cam); if (v.z > 1 || v.z < -1) ok = false; const px = f.x + (v.x + 1) / 2 * f.w, py = f.y + (1 - v.y) / 2 * f.h; a = Math.min(a, px); c = Math.max(c, px); b = Math.min(b, py); d = Math.max(d, py); }
      if (!ok || c < f.x + 6 || a > f.x + f.w - 6 || d < f.y + 6 || b > f.y + f.h - 6 || d - b > f.h * 1.3) continue;
      const staff = !!p.role, bad = staff && p.flag && p.state === 'idle', col = !staff ? '#ffffff' : bad ? '#ff6a52' : p.state === 'idle' ? '#ffc93d' : '#5fe0a5';
      x.globalAlpha = staff ? 1 : 0.5; x.strokeStyle = col; x.lineWidth = staff ? 2 : 1; x.strokeRect(a, b, c - a, d - b);
      if (staff && d - b > 46) { const s = `${p.name}, ${p.onBreak ? 'on break' : p.state === 'idle' ? 'not working' : p.state}`, w = x.measureText(s).width + 10, lx = Math.min(Math.max(a - 1, f.x), f.x + f.w - w), ly = Math.max(b - 18, f.y + 34); x.fillStyle = col; x.fillRect(lx, ly, w, 18); x.fillStyle = '#10201a'; x.fillText(s, lx + 5, ly + 10); }
    }
    x.restore();
  }
}
