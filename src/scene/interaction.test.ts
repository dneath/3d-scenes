import { beforeEach, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { defaultDoc } from '../state/doc';
import { frameCameraAt, liveFrameCamera } from '../logo/place';
import { bridge } from './bridge';
import {
  aimCamera,
  describeInteraction,
  input,
  interactionSettings,
  parkSwing,
  resetSwing,
  scrollProgress,
  startDrag,
  stepSwing,
  swing,
  tiltReader,
} from './interaction';

const settings = (patch: Record<string, number | boolean | string> = {}) => interactionSettings({ ...defaultDoc().interact, ...patch });
/** Runs the easing long enough to arrive. */
const settle = (s = settings(), seconds = 4) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepSwing(s, 1 / 60);
};
const target = new Vector3(0, 0, 0);
const offset = new Vector3(0, 0, 15);

beforeEach(() => resetSwing());

describe('swing', () => {
  it('turns the scene to face the pointer: the camera swings the other way', () => {
    input.present = true;
    input.pointer.x = 1;
    input.pointer.y = 1;
    settle();
    const camera = new PerspectiveCamera();
    aimCamera(camera, target, offset, 0);
    // Pointer right and up: the camera moves left and down, so the forms' fronts turn right and up.
    expect(camera.position.x).toBeLessThan(-0.5);
    expect(camera.position.y).toBeLessThan(-0.3);
    expect(camera.position.length()).toBeCloseTo(15, 5);
    expect(swing.yaw).toBeCloseTo(-5 * (Math.PI / 180), 4);
    expect(swing.pitch).toBeCloseTo(3 * (Math.PI / 180), 4);
  });

  it('Turn away reverses it, and the logo drift follows the reversed pointer', () => {
    input.present = true;
    input.pointer.x = 1;
    settle(settings({ invert: true }));
    expect(swing.yaw).toBeGreaterThan(0);
    expect(swing.look.x).toBeCloseTo(-1, 3);
  });

  it('returns to rest when the pointer leaves, or holds the turn with Return to rest off', () => {
    input.present = true;
    input.pointer.x = 1;
    settle();
    input.present = false;
    settle(settings({ recenter: false }));
    expect(swing.look.x).toBeCloseTo(1, 3);
    settle();
    expect(swing.look.x).toBeCloseTo(0, 3);
  });

  it('eases out and ignores the visitor when interaction is off', () => {
    input.present = true;
    input.pointer.x = 1;
    input.drag.x = 1;
    input.scroll = 1;
    settle(settings({ enabled: false, drag: true, scroll: 30 }));
    expect(swing.yaw).toBeCloseTo(0, 4);
    expect(swing.pitch).toBeCloseTo(0, 4);
  });

  it('settles over roughly the Settle time', () => {
    input.present = true;
    input.pointer.x = 1;
    const s = settings({ settle: 1 });
    settle(s, 0.5);
    expect(swing.look.x).toBeGreaterThan(0.6);
    expect(swing.look.x).toBeLessThan(0.9);
    settle(s, 0.5);
    expect(swing.look.x).toBeGreaterThan(0.94);
  });

  it('follows device tilt only while there is no pointer', () => {
    input.tilt = { x: 1, y: 0, on: true };
    settle();
    expect(swing.look.x).toBeCloseTo(1, 3);
    input.present = true;
    input.pointer.x = -0.5;
    settle();
    expect(swing.look.x).toBeCloseTo(-0.5, 3);
    input.present = false;
    settle(settings({ tilt: false }));
    expect(swing.look.x).toBeCloseTo(0, 3);
  });

  it('turns with the page as it scrolls past, and not at all at Scroll turn 0', () => {
    input.scroll = -1;
    settle(settings({ scroll: 0 }));
    expect(swing.yaw).toBeCloseTo(0, 4);
    settle(settings({ scroll: 30 }));
    expect(swing.yaw).toBeCloseTo(-30 * (Math.PI / 180), 3);
  });

  it('stops short of the poles however far it is asked to tip', () => {
    swing.pitch = Math.PI;
    const camera = new PerspectiveCamera();
    aimCamera(camera, target, new Vector3(0, 10, 10), 0);
    const height = Math.asin(camera.position.y / camera.position.length()) * (180 / Math.PI);
    expect(height).toBeGreaterThanOrEqual(-85.01);
    expect(Number.isFinite(camera.position.x)).toBe(true);
  });

  it('keeps the rest pose (turntable included) apart from the turn', () => {
    swing.yaw = 0.3;
    const camera = new PerspectiveCamera();
    aimCamera(camera, target, offset, Math.PI / 2);
    expect(swing.rest?.position.x).toBeCloseTo(15, 4);
    expect(swing.rest?.position.z).toBeCloseTo(0, 4);
    expect(camera.position.distanceTo(swing.rest!.position)).toBeGreaterThan(1);
  });

  it('parks the camera on its rest for a render, and lets the turn carry on after', () => {
    const camera = new PerspectiveCamera();
    bridge.camera = camera;
    let placed = 0;
    bridge.placeLogo = () => placed++;
    swing.yaw = 0.3;
    aimCamera(camera, target, offset, 0);
    const unpark = parkSwing();
    expect(camera.position.x).toBeCloseTo(0, 6);
    expect(camera.position.z).toBeCloseTo(15, 6);
    expect(placed).toBe(1);
    aimCamera(camera, target, offset, 0);
    expect(camera.position.x).toBeCloseTo(0, 6);
    unpark();
    aimCamera(camera, target, offset, 0);
    expect(camera.position.x).not.toBeCloseTo(0, 2);
    bridge.camera = null;
    bridge.placeLogo = () => {};
  });
});

describe('drag', () => {
  it('turns by Drag reach across the whole scene, clamps there, and springs back', () => {
    const s = settings({ drag: true, dragReach: 60 });
    const drag = startDrag(100, 100, 400, s);
    drag.move(300, 100);
    expect(input.drag.x).toBeCloseTo(30 * (Math.PI / 180), 6);
    drag.move(2000, -2000);
    expect(input.drag.x).toBeCloseTo(60 * (Math.PI / 180), 6);
    expect(input.drag.y).toBeCloseTo(50 * (Math.PI / 180), 6);
    expect(input.drag.held).toBe(true);
    drag.end();
    expect(input.drag.held).toBe(false);
    expect(input.drag.x).toBe(0);
  });

  it('stays where it was dropped with Spring back off, and the next grab carries on from there', () => {
    const s = settings({ drag: true, dragReach: 60, spring: false });
    const first = startDrag(0, 0, 600, s);
    first.move(300, 0);
    first.end();
    settle(s);
    expect(swing.drag.x).toBeCloseTo(30 * (Math.PI / 180), 3);
    const second = startDrag(0, 0, 600, s);
    second.move(100, 0);
    expect(input.drag.x).toBeCloseTo(40 * (Math.PI / 180), 3);
  });
});

describe('page and device', () => {
  it('measures scroll from coming in at the bottom (1) through centered (0) to gone at the top (−1)', () => {
    expect(scrollProgress({ top: 800, height: 400 }, 800)).toBeCloseTo(1, 6);
    expect(scrollProgress({ top: 200, height: 400 }, 800)).toBeCloseTo(0, 6);
    expect(scrollProgress({ top: -400, height: 400 }, 800)).toBeCloseTo(-1, 6);
  });

  it('reads tilt from the angle it is held at, whichever way the screen is turned', () => {
    const read = tiltReader();
    read(60, 0, 0, 0);
    expect(input.tilt.x).toBeCloseTo(0, 6);
    // Portrait: right edge tipped away reads as the pointer moving right; top edge away as up.
    read(50, 10, 0, 10);
    expect(input.tilt.x).toBeGreaterThan(0.4);
    expect(input.tilt.y).toBeGreaterThan(0.4);
    // Landscape, turned a quarter: the device's tip toward its own top edge is now across the screen.
    const turned = tiltReader();
    turned(10, 40, 90, 0);
    turned(20, 40, 90, 10);
    expect(input.tilt.x).toBeGreaterThan(0.4);
    expect(input.tilt.y).toBeCloseTo(0, 2);
  });

  it('lets the angle it is held at become the rest over a few seconds', () => {
    const read = tiltReader();
    read(60, 0, 0, 0);
    for (let t = 1; t <= 20; t++) read(60, 15, 0, t * 1000);
    expect(Math.abs(input.tilt.x)).toBeLessThan(0.05);
  });
});

describe('logo and summary', () => {
  it('places the logo by the same frame whether read from the live camera or the rest pose', () => {
    const camera = new PerspectiveCamera(32, 16 / 9);
    aimCamera(camera, target, new Vector3(4, 3, 12), 0);
    const live = liveFrameCamera(camera, target, 16 / 9);
    const rest = frameCameraAt(live, swing.rest!.position, swing.rest!.target);
    for (const k of ['forward', 'right', 'up', 'position'] as const) expect(rest[k].distanceTo(live[k])).toBeLessThan(1e-6);
    expect(rest.distance).toBeCloseTo(live.distance, 6);
  });

  it('describes what a visitor can do', () => {
    const v = { ...defaultDoc().interact, drag: true, scroll: -20 };
    const lines = describeInteraction(v, true).join(' ');
    expect(lines).toContain('5° side to side');
    expect(lines).toContain('drag it up to 60°');
    expect(lines).toContain('20° either side');
    expect(lines).toContain('logo moves with the forms');
    expect(describeInteraction({ ...v, enabled: false }, true)[0]).toContain('off');
  });
});
