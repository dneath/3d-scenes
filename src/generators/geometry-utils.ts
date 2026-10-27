import { BufferAttribute, BufferGeometry, Box3, Vector3 } from 'three';

/** Average normals of vertices that share a position (UV seams, poles) so displaced spheres show no crease. */
export function weldNormalsByPosition(geometry: BufferGeometry, precision = 1e-4) {
  const pos = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal') as BufferAttribute | undefined;
  if (!normal) return;
  const groups = new Map<string, number[]>();
  const inv = 1 / precision;
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * inv)},${Math.round(pos.getY(i) * inv)},${Math.round(pos.getZ(i) * inv)}`;
    const g = groups.get(key);
    if (g) g.push(i);
    else groups.set(key, [i]);
  }
  const n = new Vector3();
  const acc = new Vector3();
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    acc.set(0, 0, 0);
    for (const i of ids) acc.add(n.fromBufferAttribute(normal, i));
    acc.normalize();
    for (const i of ids) normal.setXYZ(i, acc.x, acc.y, acc.z);
  }
  normal.needsUpdate = true;
}

/** Box-projected UVs for imported meshes that arrive without any, or with UVs in arbitrary units. */
export function boxProjectUVs(geometry: BufferGeometry) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new Box3();
  const size = box.getSize(new Vector3());
  const span = Math.max(size.x, size.y, size.z) || 1;
  const pos = geometry.getAttribute('position');
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const nrm = geometry.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = (pos.getX(i) - box.min.x) / span;
    const y = (pos.getY(i) - box.min.y) / span;
    const z = (pos.getZ(i) - box.min.z) / span;
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    if (az >= ax && az >= ay) {
      uv[i * 2] = x;
      uv[i * 2 + 1] = y;
    } else if (ax >= ay) {
      uv[i * 2] = z;
      uv[i * 2 + 1] = y;
    } else {
      uv[i * 2] = x;
      uv[i * 2 + 1] = z;
    }
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}

/** Uniform scale + recenter so a group of geometries fits `target` world units on its longest side. */
export function fitGeometries(geometries: BufferGeometry[], target: number) {
  const box = new Box3();
  for (const g of geometries) {
    g.computeBoundingBox();
    if (g.boundingBox) box.union(g.boundingBox);
  }
  if (box.isEmpty()) return;
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const k = target / (Math.max(size.x, size.y, size.z) || 1);
  for (const g of geometries) {
    g.translate(-center.x, -center.y, -center.z);
    g.scale(k, k, k);
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
}

/**
 * A flat grid in the XZ plane, facing +Y: the same vertices, UVs and winding as
 * PlaneGeometry(width, depth, nx, nz).rotateX(-π/2), built straight into typed
 * arrays, which is several times faster for the dense terrains.
 */
export function gridXZ(width: number, depth: number, nx: number, nz: number): BufferGeometry {
  const cols = nx + 1;
  const rows = nz + 1;
  const position = new Float32Array(cols * rows * 3);
  const normal = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  for (let iz = 0, v = 0; iz < rows; iz++) {
    const z = -depth / 2 + (iz * depth) / nz;
    for (let ix = 0; ix < cols; ix++, v++) {
      position[v * 3] = -width / 2 + (ix * width) / nx;
      position[v * 3 + 2] = z;
      normal[v * 3 + 1] = 1;
      uv[v * 2] = ix / nx;
      uv[v * 2 + 1] = 1 - iz / nz;
    }
  }
  const index = new Uint32Array(nx * nz * 6);
  for (let iz = 0, k = 0; iz < nz; iz++)
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * cols + ix;
      const b = (iz + 1) * cols + ix;
      const c = b + 1;
      const d = a + 1;
      index[k++] = a;
      index[k++] = b;
      index[k++] = d;
      index[k++] = b;
      index[k++] = c;
      index[k++] = d;
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}
