// Dashboard: views, roles, notifications and the guided demo.
import { Sim, RATE, STAGE_TEXT, clock, mins } from './sim.js';

const $ = s => document.querySelector(s), sim = new Sim();
const ICON = {
  live: '<path d="M3 4h6v7H3zM13 4h6v4h-6zM13 12h6v6h-6zM3 15h6v3H3z"/>', cameras: '<path d="M3 6h11v9H3zM14 9l5-3v9l-5-3"/>', tables: '<circle cx="11" cy="11" r="8"/><path d="M11 6v5l3.5 2"/>',
  staff: '<circle cx="8" cy="7" r="3"/><path d="M2.5 18c0-3.500 2.500-5.500 5.500-5.500s5.500 2 5.500 5.500M14 4.500a3 3 0 0 1 0 5M16 13c2 .6 3.500 2.400 3.500 5"/>', alerts: '<path d="M5 15V10a6 6 0 0 1 12 0v5l2 2H3zM9 20h4"/>',
  insights: '<path d="M4 18v-6M9 18V7M14 18v-8M19 18V4"/>', access: '<circle cx="7.500" cy="14" r="4"/><path d="M10.500 11 18 3.500M15 6.500l3 3"/>',
};
const VIEWS = { live: 'Live floor', cameras: 'Cameras', tables: 'Tables', staff: 'Staff', alerts: 'Alerts', insights: 'Insights', access: 'Access' };
const perms = { owner: Object.fromEntries(Object.keys(VIEWS).map(k => [k, true])), manager: { live: true, cameras: true, tables: true, staff: true, alerts: true, insights: false }, waiter: { live: false, cameras: false, tables: true, staff: false, alerts: true, insights: false } };
const KINDS = { idle: 'Staff idle too long', wait: 'Table waiting for a menu', food: 'Food is late', stay: 'Table seated past the limit', menu: 'Menu given', served: 'Food served', order: 'Order entered in Petpooja' };
const push = { idle: true, wait: true, food: true, stay: true, menu: true, served: true, order: false };
const ui = { view: 'live', role: 'owner', speed: 1, paused: false, sheet: null, filter: 'all', day: 'Normal', seen: sim.seq };
const ME = sim.person('meena');
let scene = null;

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
const visible = a => push[a.kind] && (ui.role !== 'waiter' || (a.table && ME.section.includes(a.table)));
const idleFor = s => sim.t - s.idleSince, sTone = s => (s.onBreak ? 'break' : s.state === 'working' ? 'working' : s.flag ? 'late' : 'idle');
const sText = s => (s.onBreak ? 'On a break' : s.state === 'working' ? 'Working' : idleFor(s) < 60 ? 'Free now' : `Idle ${mins(idleFor(s))}`);
const pct = s => Math.round(100 * s.worked / Math.max(1, s.worked + s.idled)), avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), rs = n => `₹${Math.round(n).toLocaleString('en-IN')}`;

function note(a, withActs = true) {
  const act = withActs && !a.resolved, s = a.kind === 'idle' && a.staff;
  return `<article class="note ${a.level} ${a.resolved ? 'done' : ''}" data-k="${a.id}"><header><h3>${a.title}</h3><time>${clock(a.t)}</time></header><p>${a.body}</p>${a.resolved ? `<p class="ok">${a.resolved}</p>` : ''}${
    act && s ? `<div class="acts"><button class="btn" data-nudge="${s}" ${a.nudged ? 'disabled' : ''}>${a.nudged ? 'Nudge sent' : `Nudge ${sim.person(s).name}`}</button><button class="btn alt" data-staff="${s}">View</button></div>` : act && a.level === 'warn' ? `<div class="acts"><button class="btn alt" data-table="${a.table}">View T${a.table}</button></div>` : ''}</article>`;
}

function renderSummary() {
  const c = crew(), idle = c.filter(s => s.state === 'idle' && s.flag), working = c.filter(s => s.state === 'working').length, occ = sim.tables.filter(T => sim.occupied(T)), late = occ.filter(over), wait = occ.filter(T => T.stage === 'seated' && seatedFor(T) > 120);
  const extra = idle.length ? `<span class="bad">${idle.map(s => s.name).join(' and ')} ${idle.length > 1 ? 'have' : 'has'} been idle too long.</span>` : late.length ? `<span class="bad">${late.map(T => `T${T.id}`).join(', ')} past the ${sim.rules.stay} minute limit.</span>` : wait.length ? `T${wait[0].id} is waiting for a menu.` : 'Nothing needs you right now.';
  morph($('#summary'), `<b>${working} of ${c.length}</b> floor staff working, <b>${occ.length} of 12</b> tables seated. ${extra}`);
}
function renderLive() {
  renderSummary();
  morph($('#crew'), crew().map(s => `<button class="${sTone(s)}" data-staff="${s.id}"><b>${s.name}<span>${s.onBreak ? 'Break' : s.state === 'working' ? 'Working' : idleFor(s) < 60 ? 'Free now' : mins(idleFor(s)) + ' idle'}</span></b><small>${s.label}</small></button>`).join(''));
  const who = { owner: "Owner's phone", manager: "Manager's phone", waiter: "Meena's phone" }[ui.role], list = sim.alerts.filter(visible).slice(0, 14);
  morph($('#phone'), `<div class="phonehead"><strong>${clock(sim.t).replace(/ .M/, '')}</strong><span>${who}</span></div><div class="notes">${list.map(a => note(a)).join('')}</div>`);
}

const PAGES = {
  tables() {
    const mine = ui.role === 'waiter', list = sim.tables.filter(T => !mine || ME.section.includes(T.id)), max = Math.max(100, sim.rules.stay + 15) * 60, at = s => Math.min(100, s / max * 100);
    const rows = list.map(T => {
      const d = sim.occupied(T) ? seatedFor(T) : 0, m = [['menu', 'M'], ['ordered', 'O'], ['served', 'F']].map(([k, l]) => (d && T.times[k] ? `<span class="m" style="left:${at(T.times[k] - T.times.seated).toFixed(1)}%">${l}</span>` : '')).join('');
      return `<button class="row trow ${tone(T)}" data-table="${T.id}"><span><b>Table ${T.id}</b><small>${d ? `${T.party.length} of ${T.seats} seats` : `${T.seats} seats`}</small></span><span class="track"><span class="bar" style="width:${at(d).toFixed(1)}%"></span><span class="lim" style="left:${at(sim.rules.stay * 60)}%"></span>${m}</span><strong>${d ? mins(d) : ''}</strong><span class="st"><span>${STAGE_TEXT[T.stage]}</span><small>${sim.waiterOf(T).name}</small></span></button>`;
    }).join('');
    return `<h1>${mine ? 'My tables' : 'How long each table has been seated'}</h1><p class="sub">The timer starts when guests sit down and stops when they leave. The dark line is your ${sim.rules.stay} minute limit${can('access') ? ', which you can change under Alerts' : ''}.</p>
    <div class="panel"><div class="key"><span class="ok"><i></i>On track</span><span class="wait"><i></i>Needs service</span><span class="over"><i></i>Past the limit</span><span><span class="m">M</span>Menu given</span><span><span class="m">O</span>Order taken</span><span><span class="m">F</span>Food served</span></div>${rows}</div>
    ${mine ? '' : `<div class="panel"><h2>Latest orders from Petpooja</h2><p>Waiters keep entering orders in Petpooja as they do today. This screen only reads them.</p><table><tr><th>KOT</th><th>Table</th><th>Entered by</th><th>Time</th><th>Amount</th></tr>${sim.orders.slice(0, 6).map(o => `<tr><td>${o.kot}</td><td>T${o.table}</td><td>${o.by}</td><td>${clock(o.t)}</td><td>${rs(o.total)}</td></tr>`).join('')}</table></div>`}`;
  },
  staff() {
    const col = { working: '#1f8a5f', idle: '#e9a713', break: '#8b9a91' }, span = 3600, from = sim.t - span;
    const strip = s => `<svg class="strip" viewBox="0 0 600 22" preserveAspectRatio="none" role="img" aria-label="${s.name}, last 60 minutes">${s.log.map((g, i) => { const a = Math.max(from, g.t), b = s.log[i + 1]?.t ?? sim.t; return b > from ? `<rect x="${((a - from) / 6).toFixed(0)}" y="0" width="${Math.max(1, (b - a) / 6).toFixed(0)}" height="22" fill="${col[g.state]}"><title>${g.state}, ${clock(a)} to ${clock(b)}</title></rect>` : ''; }).join('')}</svg>`;
    const rows = sim.staff.map(s => `<div class="row srow ${sTone(s)}"><span><b>${s.name}</b><small>${s.role}${s.section.length ? `, T${s.section.join(', T')}` : ''}</small></span><span class="act"><span class="pill">${sText(s)}</span><small>${s.label}</small></span>${strip(s)}<strong title="Share of shift spent working">${pct(s)}%</strong>${s.floor ? `<div class="acts"><button class="btn" data-nudge="${s.id}" ${s.state !== 'idle' ? 'disabled' : ''}>${s.state === 'idle' ? 'Nudge' : s.onBreak ? 'On break' : 'Busy'}</button><button class="btn alt" data-break="${s.id}">${s.onBreak ? 'End break' : 'Start break'}</button></div>` : '<span></span>'}</div>`).join('');
    return `<h1>Who is working, who is idle</h1><p class="sub">Each bar is the last 60 minutes. The percentage is the share of the shift spent on a task. Breaks are marked separately, so nobody is flagged for resting.</p><div class="panel"><div class="key"><span class="working"><i></i>Working</span><span class="idle"><i></i>Idle</span><span class="break"><i></i>On a break</span></div>${rows}</div>`;
  },
  alerts() {
    const f = ui.filter, list = sim.alerts.filter(visible).filter(a => f === 'all' || (f === 'need' ? a.level !== 'info' : a.level === 'info')).slice(0, 25), edit = ui.role === 'owner';
    const rule = (k, t, lo, hi) => `<label class="rule"><span>${t}</span><output>${sim.rules[k]} min</output><input type="range" min="${lo}" max="${hi}" value="${sim.rules[k]}" data-rule="${k}"></label>`;
    return `<h1>Alerts</h1><p class="sub">${edit ? 'You decide what is worth a notification and how long is too long.' : 'Only the notifications your role should see.'}</p><div class="two"><div class="panel"><div class="seg" role="group" aria-label="Filter alerts">${[['all', 'All'], ['need', 'Needs action'], ['info', 'Updates']].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div><div class="log">${list.map(a => note(a)).join('') || '<p style="padding:14px 0">Nothing here yet. New alerts appear as service goes on.</p>'}</div></div>
    ${edit ? `<div><div class="panel"><h2>When to alert me</h2>${rule('idle', 'A staff member is idle for', 2, 15)}${rule('menu', 'Guests have no menu after', 1, 10)}${rule('food', 'Food is not served after', 8, 40)}${rule('stay', 'A table is seated longer than', 30, 150)}</div><div class="panel"><h2>Send to my phone</h2>${Object.entries(KINDS).map(([k, l]) => `<label class="sw">${l}<input type="checkbox" data-push="${k}" ${push[k] ? 'checked' : ''}></label>`).join('')}</div></div>` : ''}</div>`;
  },
  insights() {
    const S = sim.stats, hb = (l, v, m, t, c = '') => `<div class="hb ${c}" title="${l}: ${t}"><span>${l}</span><i style="width:${v / m * 100}%"></i><b>${t}</b></div>`;
    const need = { Normal: [2, 3, 3, 2, 2, 3, 5, 6, 5, 3], Festival: [3, 5, 5, 3, 3, 5, 8, 9, 8, 5], Event: [2, 3, 3, 2, 3, 6, 8, 8, 4, 2] }[ui.day], hrs = ['12', '1', '2', '3', '5', '6', '7', '8', '9', '10'];
    return `<h1>Tonight so far</h1><p class="sub">Measured by the simulation since 6:15 PM.</p><div class="panel"><div class="facts"><div><strong>${S.covers}</strong><span>guests seated</span></div><div><strong>${mins(avg(S.menu))}</strong><span>average wait for a menu</span></div><div><strong>${mins(avg(S.serve))}</strong><span>average order to food</span></div><div><strong>${mins(avg(S.stay))}</strong><span>average time at a table</span></div><div><strong>${rs(S.sales)}</strong><span>billed in Petpooja</span></div></div></div>
    <div class="addon"><h2>Optional extras</h2><p>Example figures. Each can be added later, once the core system is running.</p></div>
    <div class="two"><div class="panel"><h2>Floor staff needed per hour</h2><p>Predicted from past days. The first forecast needs about a week of your data.</p><div class="seg" role="group" aria-label="Day type">${['Normal', 'Festival', 'Event'].map(d => `<button data-day="${d}" aria-pressed="${ui.day === d}">${d}</button>`).join('')}</div><div class="cols">${need.map((n, i) => `<div title="${hrs[i]} PM: ${n} staff">${n}<i style="height:${n * 10}%"></i></div>`).join('')}</div><div class="axis">${hrs.map(h => `<span>${h} PM</span>`).join('')}</div></div>
    <div class="panel"><h2>Stock left</h2><p>Days until each item runs out at the current pace.</p>${[['Paneer', 1], ['Chicken', 2], ['Basmati rice', 6], ['Cooking oil', 8], ['Onion', 4], ['Milk', 1]].map(([l, d]) => hb(l, d, 10, `${d} day${d > 1 ? 's' : ''}`, d < 2 ? 'low' : '')).join('')}</div></div>
    <div class="two"><div class="panel"><h2>Food waste this week</h2><p>Also available for each table.</p>${[['Monday', 3.1], ['Tuesday', 2.6], ['Wednesday', 2.9], ['Thursday', 3.4], ['Friday', 4.8], ['Saturday', 6.2], ['Sunday', 5.7]].map(([l, d]) => hb(l, d, 7, `${d} kg`)).join('')}</div>
    <div class="panel"><h2>Where each ₹100 goes</h2><p>Sales from Petpooja set against your costs. Only the owner sees this by default.</p>${[['Ingredients', 34], ['Staff', 22], ['Rent and power', 17], ['Waste', 4], ['Other', 8], ['Profit', 15]].map(([l, d]) => hb(l, d, 40, `₹${d}`)).join('')}</div></div>
    <div class="panel"><h2>Guest feedback</h2><p>Guests scan a code after paying. Complaints reach you before they reach a public review.</p>${[['Food', 4.6], ['Service', 4.1], ['Waiting time', 3.7]].map(([l, d]) => hb(l, d, 5, `${d} of 5`)).join('')}</div>`;
  },
  access() {
    const ks = Object.keys(VIEWS).filter(k => k !== 'access');
    return `<h1>Who can see what</h1><p class="sub">You hold full control. Change a switch, then use “View as” at the top to see exactly what that person gets.</p><div class="panel"><table><tr><th>Section</th><th>Owner</th><th>Manager</th><th>Waiter</th></tr>${ks.map(k => `<tr><td>${VIEWS[k]}</td><td><input type="checkbox" checked disabled aria-label="Owner, ${VIEWS[k]}"></td>${['manager', 'waiter'].map(r => `<td><input type="checkbox" data-perm="${r}.${k}" ${perms[r][k] ? 'checked' : ''} aria-label="${r}, ${VIEWS[k]}"></td>`).join('')}</tr>`).join('')}<tr><td>Access settings</td><td><input type="checkbox" checked disabled aria-label="Owner, access settings"></td><td>Owner only</td><td>Owner only</td></tr></table></div>
    <div class="panel"><h2>How it fits your restaurant</h2><p>Planned setup. Nothing in this demo is connected to a real camera or a real Petpooja account.</p><div class="flow"><div><h3>Your CCTV</h3><p>The cameras you already have, read over your own LAN or WiFi.</p></div><div><h3>Petpooja stays</h3><p>Billing, reports and waiter order entry do not change. Orders are read from it.</p></div><div><h3>Your own server</h3><p>A private server matches staff, tables and orders, and decides when to alert.</p></div><div><h3>Phone and laptop</h3><p>iPhone, Android and any browser. Each person sees only their role.</p></div></div></div>
    <div class="panel"><h2>What we left out on purpose</h2><p style="margin:0">No QR ordering and no replacement billing. Waiters verify every order, as you prefer.</p></div>`;
  },
};

function renderSheet() {
  const el = $('#sheet'), s = ui.sheet; el.hidden = !s; if (!s) return;
  if (s.table) {
    const T = sim.table(s.table), d = sim.occupied(T), st = [['seated', 'Guests seated'], ['menu', 'Menu given'], ['ordered', 'Order entered in Petpooja'], ['served', 'Food served'], ['billed', 'Bill paid']];
    morph(el, `<button class="x" data-close aria-label="Close">×</button><h2>Table ${T.id}${d ? `, ${mins(seatedFor(T))}` : ''}</h2><p>${STAGE_TEXT[T.stage]}. ${sim.waiterOf(T).name} looks after this table.</p>${d ? `<h3>This visit</h3><ol class="steps">${st.map(([k, l]) => `<li class="${T.times[k] ? 'd' : ''}">${l}<span>${T.times[k] ? clock(T.times[k]) : ''}</span></li>`).join('')}</ol>` : ''}${T.order ? `<h3>KOT ${T.order.kot}, entered by ${T.order.by}</h3>${T.order.items.map(i => `<div class="bill"><span>${i.qty} × ${i.name}</span><span>${rs(i.qty * i.rate)}</span></div>`).join('')}<div class="bill t"><span>Total</span><span>${rs(T.order.total)}</span></div>` : ''}`);
  } else {
    const p = sim.person(s.staff);
    morph(el, `<button class="x" data-close aria-label="Close">×</button><h2>${p.name}</h2><p>${p.role}${p.section.length ? `, tables ${p.section.join(', ')}` : ''}</p><h3 class="${sTone(p)}"><span class="pill">${sText(p)}</span></h3><p>${p.label}</p><h3>This shift</h3><div class="bill"><span>Time on a task</span><b>${pct(p)}%</b></div><div class="bill"><span>Working</span><b>${mins(p.worked)}</b></div><div class="bill"><span>Idle</span><b>${mins(p.idled)}</b></div><div class="bill"><span>Tasks finished</span><b>${p.done}</b></div>${p.floor ? `<div class="acts"><button class="btn" data-nudge="${p.id}" ${p.state !== 'idle' ? 'disabled' : ''}>${p.state === 'idle' ? `Nudge ${p.name}` : 'No nudge needed'}</button><button class="btn alt" data-break="${p.id}">${p.onBreak ? 'End break' : 'Start break'}</button></div>` : ''}`);
  }
}
function renderFeeds() {
  if (!scene || ui.view !== 'cameras') return morph($('#feeds'), '');
  morph($('#feeds'), scene.feedRects().map(f => `<button class="feed" data-feed="${f.i}" style="left:${f.x}px;top:${f.y}px;width:${f.w}px;height:${f.h}px"><b>${CAMS[f.i].name}</b><span>${scene.solo == null ? `Simulated, ${clock(sim.t)}` : 'Back to all cameras'}</span></button>`).join(''));
}
function render() {
  const live = ui.view === 'live' || ui.view === 'cameras';
  $('#clock').textContent = clock(sim.t);
  const open = sim.alerts.filter(a => visible(a) && a.level !== 'info' && !a.resolved).length;
  morph($('#nav'), Object.keys(VIEWS).filter(k => can(k) && (k !== 'access' || ui.role === 'owner')).map(k => `<button data-view="${k}" ${ui.view === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 22 22" aria-hidden="true">${ICON[k]}</svg><span>${k === 'live' ? 'Floor' : VIEWS[k]}</span>${k === 'alerts' && open ? `<i>${open}</i>` : ''}</button>`).join(''));
  if (live) { renderLive(); renderFeeds(); } else morph($('#page'), PAGES[ui.view]());
  renderSheet();
}
function go(view) {
  if (!can(view)) view = Object.keys(VIEWS).find(can) || 'alerts';
  const changed = ui.view !== view; ui.view = view; const live = view === 'live' || view === 'cameras';
  $('#live').hidden = !live; $('#page').hidden = live; const st = $('#stage'); st.classList.toggle('cctv', view === 'cameras'); st.classList.remove('solo');
  if (scene) { scene.solo = null; scene.setMode(view === 'cameras' ? 'cctv' : 'floor'); if (live) scene.resize(); }
  if (view === 'cameras') $('#intro').hidden = true;
  if (changed) $('#main').scrollTop = 0; render();
}
function controls() {
  $('#pause').innerHTML = ui.paused ? '<svg viewBox="0 0 16 16"><path d="M4 2v12l10-6z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 16 16"><path d="M3 2h3.500v12H3zM9.500 2H13v12H9.500z" fill="currentColor"/></svg>';
  $('#pause').setAttribute('aria-label', ui.paused ? 'Resume simulation' : 'Pause simulation');
  document.querySelectorAll('#speed button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.speed === ui.speed));
}
function open(sheet) {
  ui.sheet = sheet; renderSheet(); if (!scene || ui.view !== 'live') return;
  const p = sheet.table ? sim.table(sheet.table) : sim.person(sheet.staff); scene.focus(p.x, p.z);
}
function setRole(r) { ui.role = r; $('#role').value = r; ui.sheet = null; go(r === 'waiter' ? 'tables' : ui.view); }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.view) { ui.sheet = null; go(d.view); } else if (d.table) open({ table: +d.table }); else if (d.staff) open({ staff: d.staff });
  else if (d.nudge) { sim.nudge(d.nudge); render(); } else if (d.break) { sim.setBreak(d.break, !sim.person(d.break).onBreak); render(); }
  else if ('close' in d) { ui.sheet = null; renderSheet(); } else if (d.filter) { ui.filter = d.filter; render(); } else if (d.day) { ui.day = d.day; render(); }
  else if (d.speed) { ui.speed = +d.speed; ui.paused = false; controls(); }
  else if (d.feed) { scene.solo = scene.solo == null ? +d.feed : null; $('#stage').classList.toggle('solo', scene.solo != null); scene.resize(); renderFeeds(); }
  else if (b.id === 'pause') { ui.paused = !ui.paused; controls(); } else if (b.id === 'reset') { ui.sheet = null; renderSheet(); scene?.home(); }
  else if (b.id === 'play' || b.id === 'play2') tour.start(); else if (b.id === 'explore') $('#intro').hidden = true;
  else if (d.tour) tour[d.tour]();
});
document.addEventListener('input', e => {
  const d = e.target.dataset; if (d.rule) sim.rules[d.rule] = +e.target.value; else if (d.push) push[d.push] = e.target.checked;
  else if (d.perm) { const [r, k] = d.perm.split('.'); perms[r][k] = e.target.checked; } else if (e.target.id === 'role') return setRole(e.target.value); else return; render();
});
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (ui.sheet) { ui.sheet = null; renderSheet(); } else if (tour.on) tour.exit(); });

// Banner notifications: on phones always, on laptops when the phone panel is not on screen.
let lastToast = 0;
sim.on(a => {
  const small = innerWidth < 900; if (!visible(a) || a.kind === 'order' || sim.skipping || (!small && ['live', 'cameras'].includes(ui.view))) return;
  if (a.level === 'info' && ((small && ui.sheet) || performance.now() - lastToast < 2500)) return; lastToast = performance.now();
  const t = document.createElement('div'); t.innerHTML = note(a, false); const n = t.firstElementChild; $('#toasts').prepend(n); [...$('#toasts').children].slice(small ? 1 : 2).forEach(x => x.remove()); setTimeout(() => n.remove(), 4200);
  if (a.level === 'crit' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(120);
});

// Guided demo. Each step sets something up, waits for it to really happen in the simulation, then moves on.
const tour = {
  on: false, i: 0,
  steps: [
    { t: 'Your whole floor on one screen', p: 'Green rings mean staff are working. Every table shows how long guests have been seated. The line at the top tells you if anything needs you.', in() { go('live'); scene?.home(); }, spot: '.livehead', ms: 8000 },
    { t: 'Guests walk in', p: () => `A group of four is heading to table ${tour.T.id}. The camera notices them sit down and the timer starts by itself.`, in() { const T = tour.T = sim.freeTable(); T.held = true; sim.spawn(T.id, 4); scene?.focus(T.x, T.z); }, until: () => tour.T.times.seated, speed: 2, ms: 6000 },
    { t: 'Menu given, and you know it', p: 'As soon as a waiter reaches the table with the menu, your phone gets a notification. If nobody comes within 4 minutes, you get a warning instead.', until: () => tour.T.times.menu, speed: 2, spot: '#phone', ms: 7000 },
    { t: 'The waiter still takes the order', p: 'Orders are entered in Petpooja exactly as today. The system reads the order and links it to the table.', in() { ui.sheet = { table: tour.T.id }; scene?.focus(tour.T.x, tour.T.z); }, until: () => tour.T.times.ordered, speed: 4, spot: '#sheet', ms: 7500 },
    { t: 'Food served', p: 'We are speeding up the cooking time. When the plates reach the table, you get a notification with how long it took.', in() { ui.sheet = null; }, spot: '#phone', until: () => tour.T.times.served, speed: 12, ms: 6500 },
    { t: 'Someone is standing idle', p: 'Karthik has had no task for 5 minutes. You did not have to watch a camera to find out. The alert also says if a table is waiting.', in() { sim.forceIdle('karthik'); const k = sim.person('karthik'); scene?.focus(k.home[0], k.home[1] + 1); }, until: () => sim.alerts.some(a => a.staff === 'karthik' && !a.resolved), speed: 2, spot: '#phone', ms: 8500 },
    { t: 'One tap gets them moving', p: 'A nudge goes to Karthik’s phone. Watch Karthik leave the station and head for a table. The alert closes by itself.', in() { sim.nudge('karthik'); }, until: () => sim.person('karthik').state === 'working', speed: 1, ms: 7500 },
    { t: 'The same cameras, now doing the watching', p: 'Your existing CCTV feeds, with each staff member marked as working or idle. Tap a feed to enlarge it.', in() { go('cameras'); }, ms: 8500 },
    { t: 'How long has each table been seated?', p: 'Every table on one timeline, with menu, order and food marked. Anything past your limit turns red.', in() { go('tables'); }, ms: 8000 },
    { t: 'The full shift for every person', p: 'Green is working, yellow is idle. Breaks are separate, so the numbers stay fair when you talk to your team.', in() { go('staff'); }, ms: 8000 },
    { t: 'You control who sees what', p: 'You are the super admin. Switch off a section for the manager or waiters and it disappears for them.', in() { go('access'); }, ms: 7500 },
    { t: 'This is what a waiter sees', p: 'Only Meena’s own tables and alerts. No cameras, no staff records, no sales.', in() { setRole('waiter'); }, spot: '#nav', ms: 7500 },
    { t: 'Now try it yourself', p: 'Tap a table, send a nudge, change the alert limits, or switch roles at the top. The restaurant keeps running.', in() { setRole('owner'); go('live'); scene?.home(); }, last: true, ms: 0 },
  ],
  start() { this.on = true; document.body.classList.add('touring'); this.keep = [ui.speed, ui.role]; ui.paused = false; ui.sheet = null; if (ui.role !== 'owner') setRole('owner'); Object.assign(push, { idle: true, menu: true, served: true }); $('#intro').hidden = true; this.i = -1; this.next(); },
  next() {
    const c = this.steps[this.i]; if (c) { if (c.until && !c.until()) { sim.skipping = true; sim.skipUntil(c.until); sim.skipping = false; } c.out?.(); }
    document.querySelectorAll('.spot').forEach(n => n.classList.remove('spot'));
    const s = this.steps[++this.i]; if (!s) return this.exit();
    this.ms = 0; if (this.T && this.i > 5) this.T.held = false; s.in?.(); render(); if (s.spot) $(s.spot)?.classList.add('spot'); $('#tour').hidden = false;
    if (innerWidth < 900 && ['live', 'cameras'].includes(ui.view)) $('#main').scrollTop = 0; this.draw();
  },
  draw() {
    const s = this.steps[this.i], n = this.steps.length;
    morph($('#tour'), `<button class="x" data-tour="exit" aria-label="Close demo">×</button><h2>${s.t}</h2><p>${typeof s.p === 'function' ? s.p() : s.p}</p><div class="bar"><i style="width:${s.last ? 100 : Math.min(100, this.ms / s.ms * 100).toFixed(0)}%"></i></div><footer>${s.last ? '<button class="play" data-tour="exit">Explore</button><button class="ghost" data-tour="start">Play again</button>' : `<button class="play" data-tour="next">Next</button><button class="ghost" data-tour="hold">${this.held ? 'Continue' : 'Hold here'}</button>`}<span>${this.i + 1} of ${n}</span></footer>`);
  },
  hold() { this.held = !this.held; this.draw(); },
  tick(ms) { const s = this.steps[this.i]; if (s.last || this.held) return; this.ms += ms; if (this.ms >= s.ms && (!s.until || s.until())) this.next(); else this.draw(); },
  speed() { const s = this.steps[this.i]; return s.until && !s.until() ? s.speed || 1 : 1; },
  exit() { this.on = this.held = false; document.body.classList.remove('touring'); if (this.T) this.T.held = false; $('#tour').hidden = true; document.querySelectorAll('.spot').forEach(n => n.classList.remove('spot')); if (ui.role !== 'owner') setRole('owner'); render(); },
};

// 3D stage
let CAMS = [];
const tags = new Map();
function tag(key, data) { let e = tags.get(key); if (!e) { e = document.createElement('button'); e.dataset[data[0]] = data[1]; $('#labels').append(e); tags.set(key, e); } return e; }
function placeTags(text) {
  const put = (e, x, y, z) => { const [a, b] = scene.project(x, y, z); e.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px) translate(-50%,-100%)`; };
  for (const T of sim.tables) { const e = tag(`t${T.id}`, ['table', T.id]); if (text) { const c = `tag ${tone(T)}`; if (e.className !== c) e.className = c; const h = `<b>T${T.id}</b>${sim.occupied(T) ? mins(seatedFor(T)) : T.stage === 'dirty' ? 'Cleaning' : 'Free'}`; if (e._h !== h) e.innerHTML = e._h = h; } put(e, T.x, 1.15, T.z); }
  for (const s of crew()) { const e = tag(s.id, ['staff', s.id]), bad = s.state === 'idle' && s.flag; if (text) { e.className = `tag who ${bad ? 'idle' : s.state === 'idle' ? 'rest' : ''}`; e.textContent = bad ? `${s.name}, idle ${mins(idleFor(s))}` : s.name; } put(e, s.x, bad ? 2.5 : 2.1, s.z); }
}
let last = performance.now(), uiAt = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  const sp = ui.paused ? 0 : tour.on ? tour.speed() : ui.speed; if (sp) sim.advance(real * RATE * sp);
  const text = now - uiAt > 250; if (text) { const d = now - uiAt; uiAt = now; render(); if (tour.on) tour.tick(Math.min(d, 400)); }
  if (scene && (ui.view === 'live' || ui.view === 'cameras')) { scene.sync(real, sp, tone); scene.render(real); if (ui.view === 'live') placeTags(text); }
  requestAnimationFrame(frame);
}
$('#legend').innerHTML = '<span class="ok"><i></i>On track</span><span class="wait"><i></i>Needs service</span><span class="over"><i></i>Too long</span><span class="free"><i></i>Free</span>';
controls(); render(); requestAnimationFrame(frame);
try {
  const m = await import('./scene.js'); CAMS = m.CAMS; scene = new m.FloorScene($('#gl'), $('#overlay'), sim); scene.setMode(ui.view === 'cameras' ? 'cctv' : 'floor');
} catch (err) { console.error('3D view unavailable:', err); $('#stage').classList.add('nogl'); }
if (new URLSearchParams(location.search).has('demo')) tour.start();
window.__fw = { sim, ui, tour, go, setRole };
