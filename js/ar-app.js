// ---------------------------------------------------------------------------
// ar-app.js
//
// Controller script for ar.html (the AR direction screen). Responsibilities:
//   1. Read `?checkpoint=` and `?destination=` from the URL.
//   2. Look up the route step between them (route-service.js).
//   3. Show a "why we need the camera" permission gate FIRST, and only
//      request the camera after the user taps "Start AR" (section 17,
//      "Camera permission experience").
//   4. If the camera request fails (denied, no camera, blocked), show a
//      clear reason on the SAME screen with a working retry -- not a dead
//      end. This is the fix for the "asking for camera, then nothing
//      happens" bug: the previous version disabled the only button the
//      instant it was clicked and never re-enabled it or explained a
//      failure, so a denied/failed permission left the user stuck.
//   5. Keep an HTML overlay (not 3D text) for the instruction, distance,
//      and controls, since flat HTML is far more readable on a phone than
//      3D-rendered text (section 15, "Instruction card").
//   6. Drive Compy, the guide character (js/guide.js): idle + waiting on
//      the permission gate, walking and narrating each step once AR
//      starts, and celebrating on arrival.
// ---------------------------------------------------------------------------

import { getQueryValue, isArCapable } from "./utils.js";
import { getCheckpointById, getDestinationById } from "./data-service.js";
import { findRoute, getCurrentRouteStep, buildFallbackUrl, buildHomeUrl } from "./route-service.js";
import { startCamera, stopCamera, mountArScene, applyDirection } from "./ar-scene.js";
import { renderStatus } from "./ui.js";
import { mountGuide } from "./guide.js";

// DOM references, grabbed once.
const permissionGate = document.getElementById("permission-gate");
const permissionGateError = document.getElementById("permission-gate__error");
const cameraFeed = document.getElementById("camera-feed");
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
const guideGateContainer = document.getElementById("guide-slot-gate");
const guideOverlayContainer = document.getElementById("guide-slot-overlay");

// Holds the live MediaStream once the camera is running, so it can be
// stopped (releasing the camera indicator) when the user leaves this page.
let activeStream = null;

// Compy on the permission gate (mounted immediately, idle) and Compy inside
// the live AR overlay (mounted once camera access succeeds). Kept separate
// rather than moved between containers because the gate and the overlay are
// two different absolutely-positioned layers (see css/ar.css) -- two small
// controller instances are simpler than relocating DOM nodes between them.
let gateGuide = null;
let overlayGuide = null;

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

  const destinationName = destination ? destination.name : destinationId;
  destinationLabel.textContent = destinationName;

  // Case 1: the user scanned the destination's own QR code -- they have
  // already arrived, so skip route-finding entirely and show the
  // "arrived" state (section 15 direction table: `arrived`).
  if (checkpointId === destinationId) {
    setupPermissionGate(`You're already at ${destinationName}! Tap Start AR and I'll show you around.`, () =>
      showArrivedScene(checkpoint)
    );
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

  distanceLabel.textContent = step.distanceText;
  progressLabel.textContent = route.title;

  setupPermissionGate(`Ready when you are! I'll walk you toward ${destinationName}.`, () => showRouteScene(step));
}

/**
 * Wires the permission-gate buttons, mounts Compy there with a short
 * waiting line, and reveals the gate. Both AR entry points (a normal route
 * step, and "already arrived") share this so the user always has a
 * documented way to bypass the camera (section 17 + accessibility
 * requirement in section 17).
 *
 * @param {string} gateLine - what Compy says while waiting on this screen.
 * @param {() => void} onCameraReady - called once the camera stream is
 *   confirmed live; builds the scene/overlay for this specific screen.
 */
function setupPermissionGate(gateLine, onCameraReady) {
  show(permissionGate);

  gateGuide = mountGuide(guideGateContainer, { state: "idle" });
  gateGuide.say(gateLine);

  if (!isArCapable()) {
    // Device/browser cannot plausibly run WebGL + camera -- don't even
    // offer the button (section 18: "Unsupported browser").
    startArBtn.disabled = true;
    startArBtn.textContent = "AR not supported on this device";
  } else {
    startArBtn.addEventListener("click", () => handleStartAr(onCameraReady));
  }

  viewWithoutCameraBtn.addEventListener("click", () => {
    window.location.href = mapBtn.href;
  }, { once: true });
}

/**
 * Handles a "Start AR" tap: requests the camera, and on success hides the
 * gate and hands off to the caller's scene-building callback. On failure,
 * shows WHY it failed and re-enables the button so the user can try again
 * (e.g. after fixing a browser-level permission block) instead of being
 * stuck on a dead screen.
 *
 * @param {() => void} onCameraReady
 */
async function handleStartAr(onCameraReady) {
  startArBtn.disabled = true;
  startArBtn.textContent = "Requesting camera...";
  hideError();

  try {
    activeStream = await startCamera(cameraFeed);
    hide(permissionGate);
    onCameraReady();
  } catch (error) {
    // Section 18 "Camera denied" -> explain, then let the user retry or
    // fall back, rather than leaving the button disabled forever.
    showError(describeCameraError(error));
    gateGuide.say("No worries -- you can also use the map/text view below.");
    startArBtn.disabled = false;
    startArBtn.textContent = "Start AR";
  }
}

/**
 * Turns a getUserMedia() DOMException into a short, actionable message.
 * Browsers use standard error `name` values for this, so we can give
 * specific guidance instead of a generic "something went wrong".
 *
 * @param {DOMException|Error} error
 * @returns {string}
 */
function describeCameraError(error) {
  switch (error.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera permission was denied. Allow camera access for this site in your browser settings, then try again -- or use the map/text view instead.";
    case "NotFoundError":
      return "No camera was found on this device. Please use the map/text view instead.";
    case "NotReadableError":
      return "The camera is already in use by another app. Close it and try again.";
    default:
      return "Could not start the camera. Please try again, or use the map/text view instead.";
  }
}

function showError(message) {
  permissionGateError.textContent = message;
  permissionGateError.hidden = false;
}

function hideError() {
  permissionGateError.hidden = true;
}

/**
 * Mounts the AR scene for a normal route step, populates the HTML overlay
 * with the matching instruction text, and has Compy walk in place while
 * narrating the same step in a more personable voice.
 * @param {object} step - the current route step from routes.json.
 */
function showRouteScene(step) {
  mountArScene(sceneMount);
  const instructionText = applyDirection(step.direction);
  instructionLabel.textContent = step.instruction || instructionText;
  show(overlay);

  overlayGuide = mountGuide(guideOverlayContainer, { state: "walk" });
  overlayGuide.say(`Follow me! ${step.instruction} (${step.distanceText})`);
}

/**
 * Mounts the AR scene in the "you have arrived" state (no directional
 * arrow, just a confirmation message), and has Compy celebrate and
 * introduce the destination using its campus.json description.
 * @param {object} checkpoint - the destination checkpoint record, used for
 *   Compy's arrival line (its `description` field).
 */
function showArrivedScene(checkpoint) {
  mountArScene(sceneMount);
  applyDirection("arrived");
  distanceLabel.textContent = "0 m";
  instructionLabel.textContent = "You have arrived.";
  progressLabel.textContent = "Destination reached";
  show(overlay);

  overlayGuide = mountGuide(guideOverlayContainer, { state: "celebrate" });
  overlayGuide.say(`We made it to ${checkpoint.name}! ${checkpoint.description}`);
  // Settle into an idle pose after the celebration plays for a bit, so
  // Compy isn't jumping indefinitely while the user reads the info card.
  setTimeout(() => overlayGuide.setState("idle"), 1800);
}

function show(el) {
  el.hidden = false;
}
function hide(el) {
  el.hidden = true;
}

// Release the camera the moment the user navigates away from this page
// (Restart, Map/Text, back button, closing the tab) so the device's camera
// indicator doesn't stay on in the background -- see spec section 19.
window.addEventListener("pagehide", () => stopCamera(activeStream));

init();
