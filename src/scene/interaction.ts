// Interaction: how a scene answers its visitor on a web page. It turns a few
// degrees around the point the camera looks at to face the pointer (or, on a
// phone, the way the device is tilted), further while it's dragged, and as
// the page scrolls it past. The web embed's player and the viewport's
// Interact preview both run this, so the preview is what a visitor gets.
//
// Whoever owns the page (the <formscape-scene> element, or the viewport)
// writes what the visitor is doing into `input`. Each frame `stepSwing` eases
// the response toward it and `aimCamera` turns the camera. `swing.rest` keeps
// the camera as it would be without the turn, so the logo can move with the
// forms instead of staying stuck to the frame (see src/scene/LogoLayer.tsx).
import { Vector3, type Camera } from 'three';
import { bool, num, str, type Values } from '../state/params';
import { bridge } from './bridge';

const DEG = Math.PI / 180;
const UP = new Vector3(0, 1, 0);
/** How close to straight above or below the target the camera may swing. */
const POLE = 85 * DEG;
/** While a hand is on it, a drag follows this closely (seconds) instead of at the Settle pace. */
const HELD_SETTLE = 0.06;
/** A drag turns the scene up or down at most this far. */
const DRAG_UP_LIMIT = 50 * DEG;
/** Device tilt from the angle it's held at that reaches the edge, in degrees. */
const TILT_RANGE = 20;
/** Seconds for the angle a device is held at to become the new rest. */
const TILT_DRIFT = 3;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clamp1 = (v: number) => clamp(v, -1, 1);

/** The Interaction section's values, in radians and settled types. */
export function interactionSettings(v: Values) {
  return {
    on: bool(v, 'enabled'),
    across: num(v, 'across', 5) * DEG,
    up: num(v, 'up', 3) * DEG,
    settle: Math.max(0.05, num(v, 'settle', 0.5)),
    area: str(v, 'area', 'page') === 'scene' ? ('scene' as const) : ('page' as const),
    invert: bool(v, 'invert'),
    recenter: v.recenter !== false,
    tilt: v.tilt !== false,
    drag: bool(v, 'drag'),
    dragReach: num(v, 'dragReach', 60) * DEG,
    spring: v.spring !== false,
    scroll: num(v, 'scroll', 0) * DEG,
    logo: str(v, 'logo', 'scene') === 'pinned' ? ('pinned' as const) : ('scene' as const),
    drift: num(v, 'logoDrift', 0.35),
  };
}
export type InteractionSettings = ReturnType<typeof interactionSettings>;

/** What the visitor is doing. */
export const input = {
  /** The pointer, −1…1 from the center of what it's measured against; +y is up. */
  pointer: { x: 0, y: 0 },
  /** Whether the pointer is over the page (or the scene, when it follows only there). */
  present: false,
  /** Device tilt as a pointer, −1…1, once the device has reported one. */
  tilt: { x: 0, y: 0, on: false },
  /** The turn a drag asks for, in radians (across, up), and whether a hand is on it. */
  drag: { x: 0, y: 0, held: false },
  /** Where the scene is on its way past the screen: 1 coming in at the bottom, 0 centered, −1 leaving at the top. */
  scroll: 0,
};

/** The response, eased toward the input. */
export const swing = {
  /** The pointer (or tilt) as the scene follows it, with Turn away applied: −1…1, +y up. The logo drifts by it. */
  look: { x: 0, y: 0 },
  /** The drag's turn, in radians. */
  drag: { x: 0, y: 0 },
  scroll: 0,
  /** This frame's turn in radians: around the up axis, and up or down. */
  yaw: 0,
  pitch: 0,
  /** The camera without the turn (the turntable's spin included), while a swing drives it. */
  rest: null as { position: Vector3; target: Vector3 } | null,
  /** Above zero while a render holds the camera on its rest (see `parkSwing`). */
  parked: 0,
};

/** Eases the response toward the input over one frame. Returns true while it's still on its way. */
export function stepSwing(s: InteractionSettings, dt: number): boolean {
  const ease = (from: number, to: number, settle: number) => from + (to - from) * (1 - Math.exp((-3 * dt) / settle));
  let tx = 0;
  let ty = 0;
  if (s.on) {
    if (input.present || !s.recenter) {
      tx = input.pointer.x;
      ty = input.pointer.y;
    }
    // Phones have no pointer to follow (a touch scrolls or drags), so their tilt stands in for it.
    if (s.tilt && input.tilt.on && !input.present) {
      tx = input.tilt.x;
      ty = input.tilt.y;
    }
    if (s.invert) {
      tx = -tx;
      ty = -ty;
    }
  }
  const dx = s.on && s.drag ? input.drag.x : 0;
  const dy = s.on && s.drag ? input.drag.y : 0;
  const sc = s.on && s.scroll !== 0 ? input.scroll : 0;
  const held = input.drag.held ? HELD_SETTLE : s.settle;
  swing.look.x = ease(swing.look.x, tx, s.settle);
  swing.look.y = ease(swing.look.y, ty, s.settle);
  swing.drag.x = ease(swing.drag.x, dx, held);
  swing.drag.y = ease(swing.drag.y, dy, held);
  swing.scroll = ease(swing.scroll, sc, s.settle);
  // The scene faces the pointer: the camera swings the other way around the target.
  swing.yaw = -swing.look.x * s.across - swing.drag.x + swing.scroll * s.scroll;
  swing.pitch = swing.look.y * s.up + swing.drag.y;
  const gap =
    Math.abs(tx - swing.look.x) + Math.abs(ty - swing.look.y) + Math.abs(dx - swing.drag.x) + Math.abs(dy - swing.drag.y) + Math.abs(sc - swing.scroll);
  return gap > 1e-4;
}

/**
 * Puts the camera on its base pose (`offset` from `target`) turned by the turntable's `spin`,
 * keeps that as the rest, then swings it by this frame's turn around the target.
 */
export function aimCamera(camera: Camera, target: Vector3, offset: Vector3, spin: number) {
  const o = offset.clone().applyAxisAngle(UP, spin);
  const rest = (swing.rest ??= { position: new Vector3(), target: new Vector3() });
  rest.position.copy(target).add(o);
  rest.target.copy(target);
  if (!swing.parked) {
    const right = new Vector3().crossVectors(UP, o);
    if (right.lengthSq() > 1e-8) {
      // Positive pitch lowers the camera; stop short of the poles, where the frame would flip.
      const height = Math.asin(clamp1(o.y / Math.max(1e-6, o.length())));
      o.applyAxisAngle(right.normalize(), clamp(swing.pitch, height - POLE, height + POLE));
    }
    o.applyAxisAngle(UP, swing.yaw);
  }
  camera.position.copy(target).add(o);
  camera.lookAt(target);
}

/** Ends a swing: no turn, no input left over, and the logo back on the live camera. */
export function resetSwing() {
  input.pointer.x = input.pointer.y = 0;
  input.present = false;
  input.tilt.x = input.tilt.y = 0;
  input.tilt.on = false;
  input.drag.x = input.drag.y = 0;
  input.drag.held = false;
  input.scroll = 0;
  swing.look.x = swing.look.y = 0;
  swing.drag.x = swing.drag.y = 0;
  swing.scroll = swing.yaw = swing.pitch = 0;
  swing.rest = null;
  swing.parked = 0;
}

/**
 * For a render: the camera back on its rest and the logo re-placed without the turn or its drift,
 * until the returned function is called. Images, video and 3D files show your framing, not a visitor's.
 */
export function parkSwing(): () => void {
  const camera = bridge.camera;
  if (!swing.rest || !camera) return () => {};
  swing.parked++;
  camera.position.copy(swing.rest.position);
  camera.lookAt(swing.rest.target);
  camera.updateMatrixWorld();
  bridge.placeLogo();
  return () => {
    swing.parked = Math.max(0, swing.parked - 1);
    bridge.invalidate();
  };
}

type Box = { left: number; top: number; width: number; height: number };

/** The pointer over `box`, from its center. */
export function pointAt(clientX: number, clientY: number, box: Box) {
  input.pointer.x = clamp1(((clientX - box.left) / Math.max(1, box.width)) * 2 - 1);
  input.pointer.y = clamp1(1 - ((clientY - box.top) / Math.max(1, box.height)) * 2);
  input.present = true;
}

/**
 * A drag starting at a point over a scene `width` pixels wide: across the whole width turns it by
 * Drag reach. It takes the scene where it is, even mid-spring, so grabbing never jumps.
 */
export function startDrag(clientX: number, clientY: number, width: number, s: InteractionSettings) {
  const from = { x: swing.drag.x, y: swing.drag.y };
  const perPx = s.dragReach / Math.max(1, width);
  const upLimit = Math.min(s.dragReach, DRAG_UP_LIMIT);
  input.drag.held = true;
  input.drag.x = from.x;
  input.drag.y = from.y;
  return {
    move(x: number, y: number) {
      input.drag.x = clamp(from.x + (x - clientX) * perPx, -s.dragReach, s.dragReach);
      input.drag.y = clamp(from.y - (y - clientY) * perPx, -upLimit, upLimit);
    },
    end() {
      input.drag.held = false;
      if (s.spring) input.drag.x = input.drag.y = 0;
    },
  };
}

/** Where an element is on its way past a viewport `height` pixels tall (see `input.scroll`). */
export function scrollProgress(box: { top: number; height: number }, height: number) {
  return clamp1((box.top + box.height / 2 - height / 2) / Math.max(1, (height + box.height) / 2));
}

/**
 * Reads device tilt as a pointer. Tipping the right edge away (or the top edge away) reads as the
 * pointer moving right (or up), whichever way the screen is turned. The angle the device is held at
 * eases in as the rest, so the scene settles however it's held.
 */
export function tiltReader() {
  let rest: { x: number; y: number } | null = null;
  let last = 0;
  return (beta: number | null, gamma: number | null, screenAngle: number, time: number) => {
    if (beta === null || gamma === null) return;
    const turn = ((Math.round(screenAngle / 90) % 4) + 4) % 4;
    const [x, y] = turn === 1 ? [beta, gamma] : turn === 2 ? [-gamma, beta] : turn === 3 ? [-beta, -gamma] : [gamma, -beta];
    const dt = rest ? Math.min(1, Math.max(0, (time - last) / 1000)) : 0;
    last = time;
    rest ??= { x, y };
    const k = 1 - Math.exp(-dt / TILT_DRIFT);
    rest.x += (x - rest.x) * k;
    rest.y += (y - rest.y) * k;
    input.tilt.x = clamp1((x - rest.x) / TILT_RANGE);
    input.tilt.y = clamp1((y - rest.y) / TILT_RANGE);
    input.tilt.on = true;
  };
}

/** A plain-language account of what a visitor can do, for the export panel and the embed's README. */
export function describeInteraction(v: Values, logo: boolean): string[] {
  const s = interactionSettings(v);
  if (!s.on) return ['Interaction is off: the scene ignores the pointer, dragging and scrolling.'];
  const deg = (r: number) => Math.round(Math.abs(r) / DEG);
  const out: string[] = [];
  const where = s.area === 'scene' ? 'while it’s over the scene' : 'anywhere on the page';
  const toward = s.invert ? 'away from' : 'toward';
  if (s.across > 0 || s.up > 0)
    out.push(
      `Turns up to ${deg(s.across)}° side to side and ${deg(s.up)}° up and down ${toward} the pointer ${where}${s.recenter ? ', and settles back when it leaves' : ''}.`,
    );
  if (s.tilt && (s.across > 0 || s.up > 0)) out.push('On phones and tablets, tilting the device turns it instead.');
  if (s.drag) out.push(`Visitors can drag it up to ${deg(s.dragReach)}°${s.spring ? ', and it springs back when let go' : ''}.`);
  if (s.scroll !== 0) out.push(`Turns ${deg(s.scroll)}° either side of your framing as the page scrolls it past.`);
  if (!out.length)
    out.push(
      logo && s.drift > 0
        ? 'Only the logo answers: it drifts toward the pointer while the forms hold still.'
        : 'Nothing turns it yet: raise Side to side or Up and down, or turn on Drag to turn or Scroll turn.',
    );
  else if (logo)
    out.push(
      `The logo ${s.logo === 'scene' ? 'moves with the forms' : 'stays pinned in the frame'}${s.drift > 0 ? ' and drifts toward the pointer' : ''}.`,
    );
  return out;
}
