import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { CircleOfConfusionMaterial } from 'postprocessing';
import { addSharpZone, focusPlane } from './focus';
import { BUDGET, nextAuto } from './budget';

describe('depth of field focuses on the composition', () => {
  it('puts 0 on the orbit point and ±1 on the front and back', () => {
    expect(focusPlane(12, 3, 0, 0.35).focusDistance).toBe(12);
    expect(focusPlane(12, 3, -1, 0.35).focusDistance).toBe(9);
    expect(focusPlane(12, 3, 1, 0.35).focusDistance).toBe(15);
  });

  it('keeps the same framing in focus at any distance and scale', () => {
    // Zoomed out, or a composition twice the size: the same settings frame the same part of it.
    const near = focusPlane(10, 2, 0.5, 0.4);
    const far = focusPlane(40, 8, 0.5, 0.4);
    expect((near.focusDistance - 10) / 2).toBeCloseTo((far.focusDistance - 40) / 8);
    expect(far.sharpZone / near.sharpZone).toBeCloseTo(4);
    expect(far.focusRange / near.focusRange).toBeCloseTo(4);
  });

  it('keeps the plane in front of the camera and its values in range', () => {
    expect(focusPlane(1, 5, -1, 0.35, 0.1).focusDistance).toBe(0.1);
    expect(focusPlane(12, 3, 7, 0.35).focusDistance).toBe(15);
    expect(focusPlane(12, 3, 0, 4).sharpZone).toBe(3);
    expect(focusPlane(12, 3, 0, -1).sharpZone).toBe(0);
  });

  it('gives the blur a sharp zone around the focus plane', () => {
    const coc = new CircleOfConfusionMaterial(new PerspectiveCamera());
    addSharpZone(coc);
    expect(coc.uniforms.sharpZone.value).toBe(0);
    expect(coc.fragmentShader).toContain('smoothstep(sharpZone,sharpZone+focusRange,abs(signedDistance))');
    expect(coc.fragmentShader).not.toContain('smoothstep(0.0,focusRange');
    // Patching twice leaves it as it is.
    const once = coc.fragmentShader;
    addSharpZone(coc);
    expect(coc.fragmentShader).toBe(once);
  });
});

describe('the viewport resolution holds still', () => {
  const none = { slow: 0, fast: 0 };
  const slowMs = BUDGET.slowMs + 5;
  const fastMs = BUDGET.fastMs - 2;

  it('never changes on one slow window', () => {
    expect(nextAuto(1, slowMs, none, Infinity).auto).toBe(1);
  });

  it('steps down after slow windows in a row, then waits out the cool-down', () => {
    let state = nextAuto(1, slowMs, none, Infinity);
    state = nextAuto(1, slowMs, state.streak, Infinity);
    expect(state.auto).toBe(0.85);
    let again = nextAuto(0.85, slowMs, { slow: 5, fast: 0 }, BUDGET.coolDownMs - 1);
    expect(again.auto).toBe(0.85);
    again = nextAuto(0.85, slowMs, { slow: 5, fast: 0 }, BUDGET.coolDownMs);
    expect(again.auto).toBe(0.7);
  });

  it('stops at its floor and climbs back only after sustained headroom', () => {
    expect(nextAuto(BUDGET.floor, slowMs, { slow: 9, fast: 0 }, Infinity).auto).toBe(BUDGET.floor);
    expect(nextAuto(0.7, fastMs, { slow: 0, fast: BUDGET.fastWindows - 2 }, Infinity).auto).toBe(0.7);
    expect(nextAuto(0.7, fastMs, { slow: 0, fast: BUDGET.fastWindows - 1 }, Infinity).auto).toBe(0.85);
  });

  it('holds on frames between the two thresholds', () => {
    const between = (BUDGET.slowMs + BUDGET.fastMs) / 2;
    let state = { auto: 0.85, streak: none };
    for (let i = 0; i < 20; i++) state = nextAuto(state.auto, between, state.streak, Infinity);
    expect(state.auto).toBe(0.85);
  });
});
