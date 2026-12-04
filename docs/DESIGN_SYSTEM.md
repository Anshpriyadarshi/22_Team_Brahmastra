# Design system

Direction from the spec: neo-brutalist editorial, Swiss grid, monochrome concrete and charcoal, acid-lime accent. The UEXO image reference was **not in the workspace**, so these choices follow the written spec only.

## Colour tokens (`css/base.css`)

| Token | Light | Dark |
|---|---|---|
| `--bg` | #EAEAEA concrete | #111111 |
| `--surface` | #F5F5F5 | #1A1A1A |
| `--surface-2` | #D4D4D4 slab | #202020 charcoal |
| `--text` | #111111 | #EAEAEA |
| `--invert-bg` | #202020 | #EAEAEA |
| `--lime` | #DFFF00 | #DFFF00 |
| `--amber` / `--red` | #B97800 / #C4281C | #FFB938 / #FF7468 |

Lime is used for: the primary action, the current selection, the rider's own pickup, the selected route. Never for large body text on light backgrounds. Status always has text and a dot, not colour alone.

The saved theme is applied by an inline script in `<head>` before paint.

## Type

- **Space Grotesk 700**, tight tracking (-0.035em to -0.07em): headlines, numbers, the wordmark.
- **Manrope 400 to 800**: interface and body text.
- Scale with `clamp()`: `--step--1` to `--step-5`.

## Brand

- Mark: a route line bending into an "S", starting at a lime pickup dot and ending at a solid workplace block. Shared rides, one destination. Files: `assets/logos/` (light, dark, mark, favicon). Built in code by `CS.ui.logoMark()`.
- Wordmark: "Cab" bold, "Sense" regular, Space Grotesk.
- Taxi map marker: top view of a lime cab with a roof sign; a ring shows delay (amber) or off route (red dashed).

## Layout

- Landing: full-bleed sections that alternate concrete and charcoal, oversized type, an asymmetric 12-column grid. No identical card rows.
- Dashboards: dark side rail, concrete work area, map-first panels, compact stat grid with 2 px rules.
- Employee and driver: mobile-first single column with a bottom tab bar. Huge pickup time. Driver buttons are 64 px high.

## Motion

| What | Library |
|---|---|
| Opening animation timeline (masks, kinetic words, wipe), hero entrance, menu, kinetic headings, scroll story, magnetic buttons, cursor | GSAP + ScrollTrigger |
| Logo route draw in the opening, hero route drawing and moving cabs, monitor cab, alert counter | Anime.js |
| Cab movement on maps | Simulator + Leaflet `setLatLng` |
| Hovers | CSS |

Reduced motion: no intro, no pin, final states shown. Touch screens: no custom cursor.

## Imagery

The spec asks for monochrome taxi photography. **No photographs were supplied and none were downloaded**, so the site uses original SVG compositions (city routes, taxi markers) and an original SVG taxi collage in the opening animation. Add licensed photos to `assets/images/` to complete this.
