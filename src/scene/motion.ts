// The loop clock. Every motion in the scene reads this phase (0 → 1 over one
// loop) and completes a whole number of cycles per loop, so it repeats
// without a seam. Animated parts register an update(t); the live view drives
// them from the render clock, and a loop export steps them frame by frame.

type Updater = (t: number) => void;
const updaters = new Set<Updater>();
let held = false;
let driven = false;

export function loopPhase(seconds: number, duration: number): number {
  const d = Math.max(0.5, duration);
  return (((seconds % d) + d) % d) / d;
}

export function registerMotion(fn: Updater): () => void {
  updaters.add(fn);
  return () => {
    updaters.delete(fn);
  };
}

/** Put every animated part at loop phase t. */
export function applyMotion(t: number) {
  updaters.forEach((fn) => fn(t));
}

/** While held, the render clock leaves the motion alone (an export is stepping it). */
export function holdMotion(on: boolean) {
  held = on;
}

/** While driven, the timeline's playhead sets the loop phase (src/scene/timelineDrive.ts); exports can hold and release around it. */
export function driveMotion(on: boolean) {
  driven = on;
}

export function motionHeld() {
  return held || driven;
}
