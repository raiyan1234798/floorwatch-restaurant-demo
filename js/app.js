// Dashboard: views, roles, notifications and the guided demo.
import { Sim, STAGE_TEXT, MENU, clock, mins } from './sim.js';
import { createCams, WASTE } from './cams.js';
import { createOffice, rs } from './office.js';

const $ = s => document.querySelector(s);
// The clock starts at the real time of day. Outside 11 AM to 10:45 PM it opens on an evening service instead.
const D = new Date(), secs = D.getHours() * 3600 + D.getMinutes() * 60 + D.getSeconds(), sim = Sim.open(secs > 39600 && secs < 81900 ? secs : 19.75 * 3600);
const ICON = {
  waste: '<path d="M5 6h12l-1 13H6zM8 6V3h6v3M3 6h16M9 10v6M13 10v6"/>',
  all: '<path d="M3 3h6v6H3zM13 3h6v6h-6zM3 13h6v6H3zM13 13h6v6h-6z"/>',
  today: '<path d="M3 10.500 11 3l8 7.500V19h-5.500v-5h-5v5H3z"/>',
  live: '<path d="M3 4h6v7H3zM13 4h6v4h-6zM13 12h6v6h-6zM3 15h6v3H3z"/>', cameras: '<path d="M3 6h11v9H3zM14 9l5-3v9l-5-3"/>', tables: '<circle cx="11" cy="11" r="8"/><path d="M11 6v5l3.5 2"/>',
  staff: '<circle cx="8" cy="7" r="3"/><path d="M2.5 18c0-3.500 2.500-5.500 5.500-5.500s5.500 2 5.500 5.500M14 4.500a3 3 0 0 1 0 5M16 13c2 .6 3.500 2.400 3.500 5"/>', alerts: '<path d="M5 15V10a6 6 0 0 1 12 0v5l2 2H3zM9 20h4"/>',
  captain: '<path d="M5 3h12v17H5zM8 8h6M8 12h6M8 16h3"/>', kitchen: '<path d="M6 13a4 4 0 1 1 1-7.8 4.500 4.500 0 0 1 8 0A4 4 0 1 1 16 13v6H6zM6 16h10"/>', billing: '<path d="M5 2.500v17l2.500-1.500 2 1.500 2-1.500 2 1.500 2.500-1.500v-14zM8 8h6M8 12h6"/>', bookings: '<path d="M3 5h16v14H3zM3 10h16M7 3v4M15 3v4"/>',
  menu: '<path d="M11 6C9 4 6 4 3 4v13c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM11 6v13"/>', stock: '<path d="m11 2.500 8 4v9l-8 4-8-4v-9zM3 6.500l8 4 8-4M11 10.500v9"/>', bills: '<path d="M3 6h16v11H3zM3 10h16M6 14h4"/>', payroll: '<circle cx="11" cy="7" r="3.500"/><path d="M4 19c0-4 3-6 7-6s7 2 7 6"/>', accounts: '<path d="M3 18h16M5 15l4-5 3 3 6-8"/>',
  more: '<path d="M4 6h14M4 11h14M4 16h14"/>', insights: '<path d="M4 18v-6M9 18V7M14 18v-8M19 18V4"/>', access: '<circle cx="7.500" cy="14" r="4"/><path d="M10.500 11 18 3.500M15 6.500l3 3"/>',
};
const VIEWS = { today: 'Today', all: 'All features', live: 'Live cameras', cameras: 'Clips & photos', waste: 'Food waste', tables: 'Tables', staff: 'Staff', alerts: 'Alerts', captain: 'Take order', kitchen: 'Kitchen', billing: 'Billing', bookings: 'Bookings', menu: 'Menu', stock: 'Stock', bills: 'Bills to pay', payroll: 'Salary', accounts: 'Profit', insights: 'Reports', access: 'Users' };
// Six sections; each opens its pages as tabs
const GROUPS = { today: ['Home', ['today', 'all']], live: ['Floor', ['live', 'cameras', 'waste', 'tables', 'staff']], captain: ['Billing', ['captain', 'kitchen', 'billing', 'bookings']], accounts: ['Office', ['bills', 'stock', 'payroll', 'accounts', 'menu', 'insights']], alerts: ['Settings', ['alerts', 'access']] };
const DESC = { today: 'Work to do now', live: 'CCTV cameras, checked by AI', cameras: 'Saved videos and photos', waste: 'Food left on plates', tables: 'How long guests sit', staff: 'Who is working, who is not', alerts: 'Messages and time limits', captain: 'For a table or parcel', kitchen: 'Food cooking now', billing: 'UPI, cash or card. Print bill', bookings: 'Guests who booked a table', menu: 'Price, cost, on or off', stock: 'What is left. Buy more', bills: 'Rent, samosa, gas, current', payroll: 'Days worked and payslip', accounts: 'Sales minus spending', insights: 'Guests, staff need, waste', access: 'Who can see what' };
const HELP = {
  today: ['Read the list', 'Tap the green button', 'The work is done'], live: ['Watch all cameras live', 'Tap a camera to make it big', 'Boxes show guests, staff and plates'], cameras: ['Videos are saved when something is wrong', 'Tap play to watch', 'Tap Download to keep it'], waste: ['The camera checks each plate', 'See how much food was left', 'See which dish is wasted most'], tables: ['Long bar means long sitting', 'Red means too long', 'Tap a table to see its order'],
  staff: ['Green is working', 'Yellow is not working', 'Tap Call to send them to work'], alerts: ['Read the messages', 'Move the line to set the minutes', 'Switch messages on or off'], captain: ['Pick a table or Parcel', 'Tap the dishes', 'Tap Send to kitchen'], kitchen: ['See the new orders', 'Cook the food', 'Tap Food ready'], billing: ['Tap Make bill', 'Tap UPI, Cash or Card', 'Tap Print'],
  bookings: ['Type the name and guests', 'Tap Add booking', 'When they come, tap Seat now'], menu: ['See price and cost', 'Dish finished? Switch it off', 'Switch it on again later'], stock: ['Red means low', 'Tap Buy', 'The bill goes to Bills to pay'], bills: ['Red button means late', 'Tap Pay after you pay', 'Add a new bill on this page'], payroll: ['Tap a day to change it', 'P is present, A is absent', 'Tap Pay to see the payslip'],
  accounts: ['See the sales', 'See the spending', 'What is left is your profit'], insights: ['See numbers for today', 'Pick Normal, Festival or Event', 'See how many staff you need'], access: ['Find the page name', 'Switch it on or off', 'Use Login as to check it'],
};
const allow = list => Object.fromEntries(Object.keys(VIEWS).map(k => [k, k === 'all' || list.includes(k)]));
const perms = { owner: allow(Object.keys(VIEWS)), manager: allow(['today', 'live', 'cameras', 'waste', 'tables', 'staff', 'alerts', 'captain', 'kitchen', 'billing', 'bookings', 'menu', 'stock', 'bills']), captain: allow(['today', 'live', 'tables', 'alerts', 'captain', 'kitchen', 'bookings']), waiter: allow(['tables', 'alerts']) };
const KINDS = { idle: 'Staff not working', wait: 'No menu given', food: 'Food is late', stay: 'Guests sitting too long', menu: 'Menu given', served: 'Food given', order: 'New order' };
const push = { idle: true, wait: true, food: true, stay: true, menu: true, served: true, order: false };
const ui = { view: 'live', role: 'owner', speed: 1, paused: false, sheet: null, filter: 'all', day: 'Normal', seen: sim.seq };
const me = () => sim.person(ui.role === 'captain' ? 'meena' : 'divya'), own = () => ui.role === 'captain' || ui.role === 'waiter';
let cams = null; const camLog = [];
// Food waste. Sample entries come from finished tables; camera checks come from the live camera.
const wasteLog = []; let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function wasteFor(table, items, at) {
  for (const i of items) { const m = MENU.find(d => d.name === i.name), q = rand(), pct = q < 0.45 ? 0 : q < 0.75 ? 5 + Math.round(rand() * 15) : q < 0.93 ? 20 + Math.round(rand() * 25) : 50 + Math.round(rand() * 30); if (!pct) continue;
    wasteLog.unshift({ at, table, dish: i.name, qty: i.qty, pct, grams: Math.round(i.qty * 300 * pct / 100), cost: Math.round((m ? m.cost : 60) * i.qty * pct / 100) }); }
}
for (let k = 0; k < 14; k++) { const d = MENU[Math.floor(rand() * MENU.length)]; wasteFor(1 + Math.floor(rand() * 12), [{ name: d.name, qty: 1 + Math.floor(rand() * 2) }], sim.t - 3 * 3600 + k * 700); }
wasteLog.sort((a, b) => b.at - a.at);
const prevStage = {};
const office = createOffice(sim, { captain: () => (ui.role === 'captain' ? 'Meena' : 'Arjun'), sheet: s => { ui.sheet = s; renderSheet(); }, say: (t, p, l = 'info') => toast(`<article class="note ${l}"><header><h3>${t}</h3></header><p>${p}</p></article>`) });

// Update only what changed, so buttons and sliders keep focus and clicks are never lost.
function morph(el, html) { if (el._h === html) return; el._h = html; const t = document.createElement(el.tagName); t.innerHTML = html; sync(el, t); }
function sync(a, b) {
  const A = [...a.childNodes], B = [...b.childNodes];
  if (B[0]?.dataset?.k) { // keyed lists: reuse by id so new notifications animate in
    const old = new Map(A.map(n => [n.dataset?.k, n]));
    B.forEach((n, i) => { let o = old.get(n.dataset.k); if (o) { old.delete(n.dataset.k); one(o, n); } else o = n; if (a.childNodes[i] !== o) a.insertBefore(o, a.childNodes[i] || null); });
    old.forEach(n => n.remove()); return;
  }
  B.forEach((n, i) => { const o = A[i]; if (!o) a.append(n); else if (o.nodeName !== n.nodeName) o.replaceWith(n); else one(o, n); });
  A.slice(B.length).forEach(n => n.remove());
}
function one(o, n) {
  if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
  for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
  for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
  if (o.type === 'checkbox') o.checked = n.hasAttribute('checked');
  sync(o, n);
}

const crew = () => sim.staff.filter(s => s.floor), can = v => ui.role === 'owner' || !!perms[ui.role][v];
const seatedFor = T => (T.times.seated ? sim.t - T.times.seated : 0), over = T => sim.occupied(T) && seatedFor(T) > sim.rules.stay * 60;
const tone = T => (over(T) ? 'over' : !sim.occupied(T) ? 'free' : ['seated', 'ready', 'foodready', 'wantsbill'].includes(T.stage) ? 'wait' : 'ok');
const visible = a => push[a.kind] && (!own() || (a.table && me().section.includes(a.table)));
const idleFor = s => sim.t - s.idleSince, sTone = s => (s.onBreak ? 'break' : s.state === 'working' ? 'working' : s.flag ? 'late' : 'idle');
const sText = s => (s.onBreak ? 'On a break' : s.state === 'working' ? 'Working' : idleFor(s) < 60 ? 'Free now' : `Not working ${mins(idleFor(s))}`);
const pct = s => Math.round(100 * s.worked / Math.max(1, s.worked + s.idled)), avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

function note(a, withActs = true) {
  const act = withActs && !a.resolved, s = a.kind === 'idle' && a.staff;
  return `<article class="note ${a.level} ${a.resolved ? 'done' : ''}" data-k="${a.id}"><header><h3>${a.title}</h3><time>${clock(a.t)}</time></header><p>${a.body}</p>${a.resolved ? `<p class="ok">${a.resolved}</p>` : ''}${
    act && s ? `<div class="acts"><button class="btn" data-nudge="${s}" ${a.nudged ? 'disabled' : ''}>${a.nudged ? 'Told to work' : `Call ${sim.person(s).name}`}</button><button class="btn alt" data-staff="${s}">View</button></div>` : act && a.level === 'warn' ? `<div class="acts"><button class="btn alt" data-table="${a.table}">View T${a.table}</button></div>` : ''}</article>`;
}

function renderSummary() {
  const c = crew(), idle = c.filter(s => s.state === 'idle' && s.flag), working = c.filter(s => s.state === 'working').length, occ = sim.tables.filter(T => sim.occupied(T)), late = occ.filter(over), wait = occ.filter(T => T.stage === 'seated' && seatedFor(T) > 120);
  const extra = idle.length ? `<span class="bad">${idle.map(s => s.name).join(' and ')} ${idle.length > 1 ? 'are' : 'is'} not working.</span>` : late.length ? `<span class="bad">${late.map(T => `T${T.id}`).join(', ')} sitting too long.</span>` : wait.length ? `T${wait[0].id} needs a menu.` : 'All good.';
  morph($('#summary'), `<b>${working} of ${c.length}</b> staff working, <b>${occ.length} of 12</b> tables full. ${extra}`);
}
function renderSeen() {
  if (!cams) return;
  if (cams.mode === 'wall') {
    const C = cams.cams, tot = k => C.reduce((a, c) => a + ((c.count || {})[k] || 0), 0), bad = c => ['waiting', 'left'].includes(c.stage) || (c.stage === 'off' && c.kind === 'kitchen');
    return morph($('#seen'), `<h2>What the cameras see</h2><p class="camnow"><b>All ${C.length} cameras, live</b>${cams.ready ? 'The AI checks every camera in turn' : cams.failed ? 'AI check is off on this device' : 'Starting the AI check…'}</p><div class="counts">${[['Guests', tot('guests')], ['Staff', tot('staff')], ['Plates', tot('plates')], ['Need you', C.filter(bad).length]].map(([l, v]) => `<div><strong>${v}</strong><span>${l}</span></div>`).join('')}</div>
    <ul class="camlist">${C.map(c => `<li><button data-camsel="${c.i}" class="${bad(c) ? 'warn' : ''}"><b>${String(c.i + 1).padStart(2, '0')} ${c.name}</b><span>${cams.short(c)}</span></button></li>`).join('')}</ul>
    <div class="camacts2"><button class="btn" data-camclip>${cams.recording ? 'Recording…' : 'Save 6 sec clip'}</button><button class="btn alt" data-view="cameras">Clips (${cams.clips.length})</button></div>`);
  }
  const c = cams.cams[cams.active], k = c.count || {}, ev = camLog.slice(0, 4);
  const rows = c.kind === 'kitchen' ? [['Cooks seen', k.staff || 0]] : c.kind === 'counter' || c.kind === 'billing' ? [['Staff seen', k.staff || 0]] : [['Guests', k.guests || 0], ['Staff', k.staff || 0], ['Plates', k.plates || 0], ['Cups', k.cups || 0]];
  morph($('#seen'), `<h2>What the camera sees</h2><p class="camnow"><b>CAM ${String(c.i + 1).padStart(2, '0')} ${c.name}</b> ${cams.ready ? cams.say(c) : cams.failed ? 'Camera check is off on this device' : 'Starting…'}</p><div class="counts">${rows.map(([l, v]) => `<div><strong>${v}</strong><span>${l}</span></div>`).join('')}</div>${c.waste != null && c.kind !== 'kitchen' ? `<p class="wastenow"><span>Food left on plates</span><b>about ${c.waste}%</b><small>${WASTE(c.waste)}</small></p>` : ''}
  <div class="camacts2"><button class="btn" data-camclip>${cams.recording ? 'Recording…' : 'Save 6 sec clip'}</button><button class="btn alt" data-view="cameras">Clips (${cams.clips.length})</button></div>${ev.length ? `<h3>Camera saw</h3><ul class="camlog">${ev.map(e => `<li data-k="${e.at}" class="${e.level}">${e.img ? `<img src="${e.img}" alt="">` : ''}<span>${e.text}<small>${new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</small></span></li>`).join('')}</ul>` : ''}`);
}
function renderLive() {
  renderSummary(); renderSeen();
  morph($('#crew'), crew().map(s => `<button class="${sTone(s)}" data-staff="${s.id}"><b>${s.name}<span>${s.onBreak ? 'Break' : s.state === 'working' ? 'Working' : idleFor(s) < 60 ? 'Free now' : 'Free ' + mins(idleFor(s))}</span></b><small>${s.label}</small></button>`).join(''));
  const who = { owner: "Owner's phone", manager: "Manager's phone", captain: "Meena's phone", waiter: "Divya's phone" }[ui.role], list = sim.alerts.filter(visible).slice(0, 14);
  morph($('#phone'), `<div class="phonehead"><strong>${clock(sim.t).replace(/ .M/, '')}</strong><span>${who}</span></div><div class="notes">${list.map(a => note(a)).join('')}</div>`);
}

const seenBy = k => can(k) && (k !== 'access' || ui.role === 'owner');
const features = () => Object.values(GROUPS).map(([name, l]) => [name, l.filter(k => k !== 'all' && k !== 'today' && seenBy(k))]).filter(g => g[1].length).map(([name, l]) => `<h2 class="do">${name}</h2><div class="tiles">${l.map(k => `<button data-view="${k}"><svg viewBox="0 0 22 22" aria-hidden="true">${ICON[k]}</svg><span><b>${VIEWS[k]}</b><small>${DESC[k]}</small></span></button>`).join('')}</div>`).join('');
let help = true; try { help = localStorage.getItem('floorwatch-help') !== 'off'; } catch { /* storage blocked */ }
const steps = v => (help && HELP[v] ? `<div class="help">${HELP[v].map((t, i) => `<span><i>${i + 1}</i>${t}</span>`).join('')}<button data-help aria-label="Hide help">Hide</button></div>` : '');
const PAGES = {
  cameras() {
    const list = cams ? cams.clips : [], pics = camLog.filter(e => e.img).slice(0, 12);
    return `<h1>Clips & photos</h1><p class="sub">The camera saves a short video when something is wrong. You can also save one yourself on Live cameras.</p>
    <div class="panel"><h2>Video clips <small>${list.length}</small></h2>${list.length ? `<div class="clips">${list.map(k => `<figure data-k="${k.at}"><video controls playsinline preload="metadata" poster="${k.poster}" src="${k.url}"></video><figcaption><b>${k.text}</b><span>${k.cam}, ${new Date(k.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span><a class="btn alt" download="camera-${k.at}.${k.ext}" href="${k.url}">Download</a></figcaption></figure>`).join('')}</div>` : `<p class="empty">No clips yet. Open Live cameras. A clip is saved when guests wait or plates are left. Or tap Save clip.</p><button class="btn" data-view="live">Open Live cameras</button>`}</div>
    <div class="panel"><h2>Photos from the camera <small>${pics.length}</small></h2>${pics.length ? `<div class="pics">${pics.map(e => `<figure data-k="${e.at}"><img src="${e.img}" alt=""><figcaption><b>${e.text}</b><span>${new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span></figcaption></figure>`).join('')}</div>` : '<p class="empty">No photos yet.</p>'}</div>`;
  },
  waste() {
    const L = wasteLog, kg = L.reduce((a, w) => a + w.grams, 0) / 1000, cost = L.reduce((a, w) => a + w.cost, 0), checks = camLog.filter(e => e.kind === 'waste');
    const by = {}; for (const w of L) { by[w.dish] = (by[w.dish] || 0) + w.cost; } const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6), mx = top[0] ? top[0][1] : 1;
    const hb = (l, v, m, t) => `<div class="hb wide" title="${l}: ${t}"><span>${l}</span><i style="width:${v / m * 100}%"></i><b>${t}</b></div>`;
    return `<h1>Food waste</h1><p class="sub">The camera looks at every plate before it is cleaned. It shows how much food was left.</p>
    <div class="panel"><div class="facts"><div><strong>${kg.toFixed(1)} kg</strong><span>food thrown today</span></div><div><strong>${rs(cost)}</strong><span>money lost today</span></div><div><strong>${L.length}</strong><span>plates with food left</span></div><div><strong>${top[0] ? top[0][0] : '-'}</strong><span>wasted most</span></div></div></div>
    <div class="panel"><h2>How the camera checks waste</h2><ol class="flow5">${['Food given', 'Guests eat', 'Guests leave', 'Camera checks the plate', 'Saved in this report'].map((t, i) => `<li><i>${i + 1}</i>${t}</li>`).join('')}</ol>
    <p class="note2">Clean plate: less than 8% left. A little left: 8 to 25%. Half eaten: 25 to 55%. Plate still full: more than 55%.</p></div>
    <div class="two"><div class="panel"><h2>Live camera checks</h2>${checks.length ? `<div class="pics">${checks.slice(0, 6).map(e => `<figure data-k="${e.at}"><img src="${e.img}" alt=""><figcaption><b>${WASTE(e.pct)}</b><span>${e.cam}: about ${e.pct}% food left, ${e.plates} plate${e.plates === 1 ? '' : 's'}. ${new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span></figcaption></figure>`).join('')}</div>` : `<p class="empty">Open Live cameras and pick Table 4. The camera checks the plates every 25 seconds.</p><button class="btn" data-view="live">Open Live cameras</button>`}</div>
    <div class="panel"><h2>Wasted most (money)</h2>${top.map(([d, v]) => hb(d, v, mx, rs(v))).join('')}</div></div>
    <div class="panel"><h2>Today, table by table</h2><table><thead><tr><th>Time</th><th>Table</th><th>Dish</th><th>Food left</th><th>Weight</th><th>Money lost</th></tr></thead><tbody>${L.slice(0, 30).map(w => `<tr data-k="${w.at}${w.dish}"><td>${clock(w.at)}</td><td>T${w.table}</td><td>${w.qty} × ${w.dish}</td><td><span class="pill ${w.pct >= 25 ? 'bad' : ''}">${WASTE(w.pct)}, ${w.pct}%</span></td><td>${w.grams} g</td><td>${rs(w.cost)}</td></tr>`).join('')}</tbody></table></div>`;
  },
  all: () => `<h1>All features</h1><p class="sub">Tap any box to open it.</p>${features()}`,
  today() {
    const h = Math.floor(sim.t / 3600) % 24, occ = sim.tables.filter(T => sim.occupied(T)), list = [
      ...(can('staff') ? crew().filter(s => s.state === 'idle' && s.flag).map(s => ({ lv: 'crit', t: `${s.name} is not working`, p: `Free for ${mins(idleFor(s))}`, at: `data-nudge="${s.id}"`, l: 'Call' })) : []),
      ...occ.filter(T => T.stage === 'seated' && seatedFor(T) > 120).map(T => ({ lv: 'warn', t: `Table ${T.id} needs a menu`, p: `Waiting ${mins(seatedFor(T))}`, at: `data-table="${T.id}"`, l: 'View' })),
      ...occ.filter(over).map(T => ({ lv: 'warn', t: `Table ${T.id} is sitting too long`, p: `${mins(seatedFor(T))}. ${STAGE_TEXT[T.stage]}`, at: `data-table="${T.id}"`, l: 'View' })),
      ...office.todo().filter(x => can(x.view)).map(x => ({ ...x, at: `data-act="${x.act}"` }))];
    return `<h1>Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}</h1><p class="sub">${crew().filter(s => s.state === 'working').length} of 5 staff working. ${occ.length} of 12 tables full.${can('billing') ? ` Sales ${rs(sim.stats.sales)}.` : ''}</p>
    <div class="panel"><h2>${list.length ? `${list.length} to do now` : 'All good'}</h2>${list.length ? list.slice(0, 7).map(x => `<div class="todo ${x.lv}"><span><b>${x.t}</b><small>${x.p}</small></span><button class="btn" ${x.at}>${x.l}</button></div>`).join('') : '<p style="margin:0">Nothing to do now.</p>'}</div>${features()}`;
  },
  ...office.pages,
  tables() {
    const mine = ui.role === 'waiter', list = sim.tables.filter(T => !mine || me().section.includes(T.id)), max = Math.max(100, sim.rules.stay + 15) * 60, at = s => Math.min(100, s / max * 100);
    const rows = list.map(T => {
      const d = sim.occupied(T) ? seatedFor(T) : 0, m = [['menu', 'M'], ['ordered', 'O'], ['served', 'F']].map(([k, l]) => (d && T.times[k] ? `<span class="m" style="left:${at(T.times[k] - T.times.seated).toFixed(1)}%">${l}</span>` : '')).join('');
      return `<button class="row trow ${tone(T)}" data-table="${T.id}"><span><b>Table ${T.id}</b><small>${d ? `${T.party.length} of ${T.seats} seats` : `${T.seats} seats`}</small></span><span class="track"><span class="bar" style="width:${at(d).toFixed(1)}%"></span><span class="lim" style="left:${at(sim.rules.stay * 60)}%"></span>${m}</span><strong>${d ? mins(d) : ''}</strong><span class="st"><span>${STAGE_TEXT[T.stage]}</span><small>${sim.waiterOf(T).name}</small></span></button>`;
    }).join('');
    return `<h1>${mine ? 'My tables' : 'Table time'}</h1><p class="sub">Time starts when guests sit. Red means more than ${sim.rules.stay} minutes.</p>
    <div class="panel"><div class="key"><span class="ok"><i></i>Good</span><span class="wait"><i></i>Needs waiter</span><span class="over"><i></i>Too long</span><span><span class="m">M</span>Menu given</span><span><span class="m">O</span>Order taken</span><span><span class="m">F</span>Food served</span></div>${rows}</div>
    ${mine ? '' : `<div class="panel"><h2>New orders</h2><table><tr><th>KOT</th><th>Table</th><th>Order by</th><th>Time</th><th>Amount</th></tr>${sim.orders.slice(0, 6).map(o => `<tr><td>${o.kot}</td><td>T${o.table}</td><td>${o.by}</td><td>${clock(o.t)}</td><td>${rs(o.total)}</td></tr>`).join('')}</table></div>`}`;
  },
  staff() {
    const col = { working: '#1f8a5f', idle: '#e9a713', break: '#8b9a91' }, span = 3600, from = sim.t - span;
    const strip = s => `<svg class="strip" viewBox="0 0 600 22" preserveAspectRatio="none" role="img" aria-label="${s.name}, last 60 minutes">${s.log.map((g, i) => { const a = Math.max(from, g.t), b = s.log[i + 1]?.t ?? sim.t; return b > from ? `<rect x="${((a - from) / 6).toFixed(0)}" y="0" width="${Math.max(1, (b - a) / 6).toFixed(0)}" height="22" fill="${col[g.state]}"><title>${g.state}, ${clock(a)} to ${clock(b)}</title></rect>` : ''; }).join('')}</svg>`;
    const rows = sim.staff.map(s => `<div class="row srow ${sTone(s)}"><span><b>${s.name}</b><small>${s.role}${s.section.length ? `, T${s.section.join(', T')}` : ''}</small></span><span class="act"><span class="pill">${sText(s)}</span><small>${s.label}</small></span>${strip(s)}<strong title="Share of shift spent working">${pct(s)}%</strong>${s.floor ? `<div class="acts"><button class="btn" data-nudge="${s.id}" ${s.state !== 'idle' ? 'disabled' : ''}>${s.state === 'idle' ? 'Call' : s.onBreak ? 'On break' : 'Busy'}</button><button class="btn alt" data-break="${s.id}">${s.onBreak ? 'End break' : 'Start break'}</button></div>` : '<span></span>'}</div>`).join('');
    return `<h1>Who is working</h1><p class="sub">Green is working. Yellow is not working. This shows the last 60 minutes.</p><div class="panel"><div class="key"><span class="working"><i></i>Working</span><span class="idle"><i></i>Not working</span><span class="break"><i></i>On a break</span></div>${rows}</div>`;
  },
  alerts() {
    const f = ui.filter, list = sim.alerts.filter(visible).filter(a => f === 'all' || (f === 'need' ? a.level !== 'info' : a.level === 'info')).slice(0, 25), edit = ui.role === 'owner';
    const rule = (k, t, lo, hi) => `<label class="rule"><span>${t}</span><output>${sim.rules[k]} min</output><input type="range" min="${lo}" max="${hi}" value="${sim.rules[k]}" data-rule="${k}"></label>`;
    return `<h1>Alerts</h1><p class="sub">${edit ? 'Choose which messages come to your phone.' : 'Your messages.'}</p><div class="two"><div class="panel"><div class="seg" role="group" aria-label="Filter alerts">${[['all', 'All'], ['need', 'Important'], ['info', 'Other']].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div><div class="log">${list.map(a => note(a)).join('') || '<p style="padding:14px 0">Nothing here yet. New alerts appear as service goes on.</p>'}</div></div>
    ${edit ? `<div><div class="panel"><h2>Tell me when</h2>${rule('idle', 'Staff not working for', 2, 15)}${rule('menu', 'No menu given for', 1, 10)}${rule('food', 'Food not given for', 8, 40)}${rule('stay', 'Guests sitting for', 30, 150)}</div><div class="panel"><h2>Send to my phone</h2>${Object.entries(KINDS).map(([k, l]) => `<label class="sw">${l}<input type="checkbox" data-push="${k}" ${push[k] ? 'checked' : ''}></label>`).join('')}</div></div>` : ''}</div>`;
  },
  insights() {
    const S = sim.stats, hb = (l, v, m, t, c = '') => `<div class="hb ${c}" title="${l}: ${t}"><span>${l}</span><i style="width:${v / m * 100}%"></i><b>${t}</b></div>`;
    const need = { Normal: [2, 3, 3, 2, 2, 3, 5, 6, 5, 3], Festival: [3, 5, 5, 3, 3, 5, 8, 9, 8, 5], Event: [2, 3, 3, 2, 3, 6, 8, 8, 4, 2] }[ui.day], hrs = ['12', '1', '2', '3', '5', '6', '7', '8', '9', '10'];
    return `<h1>Reports</h1><p class="sub">Today from ${clock(sim.began)}.</p><div class="panel"><div class="facts"><div><strong>${S.covers}</strong><span>guests</span></div><div><strong>${mins(avg(S.menu))}</strong><span>to give menu</span></div><div><strong>${mins(avg(S.serve))}</strong><span>to give food</span></div><div><strong>${mins(avg(S.stay))}</strong><span>guests sit</span></div><div><strong>${rs(S.sales)}</strong><span>sales</span></div></div></div>
    <div class="addon"><h2>More reports</h2><p>Example numbers.</p></div>
    <div class="two"><div class="panel"><h2>How many staff you need</h2><p>Needs 1 week of your data to start.</p><div class="seg" role="group" aria-label="Day type">${['Normal', 'Festival', 'Event'].map(d => `<button data-day="${d}" aria-pressed="${ui.day === d}">${d}</button>`).join('')}</div><div class="cols">${need.map((n, i) => `<div title="${hrs[i]} PM: ${n} staff">${n}<i style="height:${n * 10}%"></i></div>`).join('')}</div><div class="axis">${hrs.map(h => `<span>${h} PM</span>`).join('')}</div></div>
    <div class="panel"><h2>Food waste this week</h2><p>Food thrown away each day.</p>${[['Monday', 3.1], ['Tuesday', 2.6], ['Wednesday', 2.9], ['Thursday', 3.4], ['Friday', 4.8], ['Saturday', 6.2], ['Sunday', 5.7]].map(([l, d]) => hb(l, d, 7, `${d} kg`)).join('')}</div></div>
    <div class="panel"><h2>Guest feedback</h2><p>Guests give marks after they pay.</p>${[['Food', 4.6], ['Service', 4.1], ['Waiting time', 3.7]].map(([l, d]) => hb(l, d, 5, `${d} of 5`)).join('')}</div>`;
  },
  access() {
    const ks = Object.keys(VIEWS).filter(k => k !== 'access'), rl = { manager: 'Manager', captain: 'Captain', waiter: 'Waiter' };
    return `<h1>Who can see what</h1><p class="sub">You choose what each person can see. Switch on or off.</p><div class="panel scroll"><table><tr><th>Section</th><th>Owner</th>${Object.values(rl).map(r => `<th>${r}</th>`).join('')}</tr>${ks.map(k => `<tr><td>${VIEWS[k]}</td><td><input type="checkbox" checked disabled aria-label="Owner, ${VIEWS[k]}"></td>${Object.keys(rl).map(r => `<td><input type="checkbox" data-perm="${r}.${k}" ${perms[r][k] ? 'checked' : ''} aria-label="${rl[r]}, ${VIEWS[k]}"></td>`).join('')}</tr>`).join('')}<tr><td>Access</td><td><input type="checkbox" checked disabled aria-label="Owner, access"></td><td colspan="3">Owner only</td></tr></table></div>
    <div class="panel"><h2>How it works</h2><p>This is a demo. It is not joined to real cameras yet.</p><div class="flow"><div><h3>1. Cameras</h3><p>We use the cameras you have now.</p></div><div><h3>2. Orders and bills</h3><p>Captain takes the order here. Cashier makes the bill here.</p></div><div><h3>3. Your own server</h3><p>Your data stays with you.</p></div><div><h3>4. Phone and laptop</h3><p>Works on iPhone, Android and laptop.</p></div></div></div>`;
  },
};

function renderSheet() {
  const el = $('#sheet'), s = ui.sheet; el.hidden = !s; if (!s) return;
  if (s.office) morph(el, `<button class="x" data-close aria-label="Close">×</button>${office.sheets[s.office](s.arg)}`);
  else if (s.table) {
    const T = sim.table(s.table), d = sim.occupied(T), st = [['seated', 'Guests seated'], ['menu', 'Menu given'], ['ordered', 'Order taken'], ['served', 'Food given'], ['billed', 'Bill paid']];
    morph(el, `<button class="x" data-close aria-label="Close">×</button><h2>Table ${T.id}${d ? `, ${mins(seatedFor(T))}` : ''}</h2><p>${STAGE_TEXT[T.stage]}. ${sim.waiterOf(T).name} takes care of this table.</p>${d ? `<h3>This visit</h3><ol class="steps">${st.map(([k, l]) => `<li class="${T.times[k] ? 'd' : ''}">${l}<span>${T.times[k] ? clock(T.times[k]) : ''}</span></li>`).join('')}</ol>` : ''}${T.order ? `<h3>KOT ${T.order.kot}, by ${T.order.by}</h3>${T.order.items.map(i => `<div class="bill"><span>${i.qty} × ${i.name}</span><span>${rs(i.qty * i.rate)}</span></div>`).join('')}<div class="bill t"><span>Total</span><span>${rs(T.order.total)}</span></div>` : ''}`);
  } else {
    const p = sim.person(s.staff);
    morph(el, `<button class="x" data-close aria-label="Close">×</button><h2>${p.name}</h2><p>${p.role}${p.section.length ? `, tables ${p.section.join(', ')}` : ''}</p><h3 class="${sTone(p)}"><span class="pill">${sText(p)}</span></h3><p>${p.label}</p><h3>This shift</h3><div class="bill"><span>Work time</span><b>${pct(p)}%</b></div><div class="bill"><span>Working</span><b>${mins(p.worked)}</b></div><div class="bill"><span>Not working</span><b>${mins(p.idled)}</b></div><div class="bill"><span>Jobs done</span><b>${p.done}</b></div>${p.floor ? `<div class="acts"><button class="btn" data-nudge="${p.id}" ${p.state !== 'idle' ? 'disabled' : ''}>${p.state === 'idle' ? `Call ${p.name}` : 'Working now'}</button><button class="btn alt" data-break="${p.id}">${p.onBreak ? 'End break' : 'Start break'}</button></div>` : ''}`);
  }
}
const last4 = {}; // last page used in each section
function render() {
  const live = ui.view === 'live';
  $('#clock').textContent = ui.speed === 1 && !tour.on ? clock(sim.t).replace(' ', `:${String(Math.floor(sim.t % 60)).padStart(2, '0')} `) : clock(sim.t);
  const open = sim.alerts.filter(a => visible(a) && a.level !== 'info' && !a.resolved).length;
  const num = k => (k === 'alerts' ? open : ui.role === 'waiter' ? 0 : office.badge(k)), dot = n => (n ? `<i>${n}</i>` : ''), on = k => (ui.view === k ? 'aria-current="page"' : ''), svg = k => `<svg viewBox="0 0 22 22" aria-hidden="true">${ICON[k]}</svg>`;
  const groups = Object.entries(GROUPS).map(([icon, [name, l]]) => ({ icon, name, l: l.filter(seenBy) })).filter(g => g.l.length), cur = groups.find(g => g.l.includes(ui.view)); if (cur && ui.view !== 'all') last4[cur.name] = ui.view;
  // Laptop: every page in the side menu. Phone: one button per section, plus All.
  morph($('#nav'), groups.map(g => `<h2>${g.name}</h2>${g.l.map(k => `<button class="d" data-view="${k}" title="${DESC[k] || ''}" ${on(k)}>${svg(k)}<span>${VIEWS[k]}</span>${dot(num(k))}</button>`).join('')}`).join('')
    + groups.filter(g => g.name !== 'Settings').map(g => { const k = g.l.includes(last4[g.name]) ? last4[g.name] : g.l[0] === 'all' ? null : g.l[0]; return k ? `<button class="m" data-view="${k}" ${g === cur && ui.view !== 'all' ? 'aria-current="page"' : ''}>${svg(g.icon)}<span>${g.name}</span>${dot(g.l.reduce((a, x) => a + num(x), 0))}</button>` : ''; }).join('') + `<button class="m" data-view="alerts" ${on('alerts')}>${svg('alerts')}<span>Alerts</span>${dot(open)}</button><button class="m" data-view="all" ${on('all')}>${svg('all')}<span>All</span></button>`);
  const tabs = cur && cur.name !== 'Home' ? cur.l : []; $('#tabs').hidden = tabs.length < 2; morph($('#tabs'), tabs.map(k => `<button data-view="${k}" ${on(k)}>${VIEWS[k]}${dot(num(k))}</button>`).join(''));
  if (live) renderLive(); else morph($('#page'), `<div>${ui.view === 'all' ? '' : steps(ui.view)}</div><div>${PAGES[ui.view]()}</div>`);
  if (live) morph($('#livehelp'), steps(ui.view));
  renderSheet();
}
function go(view) {
  if (!can(view)) view = Object.keys(VIEWS).find(can) || 'alerts';
  const changed = ui.view !== view; ui.view = view; const live = view === 'live';
  $('#live').hidden = !live; $('#page').hidden = live; cams?.show(live); if (live) $('#toasts').replaceChildren();
  if (changed) $('#main').scrollTop = 0; render(); if (changed) $('#tabs [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function controls() {
  $('#pause').innerHTML = ui.paused ? '<svg viewBox="0 0 16 16"><path d="M4 2v12l10-6z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 16 16"><path d="M3 2h3.500v12H3zM9.500 2H13v12H9.500z" fill="currentColor"/></svg>';
  $('#pause').setAttribute('aria-label', ui.paused ? 'Resume simulation' : 'Pause simulation');
  document.querySelectorAll('#speed button').forEach(b => b.setAttribute('aria-pressed', !tour.on && +b.dataset.speed === ui.speed));
}
function open(sheet) {
  ui.sheet = sheet; renderSheet();
}
function setRole(r) { ui.role = r; $('#role').value = r; ui.sheet = null; go(r === 'waiter' ? 'tables' : r === 'captain' ? 'captain' : ui.view); }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('help' in d) { help = !help; try { localStorage.setItem('floorwatch-help', help ? 'on' : 'off'); } catch { /* storage blocked */ } return render(); }
  if (d.act) { office.act(d.act); return render(); }
  if (d.camsel) { cams?.select(+d.camsel); return render(); }
  if ('camclip' in d) { cams?.clip('Saved by you'); return render(); }
  if (d.view) { ui.sheet = null; go(d.view); } else if (d.table) open({ table: +d.table }); else if (d.staff) open({ staff: d.staff });
  else if (d.nudge) { sim.nudge(d.nudge); render(); } else if (d.break) { sim.setBreak(d.break, !sim.person(d.break).onBreak); render(); }
  else if ('close' in d) { ui.sheet = null; renderSheet(); } else if (d.filter) { ui.filter = d.filter; render(); } else if (d.day) { ui.day = d.day; render(); }
  else if (d.speed) { ui.speed = +d.speed; ui.paused = false; controls(); }
  else if (b.id === 'pause') { ui.paused = !ui.paused; controls(); }
  else if (b.id === 'play' || b.id === 'play2') tour.start(); else if (b.id === 'explore') $('#intro').hidden = true;
  else if (d.tour) tour[d.tour]();
});
document.addEventListener('input', e => {
  const d = e.target.dataset; if (d.dish) office.dish(d.dish, e.target.checked); else if ('cash' in d) office.cash(e.target.value); else if (d.rule) sim.rules[d.rule] = +e.target.value; else if (d.push) push[d.push] = e.target.checked;
  else if (d.perm) { const [r, k] = d.perm.split('.'); perms[r][k] = e.target.checked; } else if (e.target.id === 'role') return setRole(e.target.value); else return; render();
});
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (ui.sheet) { ui.sheet = null; renderSheet(); } else if (tour.on) tour.exit(); });

// Banner notifications: on phones always, on laptops when the phone panel is not on screen.
let lastToast = 0;
function toast(html, max = innerWidth < 900 ? 1 : 2) { const t = document.createElement('div'); t.innerHTML = html; const n = t.firstElementChild; $('#toasts').prepend(n); [...$('#toasts').children].slice(max).forEach(x => x.remove()); setTimeout(() => n.remove(), 4200); }
sim.on(a => {
  const small = innerWidth < 900; if (!visible(a) || a.kind === 'order' || sim.skipping || (!small && ui.view === 'live')) return;
  if (a.level === 'info' && ((small && ui.sheet) || performance.now() - lastToast < 2500)) return; lastToast = performance.now();
  toast(note(a, false), small ? 1 : 2);
  if (a.level === 'crit' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(120);
});

// Guided demo. Each step sets something up, waits for it to really happen in the simulation, then moves on.
const tour = {
  on: false, i: 0,
  steps: [
    { t: 'All your CCTV cameras', p: 'All 16 cameras play live with date and time, like your CCTV screen: halls, tables, meals hall, tea, snacks, sweets and parcel counters, kitchens, billing.', in() { go('live'); cams?.wall(); }, spot: '#stage', ms: 9000 },
    { t: 'One camera, big', p: 'Tap any camera to make it big. Green box is a guest. Yellow box is staff. The timer shows how long they are there.', in() { go('live'); cams?.select(0); }, spot: '#stage', ms: 8500 },
    { t: 'Table stage from the camera', p: 'Table 4: the camera sees food on the table, so it says Eating. It also guesses how much food is left.', in() { go('live'); cams?.select(1); }, spot: '#seen', ms: 9000 },
    { t: 'Guests come in', p: () => `Four guests go to table ${tour.T.id}. The time starts when they sit.`, in() { const T = tour.T = sim.freeTable(); T.held = true; sim.spawn(T.id, 4); go('tables'); }, until: () => tour.T.times.seated, speed: 13, ms: 6000 },
    { t: 'Menu given', p: 'You get a message on your phone. If the menu is late, you get a warning.', until: () => tour.T.times.menu, speed: 18, spot: '#phone', ms: 7000 },
    { t: 'Captain takes the order', p: 'The order goes to the kitchen. It also goes to the bill.', in() { ui.sheet = { table: tour.T.id }; }, until: () => tour.T.times.ordered, speed: 45, spot: '#sheet', ms: 7500 },
    { t: 'Food given', p: 'You can see how many minutes it took.', in() { ui.sheet = null; }, spot: '#phone', until: () => tour.T.times.served, speed: 160, ms: 6500 },
    { t: 'Make the bill', p: 'See the food, GST and discount. Tap UPI, Cash or Card. Then print.', in() { const T = sim.tables.find(q => ['wantsbill', 'served'].includes(q.stage)); go('billing'); if (T) office.act(`makebill:${T.id}`); }, spot: '#sheet', ms: 8500, out() { ui.sheet = null; } },
    { t: 'Karthik is not working', p: 'Karthik is on the phone for 5 minutes. You get a message. No need to watch the camera.', in() { go('live'); sim.forceIdle('karthik');  }, until: () => sim.alerts.some(a => a.staff === 'karthik' && !a.resolved), speed: 14, spot: '#phone', ms: 8500 },
    { t: 'Tap Call', p: 'Karthik gets a message and goes back to work.', in() { sim.nudge('karthik'); }, until: () => sim.person('karthik').state === 'working', speed: 8, ms: 7500 },
    { t: 'Food waste', p: 'The camera checks each plate. See how much food and money is lost, and which dish is wasted most.', in() { go('waste'); }, ms: 9000 },
    { t: 'Video clips', p: 'When guests wait or plates are left, the camera saves a short video. Watch it or download it.', in() { go('cameras'); }, ms: 8000 },
    { t: 'Table time', p: 'See how long each table is sitting. Red means too long.', in() { go('tables'); }, ms: 8000 },
    { t: 'What to do now', p: 'Open this page every day. It shows only the important work. Tap the button to finish it.', in() { go('today'); }, ms: 8000 },
    { t: 'Bills to pay', p: 'Rent, samosa, vegetables, gas. See which bill is late.', in() { go('bills'); }, ms: 8000 },
    { t: 'Salary', p: 'Days worked, extra hours and advance. The salary is counted for you.', in() { go('payroll'); }, ms: 8500 },
    { t: 'Stock', p: 'Food sold, stock goes down. When it is low, tap Buy.', in() { go('stock'); }, ms: 7500 },
    { t: 'Profit', p: 'Sales minus rent, salary and all spending.', in() { go('accounts'); }, ms: 8000 },
    { t: 'You choose who sees what', p: 'You see everything. Switch things off for the manager, captain or waiter.', in() { go('access'); }, ms: 7500 },
    { t: 'What a waiter sees', p: 'Only their own tables and messages.', in() { setRole('waiter'); }, spot: '#nav', ms: 7500 },
    { t: 'Now you try', p: 'Tap anything. Take an order. Make a bill.', in() { setRole('owner'); go('live'); }, last: true, ms: 0 },
  ],
  start() { this.on = true; document.body.classList.add('touring'); this.keep = [ui.speed, ui.role]; ui.paused = false; ui.sheet = null; if (ui.role !== 'owner') setRole('owner'); Object.assign(push, { idle: true, menu: true, served: true }); $('#intro').hidden = true; controls(); this.i = -1; this.next(); },
  next() {
    const c = this.steps[this.i]; if (c) { if (c.until && !c.until()) { sim.skipping = true; sim.skipUntil(c.until); sim.skipping = false; } c.out?.(); }
    document.querySelectorAll('.spot').forEach(n => n.classList.remove('spot'));
    const s = this.steps[++this.i]; if (!s) return this.exit();
    this.ms = 0; if (this.T && this.i > 8) this.T.held = false; s.in?.(); render(); if (s.spot) $(s.spot)?.classList.add('spot'); $('#tour').hidden = false;
    if (innerWidth < 900 && ui.view === 'live') $('#main').scrollTop = 0; this.draw();
  },
  draw() {
    const s = this.steps[this.i], n = this.steps.length;
    morph($('#tour'), `<button class="x" data-tour="exit" aria-label="Close demo">×</button><h2>${s.t}</h2><p>${typeof s.p === 'function' ? s.p() : s.p}</p><div class="bar"><i style="width:${s.last ? 100 : Math.min(100, this.ms / s.ms * 100).toFixed(0)}%"></i></div><footer>${s.last ? '<button class="play" data-tour="exit">Explore</button><button class="ghost" data-tour="start">Play again</button>' : `<button class="play" data-tour="next">Next</button><button class="ghost" data-tour="hold">${this.held ? 'Go on' : 'Stop here'}</button>`}<span>${this.i + 1} of ${n}</span></footer>`);
  },
  hold() { this.held = !this.held; this.draw(); },
  tick(ms) { const s = this.steps[this.i]; if (s.last || this.held) return; this.ms += ms; if (this.ms >= s.ms && (!s.until || s.until())) this.next(); else this.draw(); },
  speed() { const s = this.steps[this.i]; return s.until && !s.until() ? s.speed || 8 : 8; },
  exit() { this.on = this.held = false; document.body.classList.remove('touring'); if (this.T) this.T.held = false; $('#tour').hidden = true; controls(); document.querySelectorAll('.spot').forEach(n => n.classList.remove('spot')); if (ui.role !== 'owner') setRole('owner'); render(); },
};


let last = performance.now(), uiAt = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  const sp = ui.paused ? 0 : tour.on ? tour.speed() : ui.speed; sim.walk = sp <= 1 ? 1.15 : sp < 15 ? 0.15 : 0.2; if (sp) sim.advance(real * sp);
  const text = now - uiAt > 250; if (text) { const d = now - uiAt; uiAt = now; render(); if (tour.on) tour.tick(Math.min(d, 400)); }
  for (const T of sim.tables) { if (T.stage === 'dirty' && prevStage[T.id] !== 'dirty' && T.order) wasteFor(T.id, T.order.items, sim.t); prevStage[T.id] = T.stage; }
  requestAnimationFrame(frame);
}
controls(); render(); requestAnimationFrame(frame);
cams = createCams($('#stage'), { onEvent(e) { camLog.unshift(e); camLog.length = Math.min(camLog.length, 40); if (e.level === 'warn' && ui.view !== 'live') toast(`<article class="note warn"><header><h3>Camera</h3></header><p>${e.text}</p></article>`); }, onClip() { if (ui.view === 'cameras') render(); } });
cams.show(ui.view === 'live');
if (new URLSearchParams(location.search).has('demo')) tour.start();
window.__fw = { sim, ui, tour, go, setRole, get cams() { return cams; }, wasteLog, camLog };
