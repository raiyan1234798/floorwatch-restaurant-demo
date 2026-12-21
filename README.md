# FloorWatch: restaurant management demo

An interactive demo of a complete restaurant management system, built around live camera video checked by AI in the browser.

The camera video is free stock footage. Staff, tables, bills and money are simulated sample data. No real cameras, people or payments are connected.

- **Today:** a short list of what needs attention, each with a one-tap fix
- **Live cameras:** a 16-camera CCTV wall for an Indian restaurant (halls, tables, meals hall, tea, snacks, sweets and parcel counters, kitchens, billing, outside) with camera name, date and time on each feed, and a big view for one camera. An object detector (EfficientDet-Lite2 through MediaPipe) runs in the browser and finds guests, staff, plates, cups and food, shows each table's stage, estimates food left on plates, and saves short video clips and photos. "Use my camera" runs the same check on the device camera.
- **Food waste:** plate checks from the camera, money and weight lost, and the dishes wasted most
- **Service:** order taking, parcels, kitchen, billing with GST and discount, bookings
- **Office:** menu and recipe cost, stock, bills to pay, payroll with attendance, accounts
- **Owner:** insights and access control for manager, captain and waiter

Press "Play demo", or add `?demo=1` to the link, for a guided tour of a little over two minutes.
Run locally with `python3 -m http.server`, then open http://localhost:8000. There is no build step. Changes are saved in the browser only.

| File | Purpose |
|---|---|
| `js/sim.js` | Restaurant simulation and alert rules, no DOM |
| `js/cams.js` | Camera video, object detection, tracking, table stage, food left, clips |
| `js/office.js` | Orders, bills, stock, payroll and accounts |
| `js/app.js` | Dashboard, roles, notifications and guided demo |

MediaPipe Tasks Vision and the EfficientDet-Lite2 model are bundled in `vendor/mediapipe/` under the Apache 2.0 licence. Video clips are from Mixkit, Coverr and Wikimedia Commons, see `clips/CREDITS.txt`.
