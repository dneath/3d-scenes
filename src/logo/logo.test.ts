import { describe, expect, it } from 'vitest';
import { BufferAttribute, Matrix4, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
import { defaultDoc } from '../state/doc';
import { buildLogoGeometry, parseLogo } from './ingest';
import { SAMPLE_LOGO } from './sample';
import { placeLogo } from './place';
import { clearForLogo, liftAt, makeKeepOut } from './keepout';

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
    const parts = buildLogoGeometry(logo, 0.2, 0.5);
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
