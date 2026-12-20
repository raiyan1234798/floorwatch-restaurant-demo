# FloorWatch: restaurant management demo

An interactive demo of a complete restaurant management system, built around a live 3D model of a two-storey restaurant.

Everything is simulated sample data. No real cameras, people or payments are connected.

- **Today:** a short list of what needs attention, each with a one-tap fix
- **Live:** 3D floor in real time, four simulated CCTV feeds, table timers, staff activity, alerts
- **Service:** order taking, parcels, kitchen, billing with GST and discount, bookings
- **Office:** menu and recipe cost, stock, bills to pay, payroll with attendance, accounts
- **Owner:** insights and access control for manager, captain and waiter

Press "Play demo", or add `?demo=1` to the link, for a guided tour of a little over two minutes.
Run locally with `python3 -m http.server`, then open http://localhost:8000. There is no build step. Changes are saved in the browser only.

| File | Purpose |
|---|---|
| `js/sim.js` | Restaurant simulation and alert rules, no DOM |
| `js/scene.js` | Three.js building, people and camera views |
| `js/office.js` | Orders, bills, stock, payroll and accounts |
| `js/app.js` | Dashboard, roles, notifications and guided demo |

Three.js r180 is bundled in `vendor/` under its MIT licence. Models are CC0, see `models/CREDITS.txt`.
