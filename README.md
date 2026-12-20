# FloorWatch: restaurant floor demo

An interactive demo of a restaurant monitoring system. A 12-table dinner service runs live in the browser: staff activity, table seating time, service alerts, simulated camera views and role-based access.

Everything is simulated. No real cameras, people or Petpooja account are connected.

- **Play the guided demo:** press "Play demo", or add `?demo=1` to the link. It takes about 90 seconds.
- **Run locally:** `python3 -m http.server`, then open http://localhost:8000. There is no build step.

| File | Purpose |
|---|---|
| `js/sim.js` | Restaurant simulation and alert rules, no DOM |
| `js/scene.js` | Three.js floor model and camera views |
| `js/app.js` | Dashboard, roles, notifications and guided demo |

Three.js r180 is bundled in `vendor/` under its MIT licence. Petpooja is a trademark of its owner; this project is not affiliated with it.
