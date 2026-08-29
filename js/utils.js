// ---------------------------------------------------------------------------
// utils.js
//
// Small, dependency-free helper functions shared by every page.
// Kept in its own file (instead of copy-pasted into each script) so that
// there is exactly one place to fix a bug or change behaviour.
//
// This file is loaded as an ES module (see the `type="module"` script tags
// in the HTML pages), which lets other files pull in only the functions
// they need with `import { fn } from "./utils.js"`.
// ---------------------------------------------------------------------------

/**
 * Reads a single value from the page's URL query string.
 *
 * Example: on "ar.html?checkpoint=main-gate&destination=library"
 *   getQueryValue("checkpoint")  -> "main-gate"
 *   getQueryValue("destination") -> "library"
 *   getQueryValue("missing")     -> null
 *
 * We centralise this because the ENTIRE app is driven by the QR code URL --
 * every page decides what to show based on these query parameters instead
 * of a login session or server request, since this project has no backend.
 *
 * @param {string} name - the query parameter name to read.
 * @returns {string|null}
 */
export function getQueryValue(name) {
  return new URLSearchParams(window.location.search).get(name);
}

/**
 * Builds a relative URL to another page of this static site, carrying the
 * given query parameters along. Using URLSearchParams (instead of manual
 * string concatenation) automatically URL-encodes values, which protects
 * against malformed links if a checkpoint/destination id ever contains a
 * special character.
 *
 * @param {string} page - target page, e.g. "ar.html".
 * @param {Object<string,string>} params - key/value pairs to attach as ?query.
 * @returns {string}
 */
export function buildUrl(page, params = {}) {
  const query = new URLSearchParams(params).toString();
  return query ? `${page}?${query}` : page;
}

/**
 * Escapes text before it is inserted into the page as HTML.
 *
 * Even though our data comes from local JSON files (not user input), the
 * checkpoint id is read from the URL, which IS user-controllable (anyone
 * can edit the address bar or print a fake QR code). If we ever echo that
 * value back into the page as raw HTML, this prevents a basic script-
 * injection (XSS) attack. Always prefer `textContent`/this helper over
 * `innerHTML` when the content originates from the URL.
 *
 * @param {string} value
 * @returns {string}
 */
export function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = String(value);
  return div.innerHTML;
}

/**
 * Detects whether the current browser can plausibly run the AR camera view.
 * Used to decide whether to show the "Start AR" button or push the user
 * straight to the text/map fallback (see section 21 of the spec: "Preconditions").
 *
 * @returns {boolean}
 */
export function isArCapable() {
  const hasCamera = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const hasWebGl = (() => {
    try {
      const canvas = document.createElement("canvas");
      return !!(canvas.getContext("webgl") || canvas.getContext("experimental-webgl"));
    } catch (e) {
      return false;
    }
  })();
  return hasCamera && hasWebGl;
}
