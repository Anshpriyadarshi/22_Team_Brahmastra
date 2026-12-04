# Tech stack

| Layer | Technology | Why |
|---|---|---|
| Structure | HTML5, 6 pages | The team knows it. Dashboard tabs are sections switched by the URL hash. |
| Style | CSS3 with custom properties | One token set for light and dark. Grid and Flexbox. No framework. |
| Logic | Vanilla JavaScript (ES5 style, plain functions) | Readable for first-year students. One global `CS` object instead of modules, so no build tool is needed. |
| Animation | GSAP + ScrollTrigger, Anime.js | See LIBRARIES.md. |
| Maps | Leaflet + OpenStreetMap tiles | Free, no key. |
| Routing | OSRM public server | Road distance and time, no key. Optional, with estimate fallback. |
| Charts | Chart.js | Simple API. |
| Data | JSON + `data/dataset.js` | JSON for the team, `dataset.js` so it also works without a server. |
| State | LocalStorage, SessionStorage | No backend needed for a demo. |
| Dev server | `tools/serve.py` (Python standard library) | Serves static files with no-cache headers. Not a backend. |
| Tests | Node.js script `tests/run-tests.js` | Runs the browser files with `vm`. Node is only a test runner. |
| Icons | Original inline SVG (`CS.ui.icon`) | No icon library needed. |

Not used, as required: React, Vue, Angular, TypeScript, Tailwind, Bootstrap, any backend or database, Firebase, Three.js, AI services.
