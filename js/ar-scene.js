// ---------------------------------------------------------------------------
// ar-scene.js
//
// Everything related to the actual AR view lives here: starting the live
// camera feed, building the A-Frame <a-scene> markup that floats on top of
// it, and mapping a route step's semantic direction ("forward"/"left"/
// "right"/"back"/"arrived") onto a 3D arrow rotation.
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
// HOW THE CAMERA BACKGROUND WORKS:
// An earlier version of this file used the AR.js library's `webcam` source
// mode to provide the camera background. That library is built around
// MARKER/IMAGE detection (it loads camera-calibration data and runs a
// detection loop on every frame) -- overhead and failure points we don't
// need, since this project never tracks a marker or image target. Feeding
// it a bare webcam with no markers to detect made it fragile: on many
// phones the permission prompt would appear correctly, but the scene
// afterwards stayed blank or never finished initialising, which is exactly
// the "asking for camera, then nothing happens" bug this project hit.
//
// Instead we do the two jobs separately, with plain, well-supported browser
// APIs:
//   1. `getUserMedia()` gives us a live camera stream, which we play in a
//      normal full-screen <video> element (see ar.html).
//   2. A-Frame renders its 3D scene in a transparent <canvas> stacked
//      directly on top of that <video> (see css/ar.css), so the arrow
//      appears to float over the live camera image.
// This is still "Mode A: QR-triggered AR navigation" from spec section 7 --
// just implemented without a marker-tracking library we never use.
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
 * Requests camera access and plays the resulting stream in the given
 * <video> element. This is the ONLY place in the app that calls
 * getUserMedia, which keeps the "what does this app actually access on my
 * device" question answerable by reading one function.
 *
 * `facingMode: { ideal: "environment" }` asks for the rear/outward-facing
 * camera when one exists (phones), since that is the camera that should
 * see the path ahead of the user -- the front camera would just show their
 * own face. `ideal` (rather than an exact match) matters here: some
 * devices/browsers do not report a "rear" camera at all -- desktops,
 * some tablets, external webcams -- and a hard requirement for
 * `environment` throws OverconstrainedError on those, which would block
 * AR entirely even though a perfectly usable camera exists. `ideal` asks
 * the browser to prefer a rear camera but still succeed with whatever
 * camera it has otherwise.
 *
 * @param {HTMLVideoElement} videoEl
 * @returns {Promise<MediaStream>} the active camera stream, so the caller
 *   can stop it later (see stopCamera below) when the user leaves the AR
 *   page -- otherwise the camera indicator would stay on in the background.
 * @throws {DOMException} if the user denies permission, no camera exists,
 *   or the browser blocks camera access on this page (e.g. non-HTTPS).
 */
export async function startCamera(videoEl) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" } },
    audio: false,
  });

  videoEl.srcObject = stream;
  // Playback must be started explicitly on some browsers even after
  // srcObject is set; await it so callers know the feed is actually live
  // before they reveal the AR overlay.
  await videoEl.play();

  return stream;
}

/**
 * Stops every track on a camera stream, which turns off the device's
 * camera indicator. Call this whenever the user leaves ar.html (Restart,
 * Map/Text, browser back) so the camera doesn't stay active in the
 * background -- a basic privacy/battery courtesy (see spec section 19).
 *
 * @param {MediaStream|null|undefined} stream
 */
export function stopCamera(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => track.stop());
}

/**
 * Injects the A-Frame <a-scene> markup into the given mount element. The
 * scene itself has a fully transparent background (`renderer="alpha: true"`
 * and no <a-sky>/background colour) so the <video> camera feed sitting
 * behind it in the DOM (see css/ar.css z-index stacking) shows through
 * everywhere the 3D content doesn't cover.
 *
 * We build this scene with plain string HTML (instead of pre-existing
 * static markup in ar.html) so it is only created once camera access has
 * already succeeded -- see js/ar-app.js, which calls startCamera() first
 * and only calls this function after that promise resolves.
 *
 * @param {HTMLElement} mountEl - empty container to render the scene into.
 */
export function mountArScene(mountEl) {
  mountEl.innerHTML = `
    <a-scene
      vr-mode-ui="enabled: false"
      renderer="antialias: true; alpha: true"
      embedded
      background="transparent: true"
    >
      <a-camera position="0 0 0" look-controls="enabled: true" wasd-controls="enabled: false"></a-camera>

      <!-- The direction arrow: a cone (arrow head) + box (shaft) grouped
           under one parent entity so both pieces rotate together when we
           change the parent's rotation attribute in applyDirection(). -->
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
