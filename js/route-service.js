// ---------------------------------------------------------------------------
// route-service.js
//
// Contains the "wayfinding logic": given where the user currently is
// (fromCheckpointId) and where they want to go (destinationId), work out
// what single instruction to show next, and build the links used to move
// between pages of the app.
//
// This module does NOT touch the DOM. It is pure data-in/data-out logic,
// which makes it easy to reason about and (in a real course project) unit
// test in isolation from the UI.
// ---------------------------------------------------------------------------

import { loadRouteData } from "./data-service.js";
import { buildUrl } from "./utils.js";

/**
 * Looks up the route entry that starts at `fromCheckpointId` and leads
 * toward `destinationId`. Because routes.json stores one entry PER HOP
 * (see the _comment in that file), this only ever returns the NEXT step,
 * never the whole multi-hop journey -- which mirrors how checkpoint-based
 * navigation actually works in the real world: the user re-scans a QR
 * code at every junction to get their next instruction.
 *
 * @param {string} fromCheckpointId
 * @param {string} destinationId
 * @returns {Promise<object|undefined>} the matching route record, or
 *   undefined if this campus has no defined path for that combination
 *   (see section 18 error table: "Route unavailable").
 */
export async function findRoute(fromCheckpointId, destinationId) {
  const { routes } = await loadRouteData();
  return routes.find(
    (route) =>
      route.fromCheckpointId === fromCheckpointId &&
      route.toDestinationId === destinationId
  );
}

/**
 * A route record can technically hold multiple ordered steps (the `steps`
 * array), even though the MVP data only ever fills in one. Reading via
 * this helper (rather than `route.steps[0]` scattered across the codebase)
 * means the app would keep working unchanged if a future route ever needed
 * more than one step between two checkpoints.
 *
 * @param {object} route - a route record as returned by findRoute().
 * @returns {object|undefined} the first (current) step to display.
 */
export function getCurrentRouteStep(route) {
  if (!route || !Array.isArray(route.steps) || route.steps.length === 0) {
    return undefined;
  }
  // Steps are sorted by `order` defensively, in case a JSON edit puts them
  // out of sequence.
  return [...route.steps].sort((a, b) => a.order - b.order)[0];
}

/**
 * Builds the link to the AR direction screen for a given checkpoint +
 * destination pair. Centralised here (rather than string-templated in the
 * UI code) so every page constructs this URL the exact same way.
 *
 * @param {string} checkpointId
 * @param {string} destinationId
 * @returns {string} e.g. "ar.html?checkpoint=main-gate&destination=library"
 */
export function buildArUrl(checkpointId, destinationId) {
  return buildUrl("ar.html", { checkpoint: checkpointId, destination: destinationId });
}

/**
 * Builds the link to the non-camera text/map fallback screen
 * (see section 13, "fallback.html").
 *
 * @param {string} checkpointId
 * @param {string} [destinationId]
 * @returns {string}
 */
export function buildFallbackUrl(checkpointId, destinationId) {
  const params = { checkpoint: checkpointId };
  if (destinationId) params.destination = destinationId;
  return buildUrl("fallback.html", params);
}

/**
 * Builds the link back to the landing page for a specific checkpoint.
 * Used by "Restart" / "Exit" controls on the AR and fallback screens.
 *
 * @param {string} checkpointId
 * @returns {string}
 */
export function buildHomeUrl(checkpointId) {
  return buildUrl("index.html", { checkpoint: checkpointId });
}
