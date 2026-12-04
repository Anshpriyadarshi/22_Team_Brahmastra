# Libraries and the functions we use

All are pinned and stored in `assets/vendor/`, so the demo works offline (except map tiles and OSRM).

## GSAP 3.12.5 (animation)

- `gsap.to(el, {x: 100, duration: 1})`: animate to a value.
- `gsap.from` / `gsap.fromTo`: animate from a start value.
- `gsap.timeline()`: run tweens one after another. Used by the intro and the scroll story.
- `gsap.quickTo(el, "x")`: a reusable fast tween for the cursor and magnetic buttons.
- `gsap.matchMedia()`: different animations for desktop and phone.

## ScrollTrigger 3.12.5

- `gsap.registerPlugin(ScrollTrigger)` once per page.
- `scrollTrigger: { trigger, start: "top top", end: "+=260%", pin: true, scrub: 0.6 }`: ties a timeline to scrolling. `pin` holds the section in place, `scrub` follows the scroll bar.
- `ScrollTrigger.create({ toggleClass })`: lights up each "How it works" step.

## Anime.js 3.2.2

- `anime({ targets, strokeDashoffset: [anime.setDashoffset, 0] })`: draws an SVG line.
- `anime.path(svgPath)`: gives x, y and angle along a path so a cab can drive on it.
- `anime.stagger(100)`: delays each item a little more.

GSAP and Anime.js never animate the same property of the same element.

## Leaflet 1.9.4 (maps)

- `L.map(div).setView([lat, lng], zoom)`: create a map.
- `L.tileLayer(url, {attribution})`: OpenStreetMap tiles.
- `L.polyline([[lat, lng], ...])`: route line. `L.marker(latlng, {icon: L.divIcon({html})})`: our own HTML markers.
- `marker.setLatLng()` / `setIcon()`: move or restyle a cab without rebuilding the map.
- `map.fitBounds()`, `map.invalidateSize()` (needed when a hidden tab becomes visible).

## Chart.js 4.4.1

- `new Chart(canvas, {type: "bar", data, options})` once, then `chart.data = ...; chart.update("none")` to refresh without making a new chart.
- Colours are read from CSS tokens so charts follow the theme.

## OSRM (public demo server, no key)

`/route/v1/driving/lng,lat;lng,lat?overview=simplified&geometries=geojson`. Returns `routes[0].legs[i].distance` (m), `.duration` (s) and `geometry.coordinates` as `[lng, lat]`. Demo server only, no live traffic, low request volume: we send at most 2 at a time and cache results.

## Browser APIs

- `localStorage` (shared, survives restart), `sessionStorage` (per tab), `storage` event (other tabs changed something).
- `fetch` with `AbortController` (8 s timeout).
- `IntersectionObserver` (start a counter when visible).
