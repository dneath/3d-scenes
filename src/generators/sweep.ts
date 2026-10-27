// Sweeps a 2D cross-section along a 3D path. Ribbons, sheets with thickness,
// and tubes are all built on this one routine so their UVs agree:
// U runs along the path, V runs around the cross-section.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

export type Frame = { p: Vector3; t: Vector3; n: Vector3; b: Vector3 };

/** Parallel-transport frames: no sudden flips where Frenet frames would spin. */
export function transportFrames(points: Vector3[], closed = false): Frame[] {
  const count = points.length;
  const tangents: Vector3[] = points.map((_, i) => {
    const prev = points[closed ? (i - 1 + count) % count : Math.max(0, i - 1)];
    const next = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
    const t = next.clone().sub(prev);
    return t.lengthSq() < 1e-12 ? new Vector3(1, 0, 0) : t.normalize();
  });

  const t0 = tangents[0];
  const ref = Math.abs(t0.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  let n = ref.clone().sub(t0.clone().multiplyScalar(ref.dot(t0))).normalize();
  const frames: Frame[] = [];
  for (let i = 0; i < count; i++) {
    const t = tangents[i];
    n = n.clone().sub(t.clone().multiplyScalar(n.dot(t)));
    if (n.lengthSq() < 1e-10) n = ref.clone().sub(t.clone().multiplyScalar(ref.dot(t)));
    n.normalize();
    const b = new Vector3().crossVectors(t, n).normalize();
    frames.push({ p: points[i], t, n, b });
  }

  if (closed && count > 2) {
    // Distribute the leftover rotation so the seam meets itself.
    const first = frames[0];
    const last = frames[count - 1];
    const nEnd = last.n.clone().sub(first.t.clone().multiplyScalar(last.n.dot(first.t))).normalize();
    let angle = Math.acos(Math.min(1, Math.max(-1, nEnd.dot(first.n))));
    if (new Vector3().crossVectors(nEnd, first.n).dot(first.t) < 0) angle = -angle;
    for (let i = 0; i < count; i++) {
      const a = (angle * i) / count;
      const f = frames[i];
      const n2 = f.n.clone().multiplyScalar(Math.cos(a)).add(f.b.clone().multiplyScalar(Math.sin(a)));
      f.n = n2.normalize();
      f.b = new Vector3().crossVectors(f.t, f.n).normalize();
    }
  }
  return frames;
}

/** A cross-section; `edge` optionally weights each point (1 on rounded ribbon edges) for the Edge light. */
export type Profile = [number, number][] & { edge?: number[] };
export type ProfileFn = (s: number, ring: number) => Profile;

type SweepOptions = {
  frames: Frame[];
  /** Cross-section at path position s (0..1), as [along n, along b] pairs, counter-clockwise. */
  profile: ProfileFn;
  /** Rotation of the cross-section around the tangent at s, radians. */
  twist?: (s: number) => number;
  /** Extra offset added to the path point at s. */
  offset?: (s: number, f: Frame, w: Vector3, d: Vector3) => Vector3 | null;
  closedPath?: boolean;
  caps?: boolean;
};

export function sweepGeometry({ frames, profile, twist, offset, closedPath = false, caps = true }: SweepOptions): BufferGeometry {
  const rings = frames.length;
  const ringCount = closedPath ? rings + 1 : rings;
  const sample0 = profile(0, 0);
  const P = sample0.length;
  const stride = P + 1; // duplicate first profile point for a clean V seam

  const positions: number[] = [];
  const uvs: number[] = [];
  const edges: number[] = [];
  const indices: number[] = [];
  const hasEdge = !!sample0.edge;
  const w = new Vector3();
  const d = new Vector3();
  const tmp = new Vector3();

  // Perimeter-based V so pattern cells keep their proportions around the section.
  const perimeterV = (pts: [number, number][]) => {
    const acc = [0];
    let total = 0;
    for (let i = 1; i <= pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i % pts.length];
      total += Math.hypot(b[0] - a[0], b[1] - a[1]);
      acc.push(total);
    }
    return acc.map((x) => x / (total || 1));
  };

  for (let r = 0; r < ringCount; r++) {
    const fi = r % rings;
    const f = frames[fi];
    const s = closedPath ? r / rings : rings > 1 ? r / (rings - 1) : 0;
    const pts = profile(s, fi);
    const vs = perimeterV(pts);
    const a = twist ? twist(s) : 0;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // width axis (w) and thickness axis (d) after twist
    w.copy(f.n).multiplyScalar(ca).addScaledVector(f.b, sa);
    d.copy(f.n).multiplyScalar(-sa).addScaledVector(f.b, ca);
    const extra = offset ? offset(s, f, w, d) : null;
    for (let k = 0; k <= P; k++) {
      const [px, py] = pts[k % P];
      tmp.copy(f.p).addScaledVector(w, px).addScaledVector(d, py);
      if (extra) tmp.add(extra);
      positions.push(tmp.x, tmp.y, tmp.z);
      uvs.push(s, vs[k]);
      if (hasEdge) edges.push(pts.edge?.[k % P] ?? 0);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let k = 0; k < P; k++) {
      const a = r * stride + k;
      const b = (r + 1) * stride + k;
      // Counter-clockwise profiles → outward normals: (w, d, t) is right-handed.
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  const sideVertexCount = positions.length / 3;

  if (caps && !closedPath) {
    for (const end of [0, ringCount - 1]) {
      const base = end * stride;
      const center = new Vector3();
      for (let k = 0; k < P; k++) {
        center.x += positions[(base + k) * 3];
        center.y += positions[(base + k) * 3 + 1];
        center.z += positions[(base + k) * 3 + 2];
      }
      center.multiplyScalar(1 / P);
      const start = positions.length / 3;
      positions.push(center.x, center.y, center.z);
      uvs.push(end === 0 ? 0 : 1, 0.5);
      for (let k = 0; k < P; k++) {
        positions.push(positions[(base + k) * 3], positions[(base + k) * 3 + 1], positions[(base + k) * 3 + 2]);
        uvs.push(end === 0 ? 0 : 1, k / P);
      }
      for (let k = 0; k < P; k++) {
        const a = start + 1 + k;
        const b = start + 1 + ((k + 1) % P);
        if (end === 0) indices.push(start, b, a);
        else indices.push(start, a, b);
      }
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  if (hasEdge) {
    // End caps carry no edge light; pad them with zeros.
    while (edges.length < positions.length / 3) edges.push(0);
    geo.setAttribute('edge', new BufferAttribute(new Float32Array(edges), 1));
  }
  geo.computeVertexNormals();
  weldSeamNormals(geo, ringCount, stride, P, closedPath, sideVertexCount);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** Average normals across the duplicated V seam (and the closed-path U seam) so no crease shows. */
function weldSeamNormals(geo: BufferGeometry, ringCount: number, stride: number, P: number, closedPath: boolean, sideCount: number) {
  const normal = geo.getAttribute('normal') as BufferAttribute;
  const n = normal.array as Float32Array;
  const avg = (i: number, j: number) => {
    if (i >= sideCount || j >= sideCount) return;
    const x = n[i * 3] + n[j * 3];
    const y = n[i * 3 + 1] + n[j * 3 + 1];
    const z = n[i * 3 + 2] + n[j * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    n[i * 3] = n[j * 3] = x / len;
    n[i * 3 + 1] = n[j * 3 + 1] = y / len;
    n[i * 3 + 2] = n[j * 3 + 2] = z / len;
  };
  for (let r = 0; r < ringCount; r++) avg(r * stride, r * stride + P);
  if (closedPath) for (let k = 0; k <= P; k++) avg(k, (ringCount - 1) * stride + k);
  normal.needsUpdate = true;
}

/** Flattened capsule: a sheet with rounded edges that catch rim light. */
export function ribbonProfile(width: number, thickness: number, cup: number, segsAcross = 14, segsEdge = 5): Profile {
  const hw = width / 2;
  const r = Math.min(thickness / 2, hw * 0.98);
  const inner = Math.max(0, hw - r);
  const pts: [number, number][] = [];
  const edge: number[] = [];
  const bend = (x: number) => cup * width * 0.18 * (1 - (x / Math.max(1e-6, hw)) ** 2);
  // top edge, left → right
  // Each face gets one extra point just inside its edges: the Edge light covers the cap plus that
  // narrow strip, wide enough to stay a continuous line when the cap itself is under a pixel.
  const e = Math.min(r * 1.5, inner * 0.08);
  const across = (from: number, to: number) => {
    const xs = [from];
    if (e > 0) xs.push(from + Math.sign(to - from) * e);
    for (let i = 1; i < segsAcross; i++) xs.push(from + ((to - from) * i) / segsAcross);
    if (e > 0) xs.push(to - Math.sign(to - from) * e);
    xs.push(to);
    return xs;
  };
  for (const [j, x] of across(-inner, inner).entries()) {
    pts.push([x, r + bend(x)]);
    edge.push(j === 0 || j === segsAcross + (e > 0 ? 2 : 0) ? 1 : 0);
  }
  // right cap, top → bottom
  for (let i = 1; i < segsEdge; i++) {
    const a = Math.PI / 2 - (Math.PI * i) / segsEdge;
    pts.push([inner + r * Math.cos(a), r * Math.sin(a) + bend(inner)]);
    edge.push(1);
  }
  // bottom edge, right → left
  for (const [j, x] of across(inner, -inner).entries()) {
    pts.push([x, -r + bend(x)]);
    edge.push(j === 0 || j === segsAcross + (e > 0 ? 2 : 0) ? 1 : 0);
  }
  // left cap, bottom → top
  for (let i = 1; i < segsEdge; i++) {
    const a = -Math.PI / 2 - (Math.PI * i) / segsEdge;
    pts.push([-inner + r * Math.cos(a), r * Math.sin(a) + bend(-inner)]);
    edge.push(1);
  }
  // Built clockwise in (w, d); reverse to counter-clockwise so normals face out.
  const out: Profile = pts.reverse();
  out.edge = edge.reverse();
  return out;
}

export function circleProfile(radius: number, segs: number, shape: string, ridges = 8, ridgeDepth = 0.18): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    let r = radius;
    let sx = 1;
    let sy = 1;
    if (shape === 'ribbed') r = radius * (1 + ridgeDepth * Math.cos(a * ridges));
    if (shape === 'flat') sy = 0.38;
    if (shape === 'square') {
      // superellipse
      const c = Math.cos(a);
      const s = Math.sin(a);
      const p = 4;
      const k = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), -1 / p);
      r = radius * k;
    }
    pts.push([Math.cos(a) * r * sx, Math.sin(a) * r * sy]);
  }
  return pts;
}
