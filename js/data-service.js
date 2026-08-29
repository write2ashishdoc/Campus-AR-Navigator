// ---------------------------------------------------------------------------
// data-service.js
//
// This module is the ONLY place that talks to the JSON "database" of the
// project. Because the app has no backend/API, our "database" is just a
// set of static .json files under /data, fetched over plain HTTP(S) like
// any other static asset (see section 9, "Static architecture").
//
// Keeping all fetch + lookup logic in one module means:
//  - Every other file asks THIS module for data, never fetches JSON itself.
//  - If the data source ever changes (e.g. to a real API), only this file
//    needs to change -- the rest of the app is unaffected.
//  - Data is cached in memory after the first load, so navigating between
//    pages/checkpoints does not re-download the same JSON repeatedly.
// ---------------------------------------------------------------------------

// In-memory cache. `null` means "not loaded yet". Because this module is
// imported once per page (ES modules are singletons), this cache is shared
// by every other script on that page.
let campusCache = null;
let routesCache = null;
let destinationsCache = null;

/**
 * Fetches a JSON file and parses it, throwing a descriptive error if the
 * request fails. All loader functions below build on this one helper.
 *
 * @param {string} path - relative path to the JSON file.
 * @returns {Promise<any>}
 */
async function loadJson(path) {
  const response = await fetch(path);

  if (!response.ok) {
    // A friendly, specific error message makes debugging much easier for
    // students than a generic "fetch failed" -- see section 18, "AR library
    // fails to load" / "No internet" fallback behaviour.
    throw new Error(`Unable to load ${path} (HTTP ${response.status})`);
  }

  return response.json();
}

/**
 * Loads and caches data/campus.json (the checkpoint list).
 * @returns {Promise<{campus: object, checkpoints: object[]}>}
 */
export async function loadCampusData() {
  if (!campusCache) {
    campusCache = await loadJson("data/campus.json");
  }
  return campusCache;
}

/**
 * Loads and caches data/routes.json (checkpoint-to-destination instructions).
 * @returns {Promise<{routes: object[]}>}
 */
export async function loadRouteData() {
  if (!routesCache) {
    routesCache = await loadJson("data/routes.json");
  }
  return routesCache;
}

/**
 * Loads and caches data/destinations.json (the menu of selectable places).
 * @returns {Promise<{destinations: object[]}>}
 */
export async function loadDestinationsData() {
  if (!destinationsCache) {
    destinationsCache = await loadJson("data/destinations.json");
  }
  return destinationsCache;
}

/**
 * Finds a single checkpoint record by its id.
 *
 * @param {string} id - checkpoint id, e.g. "main-gate" (comes from the
 *   `?checkpoint=` URL parameter that the printed QR code encodes).
 * @returns {Promise<object|undefined>}
 */
export async function getCheckpointById(id) {
  const { checkpoints } = await loadCampusData();
  return checkpoints.find((checkpoint) => checkpoint.id === id);
}

/**
 * Finds a single destination's display info (name/icon) by its id.
 * @param {string} id
 * @returns {Promise<object|undefined>}
 */
export async function getDestinationById(id) {
  const { destinations } = await loadDestinationsData();
  return destinations.find((destination) => destination.id === id);
}

/**
 * Builds the list of destinations that make sense to show in the menu for
 * a given checkpoint, by cross-referencing that checkpoint's
 * `nearbyDestinationIds` (from campus.json) against the full destination
 * catalogue (destinations.json). This is what section 6 calls the
 * "Destination selection" feature.
 *
 * @param {string} checkpointId
 * @returns {Promise<object[]>} destination objects the user can pick from.
 */
export async function getDestinationOptions(checkpointId) {
  const checkpoint = await getCheckpointById(checkpointId);
  if (!checkpoint) return [];

  const { destinations } = await loadDestinationsData();

  return checkpoint.nearbyDestinationIds
    .map((id) => destinations.find((destination) => destination.id === id))
    .filter(Boolean); // drop any id that doesn't resolve to a known destination
}
