// The keep-out: the room generated forms must leave around the logo. It is
// the logo's own volume grown by the clear space, plus the column of space
// between the camera and the logo, because legibility is decided along the
// view rays. Generated geometry is moved out of it once, when the scene is
// built, so the result is deterministic and exports as it looks:
//
//   - sheets, ribbons, tubes and blobs keep their shape: the logo comes
//     forward along the view axis until it sits in front of them, scaled so
//     its size in the frame doesn't change (denting them read as damage);
//   - terrain dips under the logo's width, so hills part for it;
//   - rigid pieces (still-life primitives) slide sideways out of the column.
import { BufferAttribute, Euler, Matrix3, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { GenItem } from '../generators/types';
import type { ParsedLogo } from './ingest';
import type { LogoPlacement } from './place';

export type KeepOut = {
  placement: LogoPlacement;
  /** Clear space in world units. */
  clear: number;
  /** Half the logo's thickness in world units. */
  half: number;
  /** Half the logo's width and height in world units. */
  halfW: number;
  halfH: number;
  /** A sphere that holds the logo plus its clear space, in world units. */
  radius: number;
  /** Distance from the camera to the logo plane (perspective only). */
  planeDistance: number;
  /** Signed distance of q, projected through the camera onto the logo plane, to the logo outline (world units; negative inside). */
  footprint: (q: Vector3) => number;
  /**
   * Where q lands on the logo plane seen from the camera, in the plane's right/up coordinates
   * (world units from the logo's center), and the ratio of q's distance from the camera to the
   * plane's along that ray (1 on the plane, smaller in front). Null when q is behind the camera.
   */
  project: (q: Vector3) => { x: number; y: number; k: number } | null;
  /** How far q sits in front of the logo plane, toward the camera. */
  depth: (q: Vector3) => number;
};

export function makeKeepOut(logo: ParsedLogo, placement: LogoPlacement, thickness: number, clearance: number): KeepOut {
  const s = placement.scale;
  const clear = clearance * logo.height * s;
  const { center, right, up, normal, camera, view, ortho } = placement;
  // The camera in the logo plane's coordinates. Centered and unrotated, it sits on the plane's normal (cx = cy = 0).
  const toCam = camera.clone().sub(center);
  const D = toCam.dot(normal);
  const cx = toCam.dot(right);
  const cy = toCam.dot(up);
  // Orthographic rays run along the view axis; how steeply they meet the (possibly turned) plane.
  const vn = view.dot(normal);
  const vx = view.dot(right);
  const vy = view.dot(up);
  const tmp = new Vector3();
  const hit = { x: 0, y: 0, k: 1 };
  const project = (q: Vector3) => {
    tmp.copy(q).sub(center);
    const x = tmp.dot(right);
    const y = tmp.dot(up);
    const d = tmp.dot(normal);
    if (ortho) {
      if (Math.abs(vn) < 1e-3) return null;
      const t = d / vn;
      hit.x = x - vx * t;
      hit.y = y - vy * t;
      hit.k = 1;
      return hit;
    }
    const along = D - d;
    if (along <= 1e-3 || D <= 1e-3) return null;
    hit.k = along / D;
    hit.x = cx + (x - cx) / hit.k;
    hit.y = cy + (y - cy) / hit.k;
    return hit;
  };
  const footprint = (q: Vector3) => {
    const h = project(q);
    return h ? logo.field.sample(h.x / s, h.y / s) * s : Infinity;
  };
  const depth = (q: Vector3) => tmp.copy(q).sub(center).dot(normal);
  return {
    placement,
    clear,
    half: (thickness * s) / 2,
    halfW: (logo.width * s) / 2,
    halfH: (logo.height * s) / 2,
    radius: Math.hypot(logo.width, logo.height) * 0.5 * s + clear,
    planeDistance: D,
    footprint,
    project,
    depth,
  };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function itemMatrix(item: GenItem): Matrix4 {
  const sc = item.scale ?? 1;
  return new Matrix4().compose(
    new Vector3(...(item.position ?? [0, 0, 0])),
    new Quaternion().setFromEuler(new Euler(...(item.rotation ?? [0, 0, 0]))),
    typeof sc === 'number' ? new Vector3(sc, sc, sc) : new Vector3(...sc),
  );
}

/**
 * Clears the keep-out. `composition` maps the generator's space to world space.
 * Returns the items (moved geometry is cloned first), the clones to dispose
 * later, and `lift`: how far the logo must come toward the camera to sit in
 * front of the sheets and ribbons under it. The logo is scaled to match, so it
 * keeps its size in the frame.
 */
export function clearForLogo(items: GenItem[], ko: KeepOut, composition: Matrix4): { items: GenItem[]; clones: BufferGeometry[]; lift: number } {
  const clones: BufferGeometry[] = [];
  const { up } = ko.placement;
  // A wide falloff, scaled to the logo, so the ground parts in one smooth sweep instead of a notch with walls.
  const feather = ko.clear + Math.max(ko.halfW, ko.halfH) * 1.4;
  const behindBy = ko.half + ko.clear;
  // Room in front of the forms for the clear space and for motion (ripple and float move them a little).
  const margin = ko.half + ko.clear * 0.3;
  const q = new Vector3();
  const shift = new Vector3();
  let lift = 0;

  // Rigid pieces move by group, so a piece and what it holds stay together.
  const groups = new Map<string, { item: GenItem; world: Matrix4 }[]>();
  items.forEach((item, i) => {
    if (!item.rigid) return;
    const key = item.group !== undefined ? `g${item.group}` : `i${i}`;
    groups.set(key, [...(groups.get(key) ?? []), { item, world: composition.clone().multiply(itemMatrix(item)) }]);
  });
  const slides = new Map<string, Vector3 | null>();
  for (const [key, members] of groups) slides.set(key, slideGroup(members, composition, ko));

  const out = items.map((item, i) => {
    if (item.role === 'water') return item;
    const world = composition.clone().multiply(itemMatrix(item));
    if (item.rigid) {
      const delta = slides.get(item.group !== undefined ? `g${item.group}` : `i${i}`);
      if (!delta) return item;
      if (item.makeRoom === 'drop') return { ...item, dropped: true };
      const p = item.position ?? [0, 0, 0];
      return { ...item, position: [p[0] + delta.x, p[1] + delta.y, p[2] + delta.z] as [number, number, number] };
    }
    const pos = item.geometry.getAttribute('position') as BufferAttribute;

    if (!item.still) {
      // Sheets, ribbons and blobs keep their shape; the logo comes forward past whatever crosses its outline.
      for (let i = 0; i < pos.count; i++) {
        q.fromBufferAttribute(pos, i).applyMatrix4(world);
        const d = ko.depth(q);
        if (d + margin > lift && ko.footprint(q) < ko.clear * 0.5) lift = d + margin;
      }
      return item;
    }

    // Terrain: lower the ground under the logo's width so its lower edge stays clear.
    const toLocal = new Matrix3().setFromMatrix4(world.clone().invert());
    const moved = Float32Array.from(pos.array as Float32Array);
    const touched = new Uint8Array(pos.count);
    let any = false;
    for (let i = 0; i < pos.count; i++) {
      q.fromBufferAttribute(pos, i).applyMatrix4(world);
      const d = ko.depth(q);
      // Full depth from the logo's back face forward, easing to nothing further back, so there is no wall where the dip ends.
      const wd = smoothstep(-(behindBy + feather), -ko.half, d);
      if (wd <= 0) continue;
      const h = ko.project(q);
      if (!h) continue;
      const { x, y, k } = h;
      const drop = y + ko.halfH + ko.clear;
      if (drop <= 0) continue;
      // The deeper the dip, the wider the valley, so its sides stay gentle slopes rather than walls.
      const wx = 1 - smoothstep(ko.halfW + ko.clear, ko.halfW + ko.clear + feather + drop * 2.5, Math.abs(x));
      const need = drop * k;
      if (wx <= 0) continue;
      // Down the logo plane's up axis, which keeps depth, so the projected drop is exact.
      shift.copy(up).multiplyScalar(-need * wx * wd).applyMatrix3(toLocal);
      moved[i * 3] += shift.x;
      moved[i * 3 + 1] += shift.y;
      moved[i * 3 + 2] += shift.z;
      touched[i] = 1;
      any = true;
    }
    if (!any) return item;
    const geometry = item.geometry.clone();
    geometry.setAttribute('position', new BufferAttribute(moved, 3));
    reshade(geometry, item.geometry.getAttribute('normal') as BufferAttribute | undefined, touched);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    clones.push(geometry);
    return { ...item, geometry };
  });
  // Never closer than 40% of the way from the camera.
  if (!ko.placement.ortho) lift = Math.min(lift, ko.planeDistance * 0.6);
  return { items: out, clones, lift };
}

/**
 * How far the logo must come toward the camera to sit in front of everything that
 * crosses its outline, from a sample of at most `maxSamples` points. Used while the
 * camera moves (orbit, turntable), when rebuilding the clearance would be too slow:
 * the logo floats forward instead, and pieces settle around it when the camera stops.
 */
export function liftAt(items: GenItem[], ko: KeepOut, composition: Matrix4, maxSamples = 60000): number {
  const total = items.reduce((n, it) => n + (it.role === 'water' ? 0 : it.geometry.getAttribute('position').count), 0);
  const stride = Math.max(1, Math.ceil(total / maxSamples));
  const margin = ko.half + ko.clear * 0.3;
  const q = new Vector3();
  let lift = 0;
  for (const item of items) {
    if (item.role === 'water' || item.dropped) continue;
    const world = composition.clone().multiply(itemMatrix(item));
    const pos = item.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < pos.count; i += stride) {
      q.fromBufferAttribute(pos, i).applyMatrix4(world);
      const d = ko.depth(q);
      if (d + margin > lift && ko.footprint(q) < ko.clear * 0.5) lift = d + margin;
    }
  }
  return ko.placement.ortho ? lift : Math.min(lift, ko.planeDistance * 0.6);
}

/**
 * Rigid pieces keep their shape. A group (pieces sharing `group`, such as a
 * glass block and the bands inside it) moves as one: if any of its points sits
 * over the logo's clear space and in front of the logo's back, the whole group
 * slides sideways within the logo plane, away from the center, until none does.
 * Returns the slide in composition space, or null when the group can stay.
 */
function slideGroup(members: { item: GenItem; world: Matrix4 }[], composition: Matrix4, ko: KeepOut): Vector3 | null {
  // A sample of each member's points in world space (every point for small meshes).
  const pts: Vector3[] = [];
  for (const { item, world } of members) {
    const pos = item.geometry.getAttribute('position') as BufferAttribute;
    const stride = Math.max(1, Math.floor(pos.count / 1500));
    for (let i = 0; i < pos.count; i += stride) pts.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(world));
  }
  const limit = -(ko.half + ko.clear * 0.5);
  const q = new Vector3();
  const overlaps = (shift: Vector3) => pts.some((p) => ko.depth(q.copy(p).add(shift)) > limit && ko.footprint(q) < ko.clear);
  const zero = new Vector3();
  if (!overlaps(zero)) return null;

  const { right, up, center } = ko.placement;
  const c = pts.reduce((acc, p) => acc.add(p), new Vector3()).multiplyScalar(1 / Math.max(1, pts.length));
  const rel = c.sub(center);
  const dir = right.clone().multiplyScalar(rel.dot(right)).addScaledVector(up, rel.dot(up));
  if (dir.lengthSq() < 1e-8) {
    const a = (members[0].item.index * 2.399963) % (Math.PI * 2);
    dir.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
  }
  dir.normalize();
  const step = ko.clear * 0.2 + 0.04 * ko.placement.scale;
  const shift = new Vector3();
  for (let k = 0; k < 160 && overlaps(shift); k++) shift.addScaledVector(dir, step);
  return shift.applyMatrix3(new Matrix3().setFromMatrix4(composition.clone().invert()));
}

/**
 * New normals where points moved, the original ones everywhere else. Moved points
 * that share a position (UV seams) blend their normals, but only with neighbours
 * facing within 60°, so real creases stay sharp.
 */
function reshade(geometry: BufferGeometry, original: BufferAttribute | undefined, touched: Uint8Array) {
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal') as BufferAttribute;
  const pos = geometry.getAttribute('position') as BufferAttribute;
  if (original && original.count === normal.count)
    for (let i = 0; i < normal.count; i++) if (!touched[i]) normal.setXYZ(i, original.getX(i), original.getY(i), original.getZ(i));
  const groups = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    if (!touched[i]) continue;
    const key = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    const g = groups.get(key);
    if (g) g.push(i);
    else groups.set(key, [i]);
  }
  const a = new Vector3();
  const b = new Vector3();
  const sum = new Vector3();
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    const blended = ids.map((i) => {
      a.fromBufferAttribute(normal, i);
      sum.set(0, 0, 0);
      for (const j of ids) if (a.dot(b.fromBufferAttribute(normal, j)) > 0.5) sum.add(b);
      return sum.normalize().clone();
    });
    ids.forEach((i, k) => normal.setXYZ(i, blended[k].x, blended[k].y, blended[k].z));
  }
  normal.needsUpdate = true;
}
