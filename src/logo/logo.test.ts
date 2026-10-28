import { describe, expect, it } from 'vitest';
import { BufferAttribute, Matrix4, PerspectiveCamera, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
import { defaultDoc } from '../state/doc';
import { buildLogoGeometry, parseLogo } from './ingest';
import { SAMPLE_LOGO } from './sample';
import { docFrameCamera, logoPose, placeLogo, poseRotation, poseValues, positionValues, rotationValues } from './place';
import { clearForLogo, liftAt, makeKeepOut } from './keepout';
import { GENERATORS } from '../generators';
import { defaultsOf } from '../state/params';
import { SAMPLE_SVG } from '../generators/sample-svg';

// A ring with an even-odd hole and a leaf, in a 120-unit box: the ring spans 6..114,
// so its center is 60 and one unit-space length is 108 px.
const RING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <path fill="#f0a85a" fill-rule="evenodd" d="M60 6a54 54 0 1 1 0 108a54 54 0 1 1 0-108zm0 14a40 40 0 1 0 0 80a40 40 0 1 0 0-80z"/>
  <path fill="#ffffff" d="M36 74c6-22 24-36 50-36c-4 24-22 40-50 36z"/>
</svg>`;
const unit = (x: number, y: number): [number, number] => [(x - 60) / 108, -(y - 60) / 108];

describe('logo ingestion', () => {
  const logo = parseLogo(SAMPLE_LOGO)!;
  const ring = parseLogo(RING)!;

  it('splits fills by color and normalizes to unit size', () => {
    expect(logo).not.toBeNull();
    expect(logo.layers.map((l) => l.color).sort()).toEqual(['#ba4a00', '#e87035']);
    expect(Math.max(logo.width, logo.height)).toBeCloseTo(1, 2);
  });

  it('keeps a ring’s hole open in the distance field', () => {
    expect(ring.field.sample(...unit(60, 13))).toBeLessThan(0); // on the ring
    expect(ring.field.sample(...unit(60, 30))).toBeGreaterThan(0); // in the hole, clear of the leaf
    expect(ring.field.sample(...unit(60, -30))).toBeGreaterThan(0.2); // well outside
  });

  it('builds caps and sides per color, centered on z = 0', () => {
    const { parts } = buildLogoGeometry(logo, 0.2, 0.5);
    expect(parts).toHaveLength(2);
    for (const p of parts) {
      expect(p.cap.getAttribute('position').count).toBeGreaterThan(0);
      expect(p.side.getAttribute('position').count).toBeGreaterThan(0);
      p.cap.computeBoundingBox();
      expect(p.cap.boundingBox!.max.z).toBeCloseTo(0.1, 3);
      expect(p.cap.boundingBox!.min.z).toBeCloseTo(-0.1, 3);
    }
  });
});

describe('logo keep-out', () => {
  const logo = parseLogo(SAMPLE_LOGO)!;
  const doc = defaultDoc();
  doc.logo = { ...doc.logo, enabled: true };
  const ko = makeKeepOut(logo, placeLogo(doc), 0.2, 0.5);

  it('brings the logo forward past a sheet that crosses it, without denting the sheet', () => {
    const sheet = new PlaneGeometry(24, 16, 120, 80);
    const { items, clones, lift } = clearForLogo([{ geometry: sheet, position: [0, 0, 1.2], t: 0, index: 0 }], ko, new Matrix4());
    expect(clones).toHaveLength(0);
    expect(items[0].geometry).toBe(sheet);
    // The sheet sits 1.2 in front of the target, so the logo's back face must clear it.
    expect(lift - ko.half).toBeGreaterThan(1.2);
  });

  it('parts the ground under the logo smoothly', () => {
    const ground = new PlaneGeometry(40, 30, 160, 120);
    ground.rotateX(-Math.PI / 2);
    // A ridge that rises through the logo's lower half, in front of it.
    const pos = ground.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, 1.5 * Math.exp(-((pos.getZ(i) / 6) ** 2)));
    const { items, clones } = clearForLogo([{ geometry: ground, position: [0, -1, 2], t: 0, index: 0, still: true }], ko, new Matrix4());
    expect(clones).toHaveLength(1);
    const out = items[0].geometry.getAttribute('position') as BufferAttribute;
    const q = new Vector3();
    for (let i = 0; i < out.count; i++) {
      q.fromBufferAttribute(out, i).add(new Vector3(0, -1, 2));
      // Nothing in front of the logo covers it.
      if (ko.depth(q) > -ko.half) expect(ko.footprint(q)).toBeGreaterThan(0);
    }
  });

  it('slides rigid pieces aside instead of denting them', () => {
    const ball = new SphereGeometry(0.6, 16, 12);
    const { items, clones } = clearForLogo([{ geometry: ball, position: [0.2, 0, 0.5], t: 0, index: 1, rigid: true }], ko, new Matrix4());
    expect(clones).toHaveLength(0);
    expect(items[0].geometry).toBe(ball);
    const c = new Vector3(...items[0].position!);
    expect(ko.footprint(c)).toBeGreaterThanOrEqual(ko.clear + 0.6 - 1e-6);
  });

  it('measures the lift for a live camera without reshaping anything', () => {
    const sheet = new PlaneGeometry(24, 16, 120, 80);
    const items = [{ geometry: sheet, position: [0, 0, 1.2] as [number, number, number], t: 0, index: 0 }];
    const before = Float32Array.from(sheet.getAttribute('position').array);
    // From the saved camera the sheet is in front of the logo, so it lifts past it.
    const front = liftAt(items, ko, new Matrix4());
    expect(front - ko.half).toBeGreaterThan(1.2);
    expect(front).toBeLessThanOrEqual(ko.planeDistance * 0.6 + 1e-6);
    // Orbit round to look from behind: the same sheet is now behind the logo, so it stays put.
    const [x, y, z] = doc.camera.position;
    const [tx, , tz] = doc.camera.target;
    const behind = makeKeepOut(logo, placeLogo({ ...doc, camera: { ...doc.camera, position: [2 * tx - x, y, 2 * tz - z] } }), 0.2, 0.5);
    expect(liftAt(items, behind, new Matrix4())).toBe(0);
    expect(Array.from(sheet.getAttribute('position').array)).toEqual(Array.from(before));
  });
});

describe('logo pose', () => {
  const doc = defaultDoc();
  const free = (extra: Record<string, number | string>) => ({ ...doc, logo: { ...doc.logo, enabled: true, place: 'free', ...extra } });

  it('centered sits on the target, facing the camera', () => {
    const p = placeLogo({ ...doc, logo: { ...doc.logo, enabled: true, x: 0.3 } });
    expect(p.center.distanceTo(new Vector3(...doc.camera.target))).toBeLessThan(1e-6);
    const toCamera = new Vector3(...doc.camera.position).sub(p.center).normalize();
    expect(p.normal.dot(toCamera)).toBeCloseTo(1, 5);
  });

  it('lands where Across and Up say in the frame, at any depth', () => {
    const cam = docFrameCamera(doc);
    const camera = new PerspectiveCamera(cam.fov, cam.aspect, 0.1, 400);
    camera.position.copy(cam.position);
    camera.lookAt(...doc.camera.target);
    camera.updateMatrixWorld();
    for (const z of [-0.8, 0, 0.4]) {
      const { center } = logoPose(cam, poseValues(free({ x: 0.25, y: -0.2, z }).logo), 0.22);
      const ndc = center.clone().project(camera);
      expect(ndc.x).toBeCloseTo(0.5, 4);
      expect(ndc.y).toBeCloseTo(-0.4, 4);
    }
  });

  it('keeps its size in the frame however deep it sits', () => {
    const cam = docFrameCamera(doc);
    const near = logoPose(cam, poseValues(free({ z: 0.5 }).logo), 0.22);
    const far = logoPose(cam, poseValues(free({ z: -1 }).logo), 0.22);
    const along = (c: Vector3) => c.clone().sub(cam.position).dot(cam.forward);
    expect(near.scale / along(near.center)).toBeCloseTo(far.scale / along(far.center), 6);
  });

  it('reads its position and rotation back from a pose', () => {
    const cam = docFrameCamera(doc);
    const vals = poseValues(free({ x: -0.31, y: 0.12, z: -0.45, angle: 35, tilt: -20, roll: 70 }).logo);
    const { center, quaternion } = logoPose(cam, vals, 0.22);
    const back = positionValues(cam, center);
    expect(back.x).toBeCloseTo(-0.31, 5);
    expect(back.y).toBeCloseTo(0.12, 5);
    expect(back.z).toBeCloseTo(-0.45, 5);
    const facing = logoPose(cam, poseValues(free({}).logo), 0.22).quaternion;
    const turned = rotationValues(facing.clone().invert().multiply(quaternion));
    expect(turned.angle).toBeCloseTo(35, 4);
    expect(turned.tilt).toBeCloseTo(-20, 4);
    expect(turned.roll).toBeCloseTo(70, 4);
    expect(poseRotation(turned).angleTo(poseRotation(vals))).toBeLessThan(1e-6);
  });

  it('keeps forms clear of a logo moved off center', () => {
    const logo = parseLogo(SAMPLE_LOGO)!;
    const placement = placeLogo(free({ x: 0.3, y: 0.2, z: -0.2 }));
    const ko = makeKeepOut(logo, placement, 0.2, 0.5);
    // A point on the mark is inside its footprint; a point beside it on screen is not. The
    // sample's center falls between its bands, so probe the orb: 3 cells right of center and
    // 4.5 up, on a mark 14 cells wide and 15 tall.
    const onOrb = placement.center
      .clone()
      .addScaledVector(placement.right, ko.halfW * (3 / 7))
      .addScaledVector(placement.up, ko.halfH * (4.5 / 7.5))
      .addScaledVector(placement.normal, 0.5);
    expect(ko.footprint(onOrb)).toBeLessThan(0.05);
    expect(ko.footprint(placement.center.clone().addScaledVector(placement.right, ko.halfW * 3))).toBeGreaterThan(0);
    // A sheet in front of it, across its spot in the frame, lifts it.
    const sheet = new PlaneGeometry(40, 30, 160, 120);
    const at = placement.center.clone().addScaledVector(placement.normal, 1);
    const { lift } = clearForLogo([{ geometry: sheet, position: [at.x, at.y, at.z], t: 0, index: 0 }], ko, new Matrix4());
    expect(lift - ko.half).toBeGreaterThan(0.9);
  });
});

describe('generators that plan for a logo', () => {
  const logo = parseLogo(SAMPLE_LOGO)!;
  const assets = { source: { kind: 'svg' as const, name: 'Sample', text: SAMPLE_SVG, sample: true }, version: 0 };

  it('a wall leaves out the blocks in the way, opening a window, instead of shoving them into their neighbors', () => {
    const v = { ...defaultsOf(GENERATORS.stilllife.params), arrange: 'grid', kit: 'boxes', count: 90, size: 0.7, sizeVar: 0.05, tumble: 0 };
    const items = GENERATORS.stilllife.build(v, { seed: 27, logo: true, assets });
    expect(items.every((it) => it.makeRoom === 'drop')).toBe(true);
    const doc = defaultDoc();
    doc.logo = { ...doc.logo, enabled: true };
    const ko = makeKeepOut(logo, placeLogo(doc), 0.2, 0.5);
    const { items: out } = clearForLogo(items, ko, new Matrix4());
    const dropped = out.filter((it) => it.dropped);
    expect(dropped.length).toBeGreaterThan(0);
    expect(dropped.length).toBeLessThan(items.length / 3);
    // Nothing moved: every block is where the wall put it, or gone.
    out.forEach((it, i) => expect(it.position).toEqual(items[i].position));
  });

  it('with three Strata blocks, the middle one steps back behind the logo', () => {
    const v = defaultsOf(GENERATORS.strata.params);
    const plain = GENERATORS.strata.build({ ...v, blocks: 3, casing: true }, { seed: 5, assets });
    const withLogo = GENERATORS.strata.build({ ...v, blocks: 3, casing: true }, { seed: 5, logo: true, assets });
    const zOf = (items: typeof plain, group: number) => items.find((it) => it.group === group)!.position![2];
    expect(zOf(withLogo, 1)).toBeLessThan(zOf(plain, 1) - 1);
    expect(Math.abs(zOf(withLogo, 0) - zOf(plain, 0))).toBeLessThan(1e-9);
  });
});
