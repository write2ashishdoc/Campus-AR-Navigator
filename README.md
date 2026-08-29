# Campus WebAR Navigator

A static, browser-based AR wayfinding app for a college campus. Scan a QR
code at a physical checkpoint, pick a destination, and get an AR-overlaid
direction. No backend, database, login, or admin panel — see
`Campus_WebAR_Project_Specification.md` for the full design spec this
implementation follows.

## How it works (quick summary)

- Every page is plain HTML/CSS/JavaScript. Data lives in `data/*.json`.
- The URL query string (`?checkpoint=...&destination=...`) is the entire
  "state" of the app — this is what a printed QR code encodes.
- `index.html` → checkpoint landing page + destination menu.
- `ar.html` → AR camera view: a plain `getUserMedia()` video feed with a
  transparent A-Frame scene (3D directional arrow) layered on top, plus an
  HTML instruction overlay.
- `fallback.html` → the same route info as plain text, no camera used.
- **Compy**, the compass-character guide (`js/guide.js` + `css/guide.css`),
  appears on all three pages: introducing nearby destinations with a
  tap-to-advance dialogue on the landing page, walking beside the arrow and
  narrating each step in the AR view, and celebrating on arrival. It's
  built entirely from CSS (no image/sprite files) — see "Compy, the guide
  character" below.
- Every JS file under `js/` is commented to explain what it does and why —
  start with `js/app.js` (index.html's controller) if you're new to the code.

## Running it locally

Because the pages use `fetch()` to load the JSON files, you **must** serve
them over `http://` — opening `index.html` directly from disk
(`file://...`) will fail with a CORS/fetch error in most browsers.

Any static file server works. For example, with Node.js installed:

```bash
npx serve .
# or
npx http-server .
```

Then open the printed local URL, e.g. `http://localhost:3000/?checkpoint=main-gate`.

To test on your **phone** (needed for the actual AR camera view), your
phone and computer must be on the same Wi-Fi, and you generally need HTTPS
for camera access on a real device — the easiest way to get that while
developing is to just deploy to Netlify (see below) and test the live URL.

## Testing different screens without a QR code

Just edit the URL query string manually:

| URL | What it shows |
|---|---|
| `/?checkpoint=main-gate` | Landing page at Main Gate |
| `/?checkpoint=library` | Landing page at the Library (shows its info card too) |
| `/ar.html?checkpoint=main-gate&destination=library` | AR direction screen |
| `/fallback.html?checkpoint=main-gate&destination=library` | Text/map fallback |

## Editing campus data

All content lives in `data/`:

- `campus.json` — the list of checkpoints (junctions + destinations).
- `destinations.json` — the menu of selectable destination places.
- `routes.json` — one entry per checkpoint→destination hop, with the
  instruction text, distance, and direction (`forward`/`left`/`right`/`back`).

Edit these files, commit, and redeploy — there's no database to migrate.

## Compy, the guide character

Compy lives in two files:

- `js/guide.js` exports `mountGuide(container, { state })`, which builds
  the character's DOM and returns a small controller: `say(text)` for one
  line, `sayQueue(lines)` for a tap-to-advance sequence (used on the
  landing page's destination tour), and `setState("idle"|"walk"|"celebrate")`
  to switch its animation.
- `css/guide.css` draws the character (a compass motif: circular body,
  N/E/S/W ticks, a wobbling needle, animated legs/arms) purely in CSS, and
  defines the walk-cycle/idle-bob/celebrate-jump keyframe animations.

Compy's dialogue content comes straight from the JSON data — no separate
script to maintain:

- `data/destinations.json`'s `intro` field is what Compy says about each
  place during the landing-page tour.
- `data/campus.json`'s `guideNote` field (junction checkpoints only) is
  Compy's greeting while standing at that waypoint.
- Arrival lines reuse each destination checkpoint's existing `description`
  field from `campus.json`.

To change what Compy says, edit those JSON fields — no JS changes needed.

## Deploying to Netlify

**Option A — Netlify CLI (from this folder):**

```bash
npm install -g netlify-cli   # one-time
netlify login                # opens a browser to authorize
netlify deploy --prod
```

When prompted, set the publish directory to `.` (the project root — see
`netlify.toml`, which already sets this for you).

**Option B — Drag and drop:**

1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag this entire project folder onto the page.
3. Netlify gives you a live HTTPS URL immediately.

**Option C — Git-connected site:**

1. Push this repository to GitHub.
2. In Netlify, "Add new site" → "Import an existing project" → pick the repo.
3. Build command: leave blank. Publish directory: `.`

## Generating QR codes

Once deployed, create a QR code for each checkpoint pointing at, e.g.:

```
https://your-site.netlify.app/?checkpoint=main-gate
https://your-site.netlify.app/?checkpoint=admin-junction
https://your-site.netlify.app/?checkpoint=library
```

Any offline/online QR generator works (see spec section 24). Print each
code with the location name and a short instruction line.

## Scope of this build

This implementation covers the spec's MVP ("must have") feature set:
QR-code entry, current-location display, destination menu, AR direction
view, building info cards, static JSON data, mobile-responsive UI, and the
plain map/text fallback. It ships with the spec's sample "Example College
Campus" data and code-only placeholders (A-Frame primitive shapes, emoji
icons) instead of real photos/3D models — swap in real assets and campus
data in `data/*.json` and the CSS as needed. MindAR image tracking, AR.js
marker mode, language toggle, accessibility modes, GPS, and audio are
documented in the spec as later enhancements and are not included here.

Beyond the spec's MVP list, this build also adds **Compy**, an animated
guide character present across all three pages (see "Compy, the guide
character" above) — a later addition to make the experience more
interactive, not part of the original spec document.
