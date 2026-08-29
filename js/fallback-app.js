// ---------------------------------------------------------------------------
// fallback-app.js
//
// Controller script for fallback.html: the non-camera text/map route view.
// This page exists so the app stays fully usable when a user:
//   - declines the camera permission,
//   - is on a device/browser without WebGL or getUserMedia support,
//   - or simply prefers a plain text instruction over the AR camera view.
// (Section 6, "Plain map fallback" -- listed as a MUST-HAVE feature, and
// section 18's error-handling table routes every camera-related failure
// back to this same page.)
//
// It deliberately reuses data-service.js and route-service.js unchanged --
// the fallback page shows exactly the same underlying route data as
// ar.html, just rendered as plain HTML instead of a camera overlay.
// ---------------------------------------------------------------------------

import { getQueryValue } from "./utils.js";
import { getCheckpointById, getDestinationById, getDestinationOptions } from "./data-service.js";
import { findRoute, getCurrentRouteStep, buildArUrl, buildHomeUrl } from "./route-service.js";
import { renderCurrentLocation, renderInfoCard, renderDestinationMenu, renderStatus } from "./ui.js";
import { mountGuide } from "./guide.js";

const locationContainer = document.getElementById("current-location");
const routeContainer = document.getElementById("route-details");
const menuContainer = document.getElementById("destination-menu");
const restartLink = document.getElementById("restart-link");
const tryArLink = document.getElementById("try-ar-link");
const guideContainer = document.getElementById("guide-slot");

async function init() {
  const checkpointId = getQueryValue("checkpoint");
  const destinationId = getQueryValue("destination");

  if (!checkpointId) {
    renderStatus(locationContainer, "This link is missing a checkpoint. Please scan a campus QR code.", "error");
    return;
  }

  const checkpoint = await getCheckpointById(checkpointId);
  renderCurrentLocation(locationContainer, checkpoint);

  if (!checkpoint) return;

  restartLink.href = buildHomeUrl(checkpointId);

  // With no destination chosen yet, just show the destination menu (mirrors
  // index.html) so this page can also work as a pure "no-camera" home screen.
  if (!destinationId) {
    const destinations = await getDestinationOptions(checkpointId);
    renderDestinationMenu(menuContainer, destinations, (id) =>
      `fallback.html?checkpoint=${encodeURIComponent(checkpointId)}&destination=${encodeURIComponent(id)}`
    );
    return;
  }

  menuContainer.innerHTML = "";
  tryArLink.href = buildArUrl(checkpointId, destinationId);
  tryArLink.hidden = false;

  const destination = await getDestinationById(destinationId);
  guideContainer.hidden = false;
  const guide = mountGuide(guideContainer, { state: "idle" });

  // Already at the destination: show the info card instead of a route step,
  // and have Compy read the same arrival line ar.html's "arrived" state
  // would use, so the two views feel like the same guide talking.
  if (checkpointId === destinationId) {
    renderInfoCard(routeContainer, checkpoint);
    guide.say(`We made it to ${checkpoint.name}! ${checkpoint.description}`);
    return;
  }

  const route = await findRoute(checkpointId, destinationId);
  const step = getCurrentRouteStep(route);

  if (!step) {
    renderStatus(routeContainer, "A route from here to this destination is being added. Please ask a volunteer or check the campus map board.", "error");
    guideContainer.hidden = true;
    return;
  }

  // Plain, camera-free rendering of the exact same instruction ar.html
  // would show -- a simple "flat map" style placeholder box stands in for
  // a real map image, since this project ships without real campus photos.
  routeContainer.innerHTML = `
    <div class="route-card">
      <p class="route-card__eyebrow">Heading to</p>
      <h2 class="route-card__title">${destination ? destination.name : destinationId}</h2>
      <div class="route-card__map-placeholder" aria-hidden="true">🗺</div>
      <p class="route-card__instruction">${step.instruction}</p>
      <p class="route-card__distance">${step.distanceText}</p>
    </div>`;

  guide.say(step.instruction);
}

init();
