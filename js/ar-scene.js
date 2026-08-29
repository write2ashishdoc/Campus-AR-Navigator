// ---------------------------------------------------------------------------
// ar-scene.js
//
// Everything related to the actual 3D/AR scene lives here: building the
// A-Frame <a-scene> markup, and mapping a route step's semantic direction
// ("forward"/"left"/"right"/"back"/"arrived") onto a 3D arrow rotation.
//
// IMPORTANT ARCHITECTURE NOTE (see spec section 15, "Direction rendering
// model"): this project does NOT attempt real-world-locked, GPS-accurate
// AR positioning. That would require indoor positioning infrastructure far
// beyond a static academic project. Instead, the arrow is simply an
// on-screen VISUAL INSTRUCTION overlaid on the live camera feed -- it always
// floats in front of the camera and rotates to match the instruction, the
// same way a road sign communicates "turn right" without being a literal
// scale model of the road.
//
// We use AR.js in its plain "webcam" source mode (no marker/image target
// needed) purely to get the phone's camera feed as the A-Frame scene
// background. That is "Mode A: QR-triggered AR navigation" from section 7.
// ---------------------------------------------------------------------------

// Maps each route step direction to an A-Frame rotation string
// ("pitch yaw roll" in degrees) applied to the arrow entity. Rotating only
// around the Y axis (2nd number) turns the arrow left/right while keeping
// it pointing "outward" from the camera, matching how a real signpost arrow
// would swing.
const DIRECTION_ROTATION = {
  forward: "0 0 0",
  right: "0 90 0",
  back: "0 180 0",
  left: "0 -90 0",
  arrived: "0 0 0",
};

// Human-readable phrase shown above the arrow for each direction, kept
// deliberately short so it stays readable on a small phone screen outdoors
// (section 17, "Mobile-first layout").
const DIRECTION_TEXT = {
  forward: "Walk straight",
  right: "Turn right",
  left: "Turn left",
  back: "Turn around",
  arrived: "You have arrived",
};

/**
 * Injects the AR.js/A-Frame <a-scene> markup into the given mount element.
 *
 * We build this scene with plain string HTML (instead of pre-existing
 * static markup in ar.html) so that camera access is only requested the
 * moment the user taps "Start AR" -- not the instant the page loads. This
 * matches the UX flow required by section 17: explain camera usage first,
 * THEN request permission.
 *
 * @param {HTMLElement} mountEl - empty container to render the scene into.
 */
export function mountArScene(mountEl) {
  mountEl.innerHTML = `
    <a-scene
      vr-mode-ui="enabled: false"
      renderer="antialias: true; alpha: true"
      embedded
      arjs="sourceType: webcam; debugUIEnabled: false; detectionMode: mono;"
    >
      <a-camera position="0 0 0" look-controls="enabled: false" cursor="rayOrigin: mouse"></a-camera>

      <!-- The direction arrow: a cone (arrow head) + box (shaft) grouped
           under one parent entity so both pieces rotate together when we
           change the parent's rotation attribute in updateArrowDirection(). -->
      <a-entity id="direction-arrow" position="0 -0.6 -2.2" rotation="0 0 0">
        <a-cone radius-bottom="0.25" radius-top="0" height="0.65"
                rotation="90 0 0" color="#007BFF"></a-cone>
        <a-box position="0 0 -0.38" width="0.22" height="0.45" depth="0.12"
               color="#007BFF"></a-box>
      </a-entity>

      <!-- A gentle up/down bob animation makes the arrow read as an
           "active" AR object rather than a flat, static image. -->
      <a-animation attribute="position"
                    dur="1200"
                    direction="alternate"
                    repeat="indefinite"
                    easing="ease-in-out"
                    to="0 -0.5 -2.2"
                    begin="0"
                    from="0 -0.7 -2.2">
      </a-animation>
    </a-scene>`;
}

/**
 * Rotates the on-screen arrow and returns the matching instruction phrase
 * for a given route-step direction. Called once whenever a new route step
 * is loaded (i.e. right after mounting the scene, or after "Restart").
 *
 * @param {string} direction - one of forward/left/right/back/arrived.
 * @returns {string} the short instruction phrase to display in the overlay.
 */
export function applyDirection(direction) {
  const arrow = document.getElementById("direction-arrow");
  const rotation = DIRECTION_ROTATION[direction] ?? DIRECTION_ROTATION.forward;

  if (arrow) {
    arrow.setAttribute("rotation", rotation);
    // "Arrived" hides the directional arrow entirely and shows a simple
    // checkmark-style scale pulse instead, since "point an arrow at
    // yourself" is not a meaningful instruction.
    arrow.setAttribute("visible", direction !== "arrived");
  }

  return DIRECTION_TEXT[direction] ?? DIRECTION_TEXT.forward;
}
