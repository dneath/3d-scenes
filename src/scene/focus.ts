// Depth of field in the composition's terms, not the camera's. Focus and the
// sharp zone used to be distances from the camera in world units, so a value
// tuned for one framing missed the subject after any zoom, orbit, look or
// seed, and depth of field blurred the whole frame. Now 0 focuses on the point
// the camera orbits, -1 and 1 on the front and back of the composition, and
// the sharp depth is a share of the composition, so they hold in any framing
// and in every export.
import type { ShaderMaterial } from 'three';

/** The circle-of-confusion ramp in postprocessing's CoC shader, which starts blurring the moment a pixel leaves the focus plane. */
const RAMP = 'smoothstep(0.0,focusRange,abs(signedDistance))';

/**
 * Gives postprocessing's circle-of-confusion material a sharp zone: everything
 * within `sharpZone` world units of the focus plane stays fully sharp, and blur
 * then builds over `focusRange`. Throws if the shader no longer has the line it
 * patches, so a library update can't silently bring back blur everywhere.
 */
export function addSharpZone(material: ShaderMaterial): void {
  if (material.uniforms.sharpZone) return;
  if (!material.fragmentShader.includes(RAMP)) throw new Error('Depth of field: the circle-of-confusion shader changed; update addSharpZone.');
  material.uniforms.sharpZone = { value: 0 };
  material.fragmentShader = `uniform float sharpZone;\n${material.fragmentShader.replace(RAMP, 'smoothstep(sharpZone,sharpZone+focusRange,abs(signedDistance))')}`;
  material.needsUpdate = true;
}

export type FocusPlane = {
  /** Distance from the camera to the plane in focus, in world units. */
  focusDistance: number;
  /** Half the depth that stays fully sharp, in world units. */
  sharpZone: number;
  /** How far past the sharp zone the blur takes to reach full strength, in world units. */
  focusRange: number;
};

/**
 * Where to focus, from the camera's distance to the point it orbits and the
 * composition's radius. `focusAt` runs from -1 (the front of the composition)
 * through 0 (the orbit point) to 1 (the back); `sharpDepth` is the share of
 * the composition's radius that stays sharp on either side of the focus plane.
 */
export function focusPlane(subjectDistance: number, radius: number, focusAt: number, sharpDepth: number, near = 0.1): FocusPlane {
  const r = Math.max(0.01, radius);
  const at = Math.min(1, Math.max(-1, focusAt));
  return {
    focusDistance: Math.max(near, subjectDistance + at * r),
    sharpZone: Math.min(1, Math.max(0, sharpDepth)) * r,
    focusRange: r * 0.6,
  };
}
