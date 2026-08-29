// ---------------------------------------------------------------------------
// ar-app.js
//
// Controller script for ar.html (the AR direction screen). Responsibilities:
//   1. Read `?checkpoint=` and `?destination=` from the URL.
//   2. Look up the route step between them (route-service.js).
//   3. Show a "why we need the camera" permission gate FIRST, and only
//      mount the A-Frame/AR.js scene after the user taps "Start AR"
//      (section 17, "Camera permission experience").
//   4. Keep an HTML overlay (not 3D text) for the instruction, distance,
//      and controls, since flat HTML is far more readable on a phone than
//      3D-rendered text (section 15, "Instruction card").
// ---------------------------------------------------------------------------

import { getQueryValue, isArCapable } from "./utils.js";
import { getCheckpointById, getDestinationById } from "./data-service.js";
import { findRoute, getCurrentRouteStep, buildFallbackUrl, buildHomeUrl } from "./route-service.js";
import { mountArScene, applyDirection } from "./ar-scene.js";
import { renderStatus } from "./ui.js";

// DOM references, grabbed once.
const permissionGate = document.getElementById("permission-gate");
const sceneMount = document.getElementById("ar-scene-mount");
const overlay = document.getElementById("ar-overlay");
const startArBtn = document.getElementById("start-ar-btn");
const viewWithoutCameraBtn = document.getElementById("view-without-camera-btn");
const destinationLabel = document.getElementById("ar-destination-label");
const distanceLabel = document.getElementById("ar-distance-label");
const instructionLabel = document.getElementById("ar-instruction-label");
const progressLabel = document.getElementById("ar-progress-label");
const mapBtn = document.getElementById("ar-map-btn");
const restartBtn = document.getElementById("ar-restart-btn");
const statusContainer = document.getElementById("ar-status");

async function init() {
  const checkpointId = getQueryValue("checkpoint");
  const destinationId = getQueryValue("destination");

  if (!checkpointId || !destinationId) {
    renderStatus(statusContainer, "This AR link is missing a checkpoint or destination. Please scan a campus QR code.", "error");
    hide(permissionGate);
    return;
  }

  const [checkpoint, destination] = await Promise.all([
    getCheckpointById(checkpointId),
    getDestinationById(destinationId),
  ]);

  if (!checkpoint) {
    renderStatus(statusContainer, "This campus point is not configured.", "error");
    hide(permissionGate);
    return;
  }

  // Always keep the non-AR fallback link pointing at the right place, even
  // before the user decides whether to grant camera access.
  mapBtn.href = buildFallbackUrl(checkpointId, destinationId);
  restartBtn.href = buildHomeUrl(checkpointId);

  // Case 1: the user scanned the destination's own QR code -- they have
  // already arrived, so skip route-finding entirely and show the
  // "arrived" state (section 15 direction table: `arrived`).
  if (checkpointId === destinationId) {
    destinationLabel.textContent = destination ? destination.name : destinationId;
    setupPermissionGate(() => showArrivedScene());
    return;
  }

  // Case 2: look up the one-hop instruction from this checkpoint toward
  // the chosen destination.
  const route = await findRoute(checkpointId, destinationId);
  const step = getCurrentRouteStep(route);

  if (!step) {
    // Section 18: "Route unavailable" -> friendly message + safe fallback,
    // never a blank page.
    renderStatus(
      statusContainer,
      "A route from here to this destination is being added. Please use the map/text view for now.",
      "error"
    );
    hide(permissionGate);
    return;
  }

  destinationLabel.textContent = destination ? destination.name : destinationId;
  distanceLabel.textContent = step.distanceText;
  progressLabel.textContent = route.title;

  setupPermissionGate(() => showRouteScene(step));
}

/**
 * Wires the two permission-gate buttons and reveals the gate. Both AR and
 * non-AR entry points share this so the user always has a documented way
 * to bypass the camera (section 17 + accessibility requirement in section 17).
 *
 * @param {() => void} onStartAr - called after the user opts into the camera view.
 */
function setupPermissionGate(onStartAr) {
  show(permissionGate);

  if (!isArCapable()) {
    // Device/browser cannot plausibly run WebGL + camera -- don't even
    // offer the button (section 18: "Unsupported browser").
    startArBtn.disabled = true;
    startArBtn.textContent = "AR not supported on this device";
  } else {
    startArBtn.addEventListener("click", () => {
      hide(permissionGate);
      onStartAr();
    }, { once: true });
  }

  viewWithoutCameraBtn.addEventListener("click", () => {
    window.location.href = mapBtn.href;
  }, { once: true });
}

/**
 * Mounts the AR scene for a normal route step and populates the HTML
 * overlay with the matching instruction text.
 * @param {object} step - the current route step from routes.json.
 */
function showRouteScene(step) {
  mountArScene(sceneMount);
  const instructionText = applyDirection(step.direction);
  instructionLabel.textContent = step.instruction || instructionText;
  show(overlay);
}

/**
 * Mounts the AR scene in the "you have arrived" state (no directional
 * arrow, just a confirmation message) for when the scanned checkpoint IS
 * the chosen destination.
 */
function showArrivedScene() {
  mountArScene(sceneMount);
  applyDirection("arrived");
  distanceLabel.textContent = "0 m";
  instructionLabel.textContent = "You have arrived.";
  progressLabel.textContent = "Destination reached";
  show(overlay);
}

function show(el) {
  el.hidden = false;
}
function hide(el) {
  el.hidden = true;
}

init();
