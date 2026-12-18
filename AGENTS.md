Project: "RakinaZ — Clinical Calculators". Offline-first PWA, React+TypeScript+Vite, GitHub Pages.
Hard rules:
- No backend, analytics, external API, drug database, dosing calculator, prescription generator, patient data storage/export.
- Clinical inputs and results live in memory only. localStorage may hold ONLY unit preference, favourite calculator IDs, last 10 calculator IDs.
- SI units by default, conventional optional. Explicit unit selector on every input. Never guess a unit. All conversion through one central registry. Calculate in canonical units with decimal.js. Echo canonical inputs back.
- Never invent a formula, coefficient, range or boundary. Every calculator has a JSON definition and is disabled unless status is "enabled".
- Release gate: a calculator is enabled only if source verified + tests pass + a named reviewer sign-off exists in the register. The build must fail if an enabled calculator lacks these.
- No clinical citations on calculator screens (method/version and safety warnings only). Details go on the Information screen.
- Show "Ready for offline use" only after the service worker confirms precache. No always-on offline badge.
- Estimated weight must never feed another calculator.
Before each task: state files you will change. After: run `npm run lint && npm test && npm run build`.
