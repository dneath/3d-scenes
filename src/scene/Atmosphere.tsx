// Backdrop, fog, stage and particles: everything around the composition.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Fog,
  SRGBColorSpace,
  type Group,
  SphereGeometry,
  BoxGeometry,
  TorusGeometry,
  MeshPhysicalMaterial,
  PointsMaterial,
  ShadowMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  AdditiveBlending,
  NormalBlending,
} from 'three';
import { useThree } from '@react-three/fiber';
import { useDoc } from '../state/store';
import { useAssets } from '../state/assets';
import { aspectRatio } from '../state/doc';
import { bool, num, str } from '../state/params';
import { createRng } from '../lib/rng';
import { bridge, useSceneInfo } from './bridge';
import { backdropCanvasSize, backdropFogColor, paintBackdrop } from './backdrop';
import { RIG_AMBIENT } from './Lighting';

export function Atmosphere() {
  return (
    <>
      <Backdrop />
      <SceneFog />
      <Stage />
      <Particles />
    </>
  );
}

function Backdrop() {
  const bg = useDoc((d) => d.background);
  const stops = useDoc((d) => d.stops);
  const seed = useDoc((d) => d.seed);
  const aspect = useDoc((d) => aspectRatio(String(d.view.aspect)));
  const image = useAssets((s) => s.backgroundImage);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const type = str(bg, 'type', 'solid');

  const canvas = useMemo(() => document.createElement('canvas'), []);
  const texture = useMemo(() => {
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [canvas]);
  useEffect(() => () => texture.dispose(), [texture]);

  useLayoutEffect(() => {
    if (type === 'transparent') {
      scene.background = null;
    } else if (type === 'studio') {
      scene.background = bridge.envTexture;
      scene.backgroundBlurriness = num(bg, 'studioBlur', 0.6);
      scene.backgroundIntensity = 1;
    } else {
      const [w, h] = backdropCanvasSize(aspect, type === 'image' ? 2048 : 1600);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      paintBackdrop(canvas, bg, stops, image, seed);
      texture.needsUpdate = true;
      scene.background = texture;
      scene.backgroundBlurriness = 0;
    }
    invalidate();
  }, [bg, stops, image, seed, aspect, type, canvas, texture, scene, invalidate]);

  return null;
}

function SceneFog() {
  const atmo = useDoc((d) => d.atmosphere);
  const bg = useDoc((d) => d.background);
  const stops = useDoc((d) => d.stops);
  const env = useDoc((d) => str(d.lighting, 'env', 'softbox'));
  const image = useAssets((s) => s.backgroundImage);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const cameraPose = useDoc((d) => d.camera);

  useLayoutEffect(() => {
    if (!bool(atmo, 'fog')) {
      scene.fog = null;
    } else {
      const color =
        str(atmo, 'fogFrom', 'auto') === 'custom'
          ? str(atmo, 'fogColor', '#d8dce4')
          : backdropFogColor(bg, stops, image, RIG_AMBIENT[env] ?? '#808080');
      // Fog Start is measured from the composition's center, so zooming in or out keeps the same look.
      const [px, py, pz] = cameraPose.position;
      const [tx, ty, tz] = cameraPose.target;
      const dist = Math.hypot(px - tx, py - ty, pz - tz);
      const start = dist + num(atmo, 'fogStart', 8) - 8;
      const fog = scene.fog instanceof Fog ? scene.fog : new Fog(color, start, start + 10);
      fog.color = new Color(color);
      fog.near = Math.max(0.1, start);
      fog.far = fog.near + num(atmo, 'fogDepth', 18);
      scene.fog = fog;
    }
    invalidate();
  }, [atmo, bg, stops, env, image, scene, invalidate, cameraPose]);
  return null;
}

function Stage() {
  const atmo = useDoc((d) => d.atmosphere);
  const bounds = useSceneInfo((s) => s.bounds);
  const stage = str(atmo, 'stage', 'none');
  const group = useRef<Group>(null);
  const gap = num(atmo, 'stageGap', 0);

  const floorY = bounds.min.y - gap - 0.002;
  const backZ = Math.min(bounds.min.z - 3, -6);

  const material = useMemo(() => {
    if (stage === 'shadow') return new ShadowMaterial({ opacity: 0.28, color: new Color('#1b1b26') });
    return new MeshStandardMaterial({ color: '#d9d3cc', roughness: 0.85 });
  }, [stage]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => {
    if (material instanceof MeshStandardMaterial) {
      material.color.set(str(atmo, 'stageColor', '#d9d3cc'));
      material.roughness = num(atmo, 'stageRoughness', 0.85);
    }
    bridge.invalidate();
  }, [atmo, material]);

  const geometry = useMemo(() => {
    if (stage === 'cyclorama') return cycloramaGeometry(floorY, backZ);
    const g = new PlaneGeometry(400, 400);
    g.rotateX(-Math.PI / 2);
    g.translate(0, floorY, 0);
    return g;
  }, [stage, floorY, backZ]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    bridge.stage = group.current;
  });

  if (stage === 'none') return null;
  return (
    <group ref={group} name="Stage">
      <mesh geometry={geometry} material={material} receiveShadow name={stage === 'cyclorama' ? 'Cyclorama' : 'Floor'} userData={{ stage: true, shadowOnly: stage === 'shadow' }} />
    </group>
  );
}

/** Floor that sweeps up into a back wall through a quarter-circle cove: a photo studio cyc. */
function cycloramaGeometry(floorY: number, backZ: number) {
  const R = 7;
  const width = 400;
  const profile: [number, number][] = [];
  profile.push([60, 0]);
  profile.push([backZ + R, 0]);
  const arcSteps = 32;
  for (let i = 1; i <= arcSteps; i++) {
    const a = -Math.PI / 2 - (Math.PI / 2) * (i / arcSteps);
    profile.push([backZ + R + R * Math.cos(a), R + R * Math.sin(a)]);
  }
  profile.push([backZ, 80]);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  profile.forEach(([z, y], i) => {
    for (const x of [-width / 2, width / 2]) {
      positions.push(x, y + floorY, z);
      uvs.push(x > 0 ? 1 : 0, i / (profile.length - 1));
    }
  });
  for (let i = 0; i < profile.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function Particles() {
  const atmo = useDoc((d) => d.atmosphere);
  const seed = useDoc((d) => d.seed);
  const colors = useDoc((d) => d.colors);
  const bounds = useSceneInfo((s) => s.bounds);
  const kind = str(atmo, 'particles', 'none');
  const count = Math.round(num(atmo, 'particleCount', 120));
  const size = num(atmo, 'particleSize', 1);
  const spread = num(atmo, 'particleSpread', 1.4);

  const layout = useMemo(() => {
    if (kind === 'none') return null;
    const rng = createRng(seed, `particles-${kind}`);
    const center = bounds.getCenter(new Vector3());
    const half = bounds.getSize(new Vector3()).multiplyScalar(0.5 * spread).addScalar(1);
    const pts: { p: Vector3; s: number; r: [number, number, number]; c: number }[] = [];
    for (let i = 0; i < count; i++) {
      pts.push({
        p: new Vector3(center.x + rng.range(-1, 1) * half.x, center.y + rng.range(-1, 1) * half.y, center.z + rng.range(-1, 1) * half.z),
        s: Math.pow(rng(), 2.2),
        r: [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)],
        c: rng.int(0, 7),
      });
    }
    return pts;
  }, [kind, seed, count, spread, bounds]);

  const pointColor = str(atmo, 'particleColor', '#ffffff');
  const dustGeometry = useMemo(() => {
    if (!layout || (kind !== 'dust' && kind !== 'embers')) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(layout.flatMap((l) => l.p.toArray())), 3));
    if (kind === 'embers') {
      // Sparks vary from hot near-white to deep coals so the field reads as fire, not dust.
      const base = new Color(pointColor);
      const hot = new Color('#fff3c9');
      const coal = new Color('#ff3a0a');
      const cols = new Float32Array(layout.length * 3);
      layout.forEach((l, i) => {
        const c = base.clone().lerp(l.s > 0.5 ? hot : coal, Math.abs(l.s - 0.5) * 1.4).multiplyScalar(0.6 + l.s * 2.2);
        cols.set([c.r, c.g, c.b], i * 3);
      });
      g.setAttribute('color', new BufferAttribute(cols, 3));
    }
    return g;
  }, [layout, kind, pointColor]);
  useEffect(() => () => dustGeometry?.dispose(), [dustGeometry]);

  const dustMaterial = useMemo(() => new PointsMaterial({ map: dotTexture(), transparent: true, depthWrite: false, sizeAttenuation: true }), []);
  useLayoutEffect(() => {
    const embers = kind === 'embers';
    if (dustMaterial.vertexColors !== embers || (dustMaterial.blending === AdditiveBlending) !== embers) dustMaterial.needsUpdate = true;
    dustMaterial.vertexColors = embers;
    dustMaterial.blending = embers ? AdditiveBlending : NormalBlending;
    dustMaterial.color.set(embers ? '#ffffff' : pointColor);
    dustMaterial.size = (embers ? 0.14 : 0.09) * size;
    dustMaterial.toneMapped = false;
    bridge.invalidate();
  }, [pointColor, size, dustMaterial, kind]);

  const droplet = useMemo(
    () => ({
      geometry: new SphereGeometry(1, 32, 24),
      material: new MeshPhysicalMaterial({ transmission: 1, roughness: 0.02, ior: 1.33, thickness: 0.6, clearcoat: 1, name: 'Droplet' }),
    }),
    [],
  );
  const confetti = useMemo(() => [new BoxGeometry(1, 1, 0.12), new SphereGeometry(0.6, 20, 14), new TorusGeometry(0.5, 0.18, 12, 32)], []);
  const confettiMats = useMemo(
    () => colors.map((c) => new MeshPhysicalMaterial({ color: c, roughness: 0.5, clearcoat: 0.4, name: 'Confetti' })),
    [colors],
  );
  useEffect(() => () => confettiMats.forEach((m) => m.dispose()), [confettiMats]);

  if (!layout) return null;
  if ((kind === 'dust' || kind === 'embers') && dustGeometry)
    return <points geometry={dustGeometry} material={dustMaterial} userData={{ noExport: true }} name={kind === 'embers' ? 'Embers' : 'Dust'} />;
  return (
    <group name={kind === 'droplets' ? 'Droplets' : 'Confetti'}>
      {layout.map((l, i) =>
        kind === 'droplets' ? (
          <mesh
            key={i}
            geometry={droplet.geometry}
            material={droplet.material}
            position={l.p}
            scale={(0.05 + l.s * 0.32) * size}
            castShadow
            name={`Droplet ${i + 1}`}
          />
        ) : (
          <mesh
            key={i}
            geometry={confetti[l.c % confetti.length]}
            material={confettiMats[l.c % confettiMats.length]}
            position={l.p}
            rotation={l.r}
            scale={(0.06 + l.s * 0.22) * size}
            castShadow
            name={`Confetti ${i + 1}`}
          />
        ),
      )}
    </group>
  );
}
