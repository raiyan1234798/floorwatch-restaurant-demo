// Restaurant simulation: no DOM, no rendering. Units are metres and simulated seconds.
export const ROOM = { w: 20, d: 14 };
const MIN = 60;
const AISLES = [-3.2, 0.1, 3.4], CORRIDORS = [-5.65, -1.95, 1.75, 5.6];
const PASS = [-3.2, -4.1], BILLING = [7.7, 0.1], DOOR = [8, 7.6];

// cost = ingredient cost per plate, use = stock used per plate
const dish = (name, cat, rate, cost, use) => ({ name, cat, rate, cost, use, on: true });
export const MENU = [
  dish('Samosa, 2 pieces', 'Snacks', 50, 18, { samosa: 2 }), dish('Gobi 65', 'Snacks', 180, 52, { veg: 0.25, oil: 0.06 }), dish('Chicken 65', 'Snacks', 240, 92, { chicken: 0.2, oil: 0.06 }),
  dish('Ghee Roast Dosa', 'Mains', 140, 38, { batter: 0.2, oil: 0.03 }), dish('South Indian Meals', 'Mains', 160, 58, { rice: 0.2, veg: 0.2 }), dish('Chicken Biryani', 'Mains', 260, 104, { rice: 0.18, chicken: 0.2, oil: 0.03 }),
  dish('Paneer Butter Masala', 'Mains', 240, 86, { paneer: 0.15, oil: 0.03 }), dish('Mutton Sukka', 'Mains', 320, 168, { mutton: 0.18, oil: 0.04 }), dish('Kothu Parotta', 'Mains', 170, 48, { flour: 0.2, veg: 0.08, oil: 0.03 }), dish('Butter Naan', 'Mains', 45, 12, { flour: 0.09 }),
  dish('Filter Coffee', 'Drinks', 40, 11, { milk: 0.12 }), dish('Fresh Lime Soda', 'Drinks', 60, 14, {}), dish('Gulab Jamun', 'Drinks', 80, 24, { milk: 0.05, flour: 0.03 }),
];
export const GST = 0.05; // 2.5% CGST + 2.5% SGST

export const STAGE_TEXT = {
  empty: 'Free', arriving: 'Guests walking in', seated: 'Waiting for menu', menu: 'Reading menu', ready: 'Ready to order',
  ordered: 'Cooking', foodready: 'Food is ready', served: 'Eating', wantsbill: 'Wants the bill',
  billed: 'Paid, leaving', dirty: 'Needs cleaning',
};
const TASK_FOR = { seated: 'menu', ready: 'order', foodready: 'serve', wantsbill: 'bill', dirty: 'clean' };

export const clock = t => {
  const m = Math.floor(t / 60) % 1440, h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const mins = s => {
  const m = Math.max(0, Math.floor(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
};

const near = z => AISLES.reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a));
function route(x0, z0, x1, z1) {
  const a = near(z0), b = near(z1);
  if (a === b) return [[x0, a], [x1, a], [x1, z1]];
  const cost = c => Math.abs(x0 - c) + Math.abs(x1 - c);
  const c = CORRIDORS.reduce((p, q) => (cost(q) < cost(p) ? q : p));
  return [[x0, a], [c, a], [c, b], [x1, b], [x1, z1]];
}

export class Sim {
  // Opens on a busy moment whose clock reads exactly `start`
  static open(start) { const probe = new Sim(start); return new Sim(start - (probe.t - start)); }
  constructor(start = 19.75 * 3600, seed = 11) {
    let s = seed;
    this.rnd = () => { s = (s + 0x6d2b79f5) | 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
    this.t = start - 1.5 * 3600; this.began = this.t; this.walk = 0.18; this.menu = MENU; this.bills = []; this.parcels = []; this.sold = {}; this.billNo = 2310;
    this.rules = { idle: 5, menu: 4, food: 20, stay: 75 };
    this.alerts = []; this.orders = []; this.guests = []; this.listeners = [];
    this.stats = { covers: 0, sales: 0, menu: [], serve: [], stay: [] };
    this.seq = 0; this.kot = 1041; this.nextArrival = this.t;
    const seats = [4, 4, 2, 4, 4, 6, 4, 2, 6, 4, 4, 2];
    this.tables = seats.map((n, i) => {
      const x = -7.5 + (i % 4) * 3.7, z = [-1.6, 1.8, 5][Math.floor(i / 4)], depth = n === 2 ? 0.9 : n === 4 ? 1.6 : 2.3;
      const side = i > 7 ? -1 : 1;
      return { id: i + 1, x, z, seats: n, depth, spot: [x, z + side * (depth / 2 + 0.4)], stage: 'empty', times: {}, flags: {}, party: [], pending: null, order: null };
    });
    const mk = (id, name, role, x, z, section = [], slack = 0) => ({ id, name, role, x, z, home: [x, z], h: 0, path: [], section, slack, floor: ['Captain', 'Waiter', 'Cleaner'].includes(role),
      task: null, label: 'Free', state: 'idle', idleSince: this.t, slackUntil: 0, nextSide: this.t + 60, worked: 0, idled: 0, log: [], done: 0, carry: null });
    this.staff = [
      mk('arjun', 'Arjun', 'Captain', 2.6, -4.1, [1, 2, 5], 0.05), mk('meena', 'Meena', 'Captain', 3.5, -4.1, [3, 4, 7], 0.03),
      mk('karthik', 'Karthik', 'Waiter', 4.4, -4.1, [6, 9, 10], 0.3), mk('divya', 'Divya', 'Waiter', 5.3, -4.1, [8, 11, 12], 0.05),
      mk('selvam', 'Selvam', 'Cleaner', 6.3, -4.1, [], 0.05), mk('ravi', 'Ravi', 'Chef', -5.4, -6), mk('latha', 'Latha', 'Chef', -2.2, -6),
      mk('nisha', 'Nisha', 'Billing', 9.45, 0.1)];
    while (this.t < start) this.step(1.5);
    // Open on a typical moment: most of the team busy, one person overdue
    const team = this.staff.filter(p => p.floor); this.skipUntil(() => team.filter(p => p.state === 'working').length >= 4 && team.some(p => p.flag && p.state === 'idle'), 3600);
  }
  on(fn) { this.listeners.push(fn); }
  rand(a, b) { return a + this.rnd() * (b - a); }
  table(id) { return this.tables[id - 1]; }
  person(id) { return this.staff.find(s => s.id === id); }
  waiterOf(t) { return this.staff.find(s => s.section.includes(t.id)); }
  occupied(t) { return t.times.seated && !['empty', 'dirty'].includes(t.stage); }

  emit(kind, level, title, body, ref = {}) {
    const a = { id: ++this.seq, kind, level, title, body, t: this.t, resolved: null, ...ref };
    this.alerts.unshift(a); this.alerts.length = Math.min(this.alerts.length, 60);
    this.listeners.forEach(f => f(a));
  }
  resolve(kind, key, id, how) {
    for (const a of this.alerts) if (a.kind === kind && a[key] === id && !a.resolved) a.resolved = `${how} at ${clock(this.t)}`;
  }

  spawn(id, size) {
    const T = this.table(id); if (T.stage !== 'empty') return false;
    size = Math.min(size || Math.ceil(this.rand(T.seats / 2, T.seats)), T.seats);
    T.stage = 'arriving'; T.times = {}; T.flags = {}; T.order = null; T.addon = null;
    T.party = Array.from({ length: size }, (_, i) => {
      const side = i % 2 ? 1 : -1, rows = T.seats / 2, seat = [T.x + side * 0.92, T.z + (Math.floor(i / 2) - (rows - 1) / 2) * 0.74];
      const x = DOOR[0] + (i % 2) * 0.55, z = DOOR[1] + i * 0.4;
      return { id: ++this.seq, x, z, h: Math.PI, look: Math.floor(this.rnd() * 1e4), seat, side, seated: false, path: [...route(x, z, ...T.spot), seat] };
    });
    this.guests.push(...T.party);
    return true;
  }
  set(T, stage, wait) { T.stage = stage; T.next = wait ? this.t + wait : Infinity; T.pending = TASK_FOR[stage] ? { type: TASK_FOR[stage], created: this.t } : null; }

  plan(type, T) {
    const n = `T${T?.id}`, at = T?.spot;
    return {
      menu: () => [{ go: at, sec: 35, label: `Giving menu at ${n}`, carry: 'menu', end: () => {
        this.set(T, 'menu', this.rand(2.5, 5) * MIN); T.times.menu = this.t; const w = this.t - T.times.seated; this.stats.menu.push(w);
        this.resolve('wait', 'table', T.id, 'Menu given'); } , say: s => ['menu', 'info', `Menu given at ${n}`, `${s.name} gave the menu in ${mins(this.t - T.times.seated)}.`] }],
      order: () => [{ go: at, sec: 80, label: `Taking order at ${n}`, end: s => {
        const pool = this.menu.filter(d => d.on), list = []; for (let i = 0; i < T.party.length * 2; i++) { const d = pool[Math.floor(this.rnd() * pool.length)], x = list.find(q => q.name === d.name); x ? x.qty++ : list.push({ name: d.name, rate: d.rate, qty: 1 }); }
        this.placeOrder(T, list, s.name); },
        say: s => ['order', 'info', `New order for ${n}`, `${s.name} took the order. KOT ${T.order.kot}.`] }],
      serve: () => [{ go: PASS, sec: 12, label: `Getting food for ${n}` }, { go: at, sec: 25, label: `Giving food at ${n}`, carry: 'tray', end: () => {
        this.set(T, 'served', (this.rnd() < 0.14 ? this.rand(48, 62) : this.rand(15, 28)) * MIN); T.times.served = this.t; this.stats.serve.push(this.t - T.times.ordered);
        this.resolve('food', 'table', T.id, 'Served'); },
        say: s => ['served', 'info', `Food given at ${n}`, `${s.name} gave the food in ${mins(T.times.served - T.times.ordered)}.`] }],
      bill: () => [{ go: BILLING, sec: 18, label: `Getting bill for ${n}` }, { go: at, sec: 45, label: `Taking payment at ${n}`, carry: 'menu', end: () => {
        this.closeBill(T); } }],
      clean: () => [{ go: at, sec: 110, label: `Cleaning ${n}`, carry: 'cloth', end: () => { T.stage = 'empty'; T.pending = null; T.times = {}; T.order = null; T.addon = null; T.next = Infinity; } }],
      check: () => [{ go: at, sec: this.rand(30, 70), label: `${['Refilling water', 'Checking on guests'][Math.floor(this.rnd() * 2)]} at ${n}` }],
      prep: () => [{ go: [this.rand(2.4, 6), -4.1], sec: this.rand(60, 130), label: 'Folding napkins' }],
    }[type]();
  }
  give(s, type, T) {
    s.task = { type, T, steps: this.plan(type, T), i: 0, left: 0 }; if (T?.pending?.type === type) T.pending.by = s.id;
    this.resolve('idle', 'staff', s.id, 'Back to work'); s.flag = false; this.startStep(s);
  }
  startStep(s) { const st = s.task.steps[s.task.i]; s.task.left = st.sec; s.path = route(s.x, s.z, ...st.go); s.label = st.label; s.carry = st.carry || null; }
  release(s) { if (s.task?.T?.pending?.by === s.id) s.task.T.pending.by = null; s.task = null; s.carry = null; s.path = route(s.x, s.z, ...s.home); s.idleSince = this.t; s.label = 'Free'; s.nextSide = this.t + this.rand(25, 100); }

  placeOrder(T, list, by) {
    for (const d of list) this.sold[d.name] = (this.sold[d.name] || 0) + d.qty;
    const sum = l => l.reduce((a, d) => a + d.qty * d.rate, 0), kot = ++this.kot;
    if (T.order) { // extra dishes for a table that has already ordered
      for (const d of list) { const x = T.order.items.find(q => q.name === d.name); x ? (x.qty += d.qty) : T.order.items.push({ ...d }); }
      T.order.total = sum(T.order.items); T.addon = { kot, items: list, t: this.t }; return kot;
    }
    T.order = { kot, table: T.id, by, t: this.t, items: list, total: sum(list) }; this.orders.unshift(T.order); this.orders.length = Math.min(this.orders.length, 12);
    if (!T.times.menu) T.times.menu = this.t;
    this.resolve('wait', 'table', T.id, 'Order taken'); this.set(T, 'ordered', this.rand(8, 14) * MIN); T.times.ordered = this.t; return kot;
  }
  bill(table, o, mode, pct = 0) {
    const disc = Math.round(o.total * pct / 100), sub = o.total - disc, tax = Math.round(sub * GST / 2 * 100) / 100, r = this.rnd();
    this.bills.unshift({ no: ++this.billNo, kot: o.kot, table, by: o.by, t: this.t, items: o.items, gross: o.total, disc, sub, tax, total: Math.round(sub + tax * 2), mode: mode || (r < 0.58 ? 'UPI' : r < 0.82 ? 'Cash' : 'Card') });
    this.stats.sales += sub; this.billedAt = this.t; return this.bills[0];
  }
  closeBill(T, mode, pct) { const b = this.bill(`T${T.id}`, T.order, mode, pct); this.set(T, 'billed', 50); T.times.billed = this.t; return b; }
  // Cashier takes the payment at the counter
  payTable(id, mode, pct) { const T = this.table(id); if (!T.order || !['served', 'wantsbill'].includes(T.stage)) return null; for (const s of this.staff) if (s.task?.T === T) this.release(s); return this.closeBill(T, mode, pct); }
  payParcel(list, mode, pct, by) {
    for (const d of list) this.sold[d.name] = (this.sold[d.name] || 0) + d.qty;
    const o = { kot: ++this.kot, by, t: this.t, items: list, total: list.reduce((a, d) => a + d.qty * d.rate, 0) }; this.parcels.push(o); return this.bill('Parcel', o, mode, pct);
  }

  // Actions the dashboard can take
  captainOrder(id, list, by) {
    const T = this.table(id), first = !T.order; if (!this.occupied(T) || T.stage === 'billed') return null;
    if (first) for (const s of this.staff) if (s.task?.T === T && ['menu', 'order'].includes(s.task.type)) this.release(s);
    const kot = this.placeOrder(T, list, by); this.emit('order', 'info', `New order for T${id}`, `${by} took the order. KOT ${kot}.`, { table: id }); return kot;
  }
  markReady(id) { const T = this.table(id); if (T.stage === 'ordered') T.next = this.t; T.addon = null; }
  nudge(id) {
    const s = this.person(id); s.slackUntil = 0; s.nextSide = this.t; s.nudged = this.t;
    for (const a of this.alerts) if (a.kind === 'idle' && a.staff === id && !a.resolved) a.nudged = true;
  }
  setBreak(id, on) { const s = this.person(id); if (on && s.task) this.release(s); s.onBreak = on; s.idleSince = this.t; s.label = on ? 'On a break' : 'Free'; if (on) this.resolve('idle', 'staff', id, 'Break started'); }
  forceIdle(id) { const s = this.person(id); if (s.onBreak) this.setBreak(id, false); if (s.task) this.release(s); [s.x, s.z] = s.home; s.path = []; s.flag = false; s.slackUntil = this.t + 30 * MIN; s.idleSince = this.t - this.rules.idle * MIN + 45; }
  freeTable() {
    let T = this.table(7); if (T.stage !== 'empty') T = this.tables.find(q => q.stage === 'empty' && q.seats > 2) || T;
    if (T.stage !== 'empty') { this.guests = this.guests.filter(g => !T.party.includes(g)); this.staff.forEach(s => s.task?.T === T && this.release(s)); Object.assign(T, { stage: 'empty', party: [], times: {}, flags: {}, pending: null, order: null, next: Infinity }); }
    return T;
  }
  skipUntil(fn, max = 45 * MIN) { for (let k = 0; k < max && !fn(); k += 1.5) this.step(1.5); }

  move(p, dt) {
    let d = this.walk * dt;
    while (d > 0 && p.path.length) {
      const [x, z] = p.path[0], dx = x - p.x, dz = z - p.z, L = Math.hypot(dx, dz);
      if (L > 0.01) p.h = Math.atan2(dx, dz);
      if (L <= d) { p.x = x; p.z = z; p.path.shift(); d -= L; } else { p.x += dx / L * d; p.z += dz / L * d; d = 0; }
    }
    return !p.path.length;
  }
  advance(sec) { while (sec > 0) { const d = Math.min(sec, 1.5); this.step(d); sec -= d; } }

  step(dt) {
    this.t += dt;
    if (this.t > this.nextArrival) {
      const free = this.tables.filter(T => T.stage === 'empty' && !T.held);
      if (free.length) this.spawn(free[Math.floor(this.rnd() * free.length)].id);
      this.nextArrival = this.t + this.rand(170, 440);
    }
    for (const g of this.guests) if (!g.seated && this.move(g, dt)) { if (g.leaving) g.gone = true; else { g.seated = true; g.h = g.side > 0 ? -Math.PI / 2 : Math.PI / 2; } }
    this.guests = this.guests.filter(g => !g.gone);
    for (const T of this.tables) this.stepTable(T);
    this.dispatch();
    for (const s of this.staff) s.floor ? this.stepFloor(s, dt) : this.stepFixed(s, dt);
  }
  stepTable(T) {
    const n = `T${T.id}`, R = this.rules;
    if (T.stage === 'arriving' && T.party.every(g => g.seated)) { T.times.seated = this.t; this.stats.covers += T.party.length; this.set(T, 'seated'); }
    if (this.t >= T.next) {
      T.next = Infinity;
      if (T.stage === 'menu') this.set(T, 'ready');
      else if (T.stage === 'ordered') this.set(T, 'foodready');
      else if (T.stage === 'served') this.set(T, 'wantsbill');
      else if (T.stage === 'billed') {
        this.stats.stay.push(this.t - T.times.seated); this.resolve('stay', 'table', T.id, 'Table left');
        T.party.forEach(g => { g.seated = false; g.leaving = true; g.path = [[g.x, T.spot[1]], ...route(g.x, T.spot[1], ...DOOR)]; });
        T.party = []; this.set(T, 'dirty');
      }
    }
    if (T.addon && this.t - T.addon.t > 8 * MIN) T.addon = null;
    if (!this.occupied(T)) return;
    const once = (k, ok, ...a) => { if (ok && !T.flags[k]) { T.flags[k] = 1; this.emit(k, ...a, { table: T.id }); } };
    once('wait', T.stage === 'seated' && this.t - T.times.seated > R.menu * MIN, 'warn', `${n} did not get the menu`, `Seated ${R.menu} min ago. ${this.waiterOf(T).name} takes care of this table.`);
    once('food', ['ordered', 'foodready'].includes(T.stage) && this.t - T.times.ordered > R.food * MIN, 'warn', `Food is late for ${n}`, `Ordered ${R.food} min ago. Food not given yet.`);
    once('stay', this.t - T.times.seated > R.stay * MIN, 'warn', `${n} is sitting for ${mins(R.stay * MIN)}`, `${T.party.length} guests. ${STAGE_TEXT[T.stage]}.`);
  }
  dispatch() {
    const open = this.tables.filter(T => T.pending && !T.pending.by).sort((a, b) => a.pending.created - b.pending.created);
    for (const T of open) {
      const { type, created } = T.pending, age = this.t - created;
      const can = this.staff.filter(s => s.floor && !s.onBreak && (!s.task || ['check', 'prep'].includes(s.task.type) && T.held) && s.slackUntil < this.t);
      const pick = type === 'clean' ? can.filter(s => s.role === 'Cleaner' || age > 240) : can.filter(s => s.role !== 'Cleaner' && (T.held || age > 120 || (['order', 'bill'].includes(type) ? s.role === 'Captain' : s.section.includes(T.id) || age > 45)));
      pick.sort((a, b) => (b.section.includes(T.id) - a.section.includes(T.id)) || (['order', 'bill'].includes(type) ? a.done - b.done : 0) || Math.hypot(a.x - T.x, a.z - T.z) - Math.hypot(b.x - T.x, b.z - T.z));
      if (pick[0]) this.give(pick[0], type, T);
    }
  }
  track(s, state, dt) {
    s.state = state; if (state === 'working') s.worked += dt; else if (state === 'idle') s.idled += dt;
    const last = s.log[s.log.length - 1];
    if (!last || last.state !== state) { s.log.push({ t: this.t, state }); if (s.log.length > 90) s.log.shift(); }
  }
  stepFloor(s, dt) {
    const there = this.move(s, dt);
    if (s.task) {
      this.track(s, 'working', dt);
      if (!there) return;
      if (s.task.T) s.h = Math.atan2(s.task.steps[s.task.i].go === s.task.T.spot ? s.task.T.x - s.x : 0, s.task.steps[s.task.i].go === s.task.T.spot ? s.task.T.z - s.z : -1);
      if ((s.task.left -= dt) > 0) return;
      const st = s.task.steps[s.task.i]; st.end?.(s); if (st.say) { const [k, l, a, b] = st.say(s); this.emit(k, l, a, b, { table: s.task.T.id, by: s.id }); }
      if (++s.task.i < s.task.steps.length) this.startStep(s);
      else { s.done++; this.release(s); if (this.rnd() < s.slack) s.slackUntil = this.t + this.rand(7, 12) * MIN; }
      return;
    }
    this.track(s, s.onBreak ? 'break' : 'idle', dt);
    if (s.onBreak) return;
    if (there) s.h = 0;
    s.label = s.slackUntil > this.t ? 'Standing, no work' : 'Free';
    const idle = this.t - s.idleSince;
    if (idle > this.rules.idle * MIN && !s.flag) {
      s.flag = true; const w = this.tables.filter(T => T.pending && !T.pending.by).map(T => `T${T.id}`);
      this.emit('idle', 'crit', `${s.name} is not working for ${this.rules.idle} min`, w.length ? `${w.join(', ')} ${w.length > 1 ? 'are' : 'is'} waiting for a waiter.` : 'No table is waiting now.', { staff: s.id });
    }
    if (s.slackUntil < this.t && this.t > s.nextSide) {
      const own = this.tables.filter(T => ['served', 'menu', 'ordered'].includes(T.stage) && (s.section.includes(T.id) || s.role === 'Cleaner' || s.nudged));
      s.nudged = null; own.length && this.rnd() < 0.8 ? this.give(s, 'check', own[Math.floor(this.rnd() * own.length)]) : this.give(s, 'prep');
    }
  }
  stepFixed(s, dt) {
    const cooking = this.tables.filter(T => T.stage === 'ordered').length;
    const busy = s.role === 'Chef' ? cooking > (s.id === 'ravi' ? 0 : 1) : this.t - (this.billedAt || 0) < 4 * MIN || this.staff.some(p => p.task?.type === 'bill');
    s.label = s.role === 'Chef' ? (busy ? `Cooking, ${cooking} order${cooking > 1 ? 's' : ''} open` : 'No orders to cook') : busy ? 'Making bills' : 'At the counter';
    if (busy && s.state !== 'working' || !busy && s.state === 'working') s.idleSince = this.t;
    this.track(s, busy ? 'working' : 'idle', dt);
    if (s.role === 'Chef') { s.x = s.home[0] + (busy ? Math.sin(this.t / 25 + s.home[0]) * 0.7 : 0); s.h = busy && Math.sin(this.t / 60) > -0.3 ? Math.PI : 0; } else s.h = -Math.PI / 2;
  }
}
