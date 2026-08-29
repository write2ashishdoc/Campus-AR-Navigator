// ---------------------------------------------------------------------------
// ui.js
//
// DOM-rendering helpers shared by index.html and fallback.html: turning
// plain JavaScript objects (checkpoints, destinations, routes) into the
// actual HTML elements the user sees and taps.
//
// Kept separate from data-service.js / route-service.js on purpose: those
// two files know about DATA, this file knows about the DOM. Splitting
// "what to show" from "how to fetch/compute it" is a common pattern that
// keeps each file small and focused on one job.
// ---------------------------------------------------------------------------

import { escapeHtml } from "./utils.js";

/**
 * Renders the "You are at ..." panel for the current checkpoint.
 *
 * @param {HTMLElement} container - element to render into.
 * @param {object} checkpoint - checkpoint record from campus.json.
 */
export function renderCurrentLocation(container, checkpoint) {
  if (!checkpoint) {
    container.innerHTML = `
      <div class="location-card location-card--error">
        <p class="location-card__title">Location not recognised</p>
        <p class="location-card__desc">This QR code / link is not configured for this campus yet.</p>
      </div>`;
    return;
  }

  container.innerHTML = `
    <div class="location-card">
      <p class="location-card__eyebrow">You are at</p>
      <h1 class="location-card__title">${escapeHtml(checkpoint.name)}</h1>
      <p class="location-card__desc">${escapeHtml(checkpoint.description)}</p>
    </div>`;
}

/**
 * Renders the destination menu as a grid of tappable buttons.
 *
 * Each button is a plain <a> link (not a JS click handler) so the page
 * works even before JavaScript event listeners attach, and so "long press
 * to copy link" / "open in new tab" keep working -- basic, free
 * accessibility wins of using real links instead of onClick-only buttons.
 *
 * @param {HTMLElement} container
 * @param {object[]} destinations - list of {id, name, icon}.
 * @param {(destinationId: string) => string} buildHref - given a
 *   destination id, returns the URL that button should link to. Passed in
 *   by the calling page so this module doesn't need to know about
 *   route-service.js at all.
 */
export function renderDestinationMenu(container, destinations, buildHref) {
  if (!destinations || destinations.length === 0) {
    container.innerHTML = `<p class="empty-state">No destinations are configured from this checkpoint yet.</p>`;
    return;
  }

  container.innerHTML = destinations
    .map(
      (destination) => `
        <a class="dest-btn" href="${buildHref(destination.id)}">
          <span class="dest-btn__icon" aria-hidden="true">${destination.icon || "📍"}</span>
          <span class="dest-btn__label">${escapeHtml(destination.name)}</span>
        </a>`
    )
    .join("");
}

/**
 * Renders the building/facility "information card" shown when the user has
 * arrived at (or is standing at) a destination-type checkpoint.
 * See section 6, "Building information card".
 *
 * @param {HTMLElement} container
 * @param {object} checkpoint - checkpoint record with a `details` object.
 */
export function renderInfoCard(container, checkpoint) {
  const details = checkpoint.details || {};
  const departments = (details.departments || []).map((d) => `<li>${escapeHtml(d)}</li>`).join("");

  container.innerHTML = `
    <div class="info-card">
      <h2 class="info-card__title">${escapeHtml(checkpoint.name)}</h2>
      <p class="info-card__desc">${escapeHtml(checkpoint.description)}</p>
      ${details.hours ? `<p class="info-card__row"><strong>Hours:</strong> ${escapeHtml(details.hours)}</p>` : ""}
      ${departments ? `<p class="info-card__row"><strong>Inside:</strong></p><ul class="info-card__list">${departments}</ul>` : ""}
      ${details.website ? `<a class="info-card__link" href="${escapeHtml(details.website)}" target="_blank" rel="noopener">Visit website</a>` : ""}
    </div>`;
}

/**
 * Renders a full-width status/error message, used for loading states,
 * "route not found", "invalid checkpoint", etc. (section 18, error table).
 *
 * @param {HTMLElement} container
 * @param {string} message
 * @param {"info"|"error"} [tone]
 */
export function renderStatus(container, message, tone = "info") {
  container.innerHTML = `<p class="status status--${tone}">${escapeHtml(message)}</p>`;
}
