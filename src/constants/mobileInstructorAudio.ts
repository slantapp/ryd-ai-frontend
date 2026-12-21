/** Shown on mobile before the first instructor speech (browser autoplay policy). */
export const MOBILE_INSTRUCTOR_AUDIO_HINT =
  "Tap below to start your lesson. This is normal on Safari and Chrome mobile.";

/** Shown on desktop when the page opened without a click (e.g. a Reference Guide tab). */
export const DESKTOP_INSTRUCTOR_AUDIO_HINT =
  "Click below so your instructor can start speaking.";

export const MOBILE_INSTRUCTOR_AUDIO_BUTTON = "Tap Me to Start Lesson";

/**
 * True when this page has never had a click, tap or key press. Browsers keep
 * audio locked until then, so the avatar's speech would wait forever. A tab
 * opened from a link (the test "Reference Guide") starts this way: the click
 * that opened it belongs to the other tab.
 */
export function needsAudioGesture(): boolean {
  if (typeof navigator === "undefined") return false;
  const activation = (navigator as Navigator & {
    userActivation?: { hasBeenActive: boolean };
  }).userActivation;
  return activation ? !activation.hasBeenActive : false;
}
