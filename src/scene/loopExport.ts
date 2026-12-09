// Bakes one motion loop into an exported scene so Blender, Cinema 4D, Maya
// and the web embed play the same seamless loop the app does.
//
// - Transform motion (Float, Drift, the logo's hover, particles) is sampled
//   from the live scene at evenly spaced loop phases and written as keyframes.
// - Surface motion (Ripple, Wobble) lives in the vertex shader, so it is
//   recomputed on the CPU and stored as shape keys (glTF morph targets):
//   key k holds the displacement at phase k/K, and the weights hand over from
//   key to key around the loop. The last keyframe repeats the first, so the
//   clip loops without a seam.
import {
  AnimationClip,
  BufferAttribute,
  Float32BufferAttribute,
  Matrix4,
  NumberKeyframeTrack,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
  type BufferGeometry,
  type KeyframeTrack,
  type Mesh,
  type Object3D,
} from 'three';
import { applyMotion, holdMotion } from './motion';
import type { PatternUniforms, SurfaceMaterial } from './materials';
import { bridge } from './bridge';

export type MeshLink = { live: Mesh; out: Mesh; parentInv: Matrix4 };
export type GroupLink = { live: Object3D; out: Object3D };

export type LoopBake = { clip: AnimationClip | null; clones: BufferGeometry[]; notes: string[] };

const TAU = Math.PI * 2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const _rel = new Vector3();

/**
 * CPU twin of MOTION_VERTEX_GLSL's sfMotion: the displacement at loop phase t (`world` places p for the logo calm,
 * `sway` is the vertex's root-to-tip value for strands that move in the current).
 */
function displacement(p: Vector3, n: Vector3, t: number, sf: PatternUniforms, out: Vector3, world: Matrix4, sway = 0) {
  out.set(0, 0, 0);
  const ph = sf.sfWavePhase.value;
  let calm = 1;
  const R = sf.sfLogoR.value;
  if (R > 0) {
    _rel.copy(p).applyMatrix4(world).sub(sf.sfLogoCenter.value);
    const along = _rel.dot(sf.sfLogoAxis.value);
    _rel.addScaledVector(sf.sfLogoAxis.value, -along);
    calm = smooth(R * 0.9, R * 1.9, _rel.length());
  }
  const wob = sf.sfWobble.value * calm;
  if (wob > 0) {
    const k3x = 0.62, k3y = 0.55, k3z = -0.56;
    const k4x = -0.35, k4y = 0.8, k4z = 0.48;
    const l3 = Math.hypot(k3x, k3y, k3z);
    const l4 = Math.hypot(k4x, k4y, k4z);
    const f3 = sf.sfWobbleFreq.value;
    const f4 = f3 * 1.47;
    const a3 = TAU * (((p.x * k3x + p.y * k3y + p.z * k3z) / l3) * f3 - t + ph);
    const a4 = TAU * (((p.x * k4x + p.y * k4y + p.z * k4z) / l4) * f4 + 2 * t + ph * 2.3);
    const w = wob * (0.62 * Math.sin(a3) + 0.38 * Math.sin(a4));
    out.addScaledVector(sf.sfWobbleShared.value > 0.5 ? sf.sfWaveAxis.value : n, w);
  }
  const swayAmp = sf.sfSway.value * calm;
  if (swayAmp > 0 && sway > 0) {
    const kc = sf.sfWaveDir.value;
    const sl = Math.hypot(kc.z, kc.x) || 1;
    const sx = -kc.z / sl, sz = kc.x / sl;
    const h = sway * sway;
    const f = sf.sfSwayFreq.value;
    const b1 = TAU * (p.dot(kc) * f - t + ph);
    const b2 = TAU * ((p.x * sx + p.z * sz) * f * 1.7 + 2 * t + ph * 1.3);
    const lean = swayAmp * h * (0.35 + 0.65 * Math.sin(b1));
    const drift = swayAmp * h * 0.3 * Math.sin(b2);
    out.x += kc.x * lean + sx * drift;
    out.y += kc.y * lean;
    out.z += kc.z * lean + sz * drift;
  }
  const wave = sf.sfWave.value * calm;
  if (wave > 0) {
    const k1 = sf.sfWaveDir.value;
    const k2 = new Vector3(-k1.z, 0.45, k1.x).normalize();
    const s1 = sf.sfWaveFreq.value;
    const s2 = s1 * 1.63;
    const a1 = TAU * (p.dot(k1) * s1 - t + ph);
    const a2 = TAU * (p.dot(k2) * s2 + 2 * t + ph * 1.7);
    out.addScaledVector(sf.sfWaveAxis.value, wave * (0.72 * Math.sin(a1) + 0.28 * Math.sin(a2)));
  }
  return out;
}

function surfaceMotion(mesh: Mesh): PatternUniforms | null {
  const m = mesh.material as SurfaceMaterial;
  const sf = m?.userData?.surface ? m.userData.sf : null;
  if (!sf) return null;
  const swaying = sf.sfSway.value > 0 && !!mesh.geometry.getAttribute('sway');
  return sf.sfWave.value > 0 || sf.sfWobble.value > 0 || swaying ? sf : null;
}

/** Bytes the shape keys would take at `keys` keys per loop. */
export function shapeKeyBytes(meshes: MeshLink[], keys: number) {
  return meshes.reduce((n, l) => n + (surfaceMotion(l.live) ? l.live.geometry.getAttribute('position').count * keys * 12 : 0), 0);
}

export function bakeLoop(meshes: MeshLink[], groups: GroupLink[], opts: { duration: number; samples: number; shapeKeys: number; budgetBytes: number }): LoopBake {
  const live = bridge.scene;
  const notes: string[] = [];
  const clones: BufferGeometry[] = [];
  const tracks: KeyframeTrack[] = [];
  if (!live) return { clip: null, clones, notes };
  const N = Math.max(4, Math.round(opts.samples));
  const times = Array.from({ length: N + 1 }, (_, j) => (j / N) * opts.duration);

  // Sample every linked node's transform around the loop.
  type Series = { pos: number[]; quat: number[]; scale: number[] };
  const series = new Map<Object3D, Series>();
  const all: [Object3D, () => Matrix4][] = [
    ...meshes.map((l): [Object3D, () => Matrix4] => [l.out, () => new Matrix4().multiplyMatrices(l.parentInv, l.live.matrixWorld)]),
    ...groups.map((g): [Object3D, () => Matrix4] => [g.out, () => new Matrix4().compose(g.live.position, g.live.quaternion, g.live.scale)]),
  ];
  for (const [o] of all) series.set(o, { pos: [], quat: [], scale: [] });
  const p = new Vector3();
  const q = new Quaternion();
  const s = new Vector3();
  holdMotion(true);
  try {
    for (let j = 0; j < N; j++) {
      applyMotion(j / N);
      live.updateMatrixWorld(true);
      for (const [o, matrix] of all) {
        matrix().decompose(p, q, s);
        const sr = series.get(o)!;
        // Keep quaternions on one hemisphere so interpolation takes the short way.
        const n = sr.quat.length;
        if (n >= 4 && q.x * sr.quat[n - 4] + q.y * sr.quat[n - 3] + q.z * sr.quat[n - 2] + q.w * sr.quat[n - 1] < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        sr.pos.push(p.x, p.y, p.z);
        sr.quat.push(q.x, q.y, q.z, q.w);
        sr.scale.push(s.x, s.y, s.z);
      }
    }
  } finally {
    applyMotion(0);
    holdMotion(false);
    live.updateMatrixWorld(true);
    bridge.invalidate();
  }
  const varies = (a: number[], stride: number) => {
    for (let i = stride; i < a.length; i++) if (Math.abs(a[i] - a[i % stride]) > 1e-5) return true;
    return false;
  };
  for (const [o] of all) {
    const sr = series.get(o)!;
    // Close the loop: the last key repeats the first.
    sr.pos.push(...sr.pos.slice(0, 3));
    sr.quat.push(...sr.quat.slice(0, 4));
    sr.scale.push(...sr.scale.slice(0, 3));
    if (varies(sr.pos, 3)) tracks.push(new VectorKeyframeTrack(`${o.uuid}.position`, times, sr.pos));
    if (varies(sr.quat, 4)) tracks.push(new QuaternionKeyframeTrack(`${o.uuid}.quaternion`, times, sr.quat));
    if (varies(sr.scale, 3)) tracks.push(new VectorKeyframeTrack(`${o.uuid}.scale`, times, sr.scale));
  }

  // Surface motion as shape keys, within a size budget.
  let keys = Math.max(4, Math.round(opts.shapeKeys));
  while (keys > 4 && shapeKeyBytes(meshes, keys) > opts.budgetBytes) keys = Math.max(4, Math.floor(keys / 2));
  if (keys < opts.shapeKeys && shapeKeyBytes(meshes, keys) > 0) notes.push(`Surface motion uses ${keys} shape keys per loop to keep the file small.`);
  let spent = 0;
  let skipped = 0;
  const pv = new Vector3();
  const nv = new Vector3();
  const dv = new Vector3();
  for (const link of meshes) {
    const sf = surfaceMotion(link.live);
    if (!sf) continue;
    const pos = link.live.geometry.getAttribute('position') as BufferAttribute;
    const nor = link.live.geometry.getAttribute('normal') as BufferAttribute | undefined;
    const swayAttr = link.live.geometry.getAttribute('sway') as BufferAttribute | undefined;
    const cost = pos.count * keys * 12;
    if (spent + cost > opts.budgetBytes) {
      skipped++;
      continue;
    }
    spent += cost;
    // Never write morph targets onto geometry the live view still uses.
    let geo = link.out.geometry;
    if (geo === link.live.geometry) {
      geo = geo.clone();
      clones.push(geo);
      link.out.geometry = geo;
    }
    const targets: Float32BufferAttribute[] = [];
    for (let k = 0; k < keys; k++) {
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        pv.fromBufferAttribute(pos, i);
        if (nor) nv.fromBufferAttribute(nor, i).normalize();
        else nv.set(0, 0, 0);
        displacement(pv, nv, k / keys, sf, dv, link.live.matrixWorld, swayAttr ? swayAttr.getX(i) : 0);
        arr[i * 3] = dv.x;
        arr[i * 3 + 1] = dv.y;
        arr[i * 3 + 2] = dv.z;
      }
      const attr = new Float32BufferAttribute(arr, 3);
      attr.name = `Loop ${String(k + 1).padStart(2, '0')}`;
      targets.push(attr);
    }
    geo.morphAttributes.position = targets;
    geo.morphTargetsRelative = true;
    link.out.updateMorphTargets();
    const kt = Array.from({ length: keys + 1 }, (_, k) => (k / keys) * opts.duration);
    const values: number[] = [];
    for (let k = 0; k <= keys; k++) for (let m = 0; m < keys; m++) values.push(m === k % keys ? 1 : 0);
    tracks.push(new NumberKeyframeTrack(`${link.out.uuid}.morphTargetInfluences`, kt, values));
  }
  if (skipped) notes.push(`${skipped} dense ${skipped === 1 ? 'surface keeps' : 'surfaces keep'} still in the file to stay under the size limit; their objects still move.`);

  return { clip: tracks.length ? new AnimationClip('Formscape loop', opts.duration, tracks) : null, clones, notes };
}
