// The rule RenderBudget uses to adapt the viewport's resolution while motion
// plays. Kept apart from the component so it can be tested on its own.

/** How the base resolution adapts while motion plays. */
export const BUDGET = {
  /** Frames are judged in windows of this many milliseconds. */
  windowMs: 2000,
  /** A window this slow per frame (under 40 fps) counts against the resolution… */
  slowMs: 1000 / 40,
  /** …and this fast (57 fps or better) counts for it. */
  fastMs: 1000 / 57,
  /** Windows in a row before stepping down, and up. */
  slowWindows: 2,
  fastWindows: 4,
  /** Never change twice within this long. */
  coolDownMs: 8000,
  step: 0.15,
  floor: 0.7,
} as const;

/** The next resolution factor after a window of frames averaging `frameMs`, or the same one. Pure, so it can be tested. */
export function nextAuto(
  auto: number,
  frameMs: number,
  streak: { slow: number; fast: number },
  sinceChangeMs: number,
): { auto: number; streak: { slow: number; fast: number } } {
  const slow = frameMs > BUDGET.slowMs ? streak.slow + 1 : 0;
  const fast = frameMs < BUDGET.fastMs ? streak.fast + 1 : 0;
  if (sinceChangeMs >= BUDGET.coolDownMs) {
    if (slow >= BUDGET.slowWindows && auto > BUDGET.floor) return { auto: Math.max(BUDGET.floor, +(auto - BUDGET.step).toFixed(2)), streak: { slow: 0, fast: 0 } };
    if (fast >= BUDGET.fastWindows && auto < 1) return { auto: Math.min(1, +(auto + BUDGET.step).toFixed(2)), streak: { slow: 0, fast: 0 } };
  }
  return { auto, streak: { slow, fast } };
}
