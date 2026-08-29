// ---------------------------------------------------------------------------
// guide.js
//
// Compy, the campus guide character. This module owns everything about the
// character: building its DOM (see css/guide.css for the actual look and
// walk/idle/celebrate animations), and a small dialogue engine that reveals
// lines one letter at a time (a "typewriter" effect) and can step through a
// short SEQUENCE of lines, similar to a dialogue box in a game -- tapping
// Compy either finishes the current line instantly or advances to the next
// one, which is what makes the landing-page destination tour feel
// interactive rather than like a static caption.
//
// Every page (index.html, ar.html, fallback.html) mounts its own Compy
// instance into a container element via mountGuide() and then just calls
// .say() / .sayQueue() / .setState() as the user moves through the app --
// none of those pages need to know HOW the character is drawn or animated.
// ---------------------------------------------------------------------------

// The character's DOM, built once per mountGuide() call. Kept as a plain
// template string (same pattern as js/ar-scene.js's mountArScene) rather
// than a framework component, since this project intentionally has no
// build step or UI framework (see spec section 10, "Why vanilla JavaScript").
function guideTemplate() {
  return `
    <div class="guide" id="guide-root">
      <div class="guide__sprite" aria-hidden="true">
        <div class="compy__shadow"></div>
        <div class="compy__arm compy__arm--left"></div>
        <div class="compy__arm compy__arm--right"></div>
        <div class="compy__leg compy__leg--left"></div>
        <div class="compy__leg compy__leg--right"></div>
        <div class="compy__body">
          <span class="compy__tick compy__tick--n"></span>
          <span class="compy__tick compy__tick--e"></span>
          <span class="compy__tick compy__tick--s"></span>
          <span class="compy__tick compy__tick--w"></span>
          <div class="compy__needle"></div>
        </div>
        <div class="compy__face">
          <span class="compy__eye"></span>
          <span class="compy__eye"></span>
        </div>
        <div class="compy__mouth"></div>
      </div>
      <div class="guide__bubble">
        <p class="guide__bubble-text" id="guide-bubble-text"></p>
        <span class="guide__bubble-hint" id="guide-bubble-hint" hidden>tap Compy to continue</span>
      </div>
    </div>`;
}

// Milliseconds per revealed character in the typewriter effect. Small
// enough to feel snappy, large enough to actually read as "typing".
const TYPE_SPEED_MS = 16;

// How long a fully-revealed line stays on screen before sayQueue()
// auto-advances to the next one, so a short line doesn't vanish instantly
// and the reader isn't forced to tap through every single line.
function autoAdvanceDelay(text) {
  return Math.max(1800, text.length * 45);
}

/**
 * Builds a Compy instance inside `container` and returns a small controller
 * for driving its dialogue and animation state.
 *
 * @param {HTMLElement} container - empty element to render Compy into.
 * @param {{state?: "idle"|"walk"|"celebrate"}} [options]
 * @returns {{
 *   say: (text: string) => void,
 *   sayQueue: (lines: string[]) => void,
 *   setState: (state: "idle"|"walk"|"celebrate") => void,
 *   destroy: () => void,
 * }}
 */
export function mountGuide(container, { state = "idle" } = {}) {
  container.innerHTML = guideTemplate();

  const root = container.querySelector("#guide-root");
  const bubbleText = container.querySelector("#guide-bubble-text");
  const hint = container.querySelector("#guide-bubble-hint");

  let charTimer = null;
  let advanceTimer = null;
  let queue = [];
  let queueIndex = 0;
  let fullText = "";

  function clearTimers() {
    if (charTimer) clearInterval(charTimer);
    if (advanceTimer) clearTimeout(advanceTimer);
    charTimer = null;
    advanceTimer = null;
  }

  /**
   * Reveals `text` into the speech bubble one character at a time.
   * @param {string} text
   * @param {() => void} [onSettled] - called once every character is shown.
   */
  function revealText(text, onSettled) {
    clearTimers();
    fullText = text;
    bubbleText.textContent = "";
    let shown = 0;
    charTimer = setInterval(() => {
      shown += 1;
      bubbleText.textContent = fullText.slice(0, shown);
      if (shown >= fullText.length) {
        clearInterval(charTimer);
        charTimer = null;
        if (onSettled) onSettled();
      }
    }, TYPE_SPEED_MS);
  }

  /**
   * If a line is still being typed, immediately shows the rest of it.
   * @returns {boolean} true if a reveal was in progress (and was skipped).
   */
  function skipToFullText() {
    if (!charTimer) return false;
    clearInterval(charTimer);
    charTimer = null;
    bubbleText.textContent = fullText;
    return true;
  }

  function playQueueStep() {
    if (queueIndex >= queue.length) {
      hint.hidden = true;
      return;
    }
    const isLast = queueIndex === queue.length - 1;
    hint.hidden = true;
    revealText(queue[queueIndex], () => {
      hint.hidden = isLast;
      if (!isLast) {
        advanceTimer = setTimeout(advanceQueue, autoAdvanceDelay(queue[queueIndex]));
      }
    });
  }

  function advanceQueue() {
    queueIndex += 1;
    playQueueStep();
  }

  /** Shows a single line with no auto-advance/queue behaviour. */
  function say(text) {
    queue = [];
    queueIndex = 0;
    hint.hidden = true;
    revealText(text);
  }

  /**
   * Shows a sequence of lines, one at a time, each auto-advancing after a
   * reading pause -- or immediately when the user taps Compy. This is what
   * gives the landing-page destination tour its "walk through a short
   * dialogue" feel (see js/app.js).
   * @param {string[]} lines
   */
  function sayQueue(lines) {
    queue = lines.filter(Boolean);
    queueIndex = 0;
    playQueueStep();
  }

  /** Switches Compy's walk/idle/celebrate animation (see css/guide.css). */
  function setState(state) {
    root.className = `guide guide--${state}`;
  }

  function handleTap() {
    if (queue.length === 0) return; // say() lines aren't part of a sequence
    if (skipToFullText()) {
      // The tap's job was just to finish revealing this line; give the
      // reader a moment to actually read it before restarting the
      // auto-advance countdown.
      const isLast = queueIndex === queue.length - 1;
      hint.hidden = isLast;
      if (!isLast) advanceTimer = setTimeout(advanceQueue, 1200);
      return;
    }
    clearTimers();
    advanceQueue();
  }

  root.addEventListener("click", handleTap);
  setState(state);

  return {
    say,
    sayQueue,
    setState,
    destroy() {
      clearTimers();
      root.removeEventListener("click", handleTap);
    },
  };
}
