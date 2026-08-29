// ---------------------------------------------------------------------------
// app.js
//
// Controller script for index.html (the checkpoint "landing page").
// This is the FIRST script that runs when a QR code is scanned, so its job
// is simply:
//   1. Read `?checkpoint=...` from the URL (this is what the QR code encodes).
//   2. Load the checkpoint + its nearby destinations from the JSON data.
//   3. Render the "You are at ___" panel and the destination menu.
//   4. Wire each destination button to open ar.html with the right
//      ?checkpoint & ?destination combination.
//
// See section 13, "index.html: checkpoint landing page" in the spec.
// ---------------------------------------------------------------------------

import { getQueryValue } from "./utils.js";
import { getCheckpointById, getDestinationOptions } from "./data-service.js";
import { buildArUrl, buildFallbackUrl } from "./route-service.js";
import { renderCurrentLocation, renderDestinationMenu, renderInfoCard, renderStatus } from "./ui.js";
import { mountGuide } from "./guide.js";

// Grab the DOM containers once; every render*() call below just fills these in.
const locationContainer = document.getElementById("current-location");
const infoCardContainer = document.getElementById("info-card-slot");
const menuContainer = document.getElementById("destination-menu");
const fallbackLink = document.getElementById("fallback-link");
const guideContainer = document.getElementById("guide-slot");

async function init() {
  // Fall back to "main-gate" when the page is opened with no query string at
  // all (e.g. a developer just double-clicking index.html while testing) so
  // the app still demonstrates something instead of showing a blank error.
  const checkpointId = getQueryValue("checkpoint") || "main-gate";

  renderStatus(locationContainer, "Loading campus data...");

  let checkpoint;
  try {
    checkpoint = await getCheckpointById(checkpointId);
  } catch (error) {
    // Typically means data/campus.json failed to fetch (offline, bad path,
    // or the site was opened as a local file:// page where fetch() is
    // blocked by the browser -- a common student mistake, hence the tip).
    renderStatus(
      locationContainer,
      "Could not load campus data. If you opened this file directly from disk, please serve it over http:// / https:// instead (see README).",
      "error"
    );
    return;
  }

  if (!checkpoint) {
    // Section 18: "Invalid QR/checkpoint" -> friendly error + safe fallback.
    renderCurrentLocation(locationContainer, null);
    renderStatus(menuContainer, "Try scanning a valid campus QR code, or pick a starting point below.");
    return;
  }

  renderCurrentLocation(locationContainer, checkpoint);

  // If the scanned checkpoint is itself a destination (e.g. the user is
  // standing at the Library, not just passing through a junction), show its
  // information card right away -- see section 6, "Building information card"
  // and Flow 3 ("Destination Info Only") in the spec.
  if (checkpoint.type === "destination") {
    renderInfoCard(infoCardContainer, checkpoint);
  } else {
    infoCardContainer.innerHTML = "";
  }

  const destinations = await getDestinationOptions(checkpointId);
  renderDestinationMenu(menuContainer, destinations, (destinationId) =>
    buildArUrl(checkpointId, destinationId)
  );

  // The "plain map fallback" link (section 6, must-have) always stays
  // available in case the user's device/browser cannot run the AR camera
  // view, or they simply prefer a plain text route.
  fallbackLink.href = buildFallbackUrl(checkpointId);

  // Compy greets the user, then gives a short tap-to-advance tour of every
  // destination reachable from here -- this is what turns a plain "pick a
  // destination" menu into something closer to a game character
  // introducing the map, per the interactive-guide request this feature
  // implements.
  const guide = mountGuide(guideContainer, { state: checkpoint.type === "destination" ? "celebrate" : "idle" });
  guide.sayQueue(buildGuideIntroLines(checkpoint, destinations));
  if (checkpoint.type === "destination") {
    // Settle back into a normal idle pose after the arrival celebration --
    // the user hasn't started walking anywhere yet.
    setTimeout(() => guide.setState("idle"), 1200);
  }
}

/**
 * Builds Compy's landing-page dialogue: a greeting for the current
 * checkpoint, one line per nearby destination (using destinations.json's
 * `intro` field), and a closing prompt. Kept as a pure function (no DOM
 * access) so the dialogue content is easy to read and adjust on its own.
 *
 * @param {object} checkpoint - checkpoint record from campus.json.
 * @param {object[]} destinations - destination records from destinations.json.
 * @returns {string[]}
 */
function buildGuideIntroLines(checkpoint, destinations) {
  const lines = [];

  if (checkpoint.type === "destination") {
    // The user scanned a destination's own QR code -- greet them as having
    // arrived rather than re-explaining the place they're standing in.
    lines.push(`You're at ${checkpoint.name}! ${checkpoint.description}`);
  } else {
    lines.push(checkpoint.guideNote || `Hi, I'm Compy! You're at ${checkpoint.name}.`);
  }

  for (const destination of destinations) {
    lines.push(`${destination.icon} ${destination.name} -- ${destination.intro}`);
  }

  lines.push(
    destinations.length > 0
      ? "Pick a destination below and I'll walk you there!"
      : "I don't have any destinations mapped from here yet -- try the fallback map."
  );

  return lines;
}

init();
