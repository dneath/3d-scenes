// Builds the generated composition: geometry from the active generator,
// colors from the palette, surfaces from Material + Pattern.
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Box3, CubeTexture, MeshPhysicalMaterial, SRGBColorSpace, Vector3, type Group, type Material } from 'three';
import { useThree } from '@react-three/fiber';
import { GENERATORS, type GenItem } from '../generators';
import { useAssets } from '../state/assets';
import { useDoc } from '../state/store';
import { num, str } from '../state/params';
import { averageHex, mixHex } from '../lib/color';
import { bridge, useSceneInfo } from './bridge';
import { applySurface, createSurfaceMaterial, paintItems, type SurfaceMaterial } from './materials';
import { applyFuzz, createFuzzMaterial, type FuzzMaterial } from './fuzz';
import { MeshReflectorMaterial } from '@react-three/drei';

const DEG = Math.PI / 180;

export function SceneContents() {
  const generator = useDoc((d) => d.generator);
  const shapeValues = useDoc((d) => d.shape[d.generator]);
  const seed = useDoc((d) => d.seed);
  const source = useAssets((s) => s.source);
  const version = useAssets((s) => s.version);

  // Heavy rebuilds trail slider drags instead of blocking them.
  const deferredShape = useDeferredValue(shapeValues);
  const deferredSeed = useDeferredValue(seed);
  const deferredGen = useDeferredValue(generator);

  const items = useMemo<GenItem[]>(() => {
    try {
      return GENERATORS[deferredGen].build(deferredShape, { seed: deferredSeed, assets: { source, version } });
    } catch (err) {
      console.error('Generator failed', err);
      return [];
    }
  }, [deferredGen, deferredShape, deferredSeed, source, version]);

  useEffect(() => {
    const owned = deferredGen !== 'imported';
    return () => {
      if (!owned) return;
      new Set(items.map((i) => i.geometry)).forEach((g) => g.dispose());
    };
  }, [items, deferredGen]);

  const colors = useDoc((d) => d.colors);
  const colorVals = useDoc((d) => d.color);
  const material = useDoc((d) => d.material);
  const pattern = useDoc((d) => d.pattern);
  const fuzz = useDoc((d) => d.fuzz);
  const composition = useDoc((d) => d.composition);
  const stops = useDoc((d) => d.stops);
  const background = useDoc((d) => d.background);

  const materials = useMemo(() => items.map(() => createSurfaceMaterial()), [items]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);

  // Local bounds of the raw items, used by spatial gradients.
  const localBounds = useMemo(() => {
    const box = new Box3();
    const tmp = new Box3();
    for (const it of items) {
      if (it.role === 'water') continue;
      if (!it.geometry.boundingBox) it.geometry.computeBoundingBox();
      tmp.copy(it.geometry.boundingBox!);
      const s = typeof it.scale === 'number' ? it.scale : 1;
      tmp.min.multiplyScalar(s);
      tmp.max.multiplyScalar(s);
      if (it.position) tmp.translate(new Vector3(...it.position));
      box.union(tmp);
    }
    if (box.isEmpty()) box.set(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
    return { min: box.min.toArray() as [number, number, number], max: box.max.toArray() as [number, number, number] };
  }, [items]);

  const painted = useMemo(
    () => paintItems(items, colors, colorVals, pattern, deferredSeed, localBounds, material, fuzz),
    [items, colors, colorVals, pattern, deferredSeed, localBounds, material, fuzz],
  );
  useEffect(() => () => painted.clones.forEach((g) => g.dispose()), [painted]);

  const special = useMemo(() => {
    const map = new Map<number, Material>();
    items.forEach((it, i) => {
      if (it.role === 'orbit') map.set(i, new MeshPhysicalMaterial({ color: '#f4f1ec', roughness: 0.4, name: 'Orbit' }));
      if (it.sourceMaterial) map.set(i, it.sourceMaterial);
    });
    return map;
  }, [items, stops]);
  useEffect(
    () => () =>
      special.forEach((m, i) => {
        if (!items[i]?.sourceMaterial) m.dispose();
      }),
    [special, items],
  );

  useLayoutEffect(() => {
    items.forEach((it, i) => applySurface(materials[i] as SurfaceMaterial, material, pattern, painted.paints[i], it, deferredSeed));
    bridge.invalidate();
  }, [items, materials, material, pattern, painted, deferredSeed]);

  // Fuzz shells share the surface's pattern uniforms so "Grow on pattern" follows the print exactly.
  const fuzzOn = fuzz.enabled === true;
  const fuzzMaterials = useMemo(
    () => (fuzzOn ? materials.map((m) => createFuzzMaterial((m as SurfaceMaterial).userData.sf)) : []),
    [materials, fuzzOn],
  );
  useEffect(() => () => fuzzMaterials.forEach((m) => m.dispose()), [fuzzMaterials]);
  const fuzzLayers = Math.round(num(fuzz, 'layers', 32));
  useLayoutEffect(() => {
    fuzzMaterials.forEach((m, i) => {
      const p = painted.paints[i];
      if (p?.fuzz) applyFuzz(m as FuzzMaterial, fuzz, p.baseHex, p.tipHex, p.vertexColors, items[i].uvAspect ?? 1, deferredSeed);
    });
    bridge.invalidate();
  }, [fuzzMaterials, fuzz, painted, items, deferredSeed]);

  // Still water takes the sky's average tone, pushed toward deep blue so warm horizons don't turn it muddy.
  const waterColor = mixHex(averageHex(stops.map((s) => s.color)), '#0b1024', 0.5);
  // The water mirrors the backdrop rather than the studio rig, whose bright strips would tint it at grazing angles.
  const hasWater = items.some((it) => it.role === 'water');
  const bgType = str(background, 'type', 'solid');
  const skyColors = bgType === 'gradient' || bgType === 'aurora' ? stops.map((s) => s.color) : [str(background, 'color', '#e9e4de')];
  const skyKey = skyColors.join();
  const waterEnv = useMemo(() => (hasWater ? skyCube(skyKey.split(',')) : null), [hasWater, skyKey]);
  useEffect(() => () => waterEnv?.dispose(), [waterEnv]);

  const group = useRef<Group>(null);
  const setBounds = useSceneInfo((s) => s.setBounds);
  const invalidate = useThree((s) => s.invalidate);

  useLayoutEffect(() => {
    bridge.content = group.current;
    if (!group.current) return;
    group.current.updateMatrixWorld(true);
    const box = new Box3();
    group.current.traverse((o) => {
      const mesh = o as unknown as { isMesh?: boolean; userData: { role?: string } };
      if (mesh.isMesh && mesh.userData.role !== 'water' && !(mesh.userData as { noExport?: boolean }).noExport) box.expandByObject(o, false);
    });
    if (!box.isEmpty()) setBounds(box);
    invalidate();
  }, [items, composition, setBounds, invalidate]);

  return (
    <group
      ref={group}
      name="Composition"
      rotation={[num(composition, 'rotX') * DEG, num(composition, 'rotY') * DEG, num(composition, 'rotZ') * DEG]}
      scale={num(composition, 'scale', 1)}
      position={[0, num(composition, 'lift', 0), 0]}
    >
      {items.map((it, i) => {
        const geometry = painted.geometries[i] ?? it.geometry;
        const transform = { position: it.position ?? [0, 0, 0], rotation: it.rotation ?? [0, 0, 0], scale: it.scale ?? 1 } as const;
        if (it.role === 'water')
          return (
            <mesh key={`${deferredGen}-${i}`} name={it.name ?? 'Water'} geometry={geometry} {...transform} receiveShadow userData={{ role: 'water', index: it.index }}>
              <MeshReflectorMaterial
                resolution={1024}
                blur={[60, 20]}
                mixBlur={0.6}
                mixStrength={1.3}
                mixContrast={1}
                mirror={1}
                roughness={0.25}
                metalness={0.6}
                envMap={waterEnv}
                envMapIntensity={0.8}
                depthScale={0}
                color={waterColor}
              />
            </mesh>
          );
        return (
          <group key={`${deferredGen}-${i}`}>
            <mesh
              name={it.name ?? `Item ${i + 1}`}
              geometry={geometry}
              material={special.get(i) ?? materials[i]}
              {...transform}
              castShadow={it.castShadow !== false}
              receiveShadow
              userData={{ role: it.role ?? 'body', index: it.index }}
            />
            {painted.paints[i]?.fuzz && fuzzMaterials[i] ? (
              <instancedMesh
                key={`fuzz-${fuzzLayers}`}
                args={[geometry, fuzzMaterials[i], fuzzLayers]}
                {...transform}
                frustumCulled={false}
                userData={{ noExport: true, fuzz: true }}
              />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/** A small cube map painted top-to-bottom through the sky colors, for reflections on water. */
function skyCube(colors: string[]): CubeTexture {
  const face = (kind: 'side' | 'top' | 'bottom') => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d')!;
    if (kind === 'side') {
      const g = ctx.createLinearGradient(0, 0, 0, 32);
      colors.forEach((col, i) => g.addColorStop(colors.length > 1 ? i / (colors.length - 1) : 0, col));
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = kind === 'top' ? colors[0] : mixHex(colors[colors.length - 1], '#000000', 0.5);
    }
    ctx.fillRect(0, 0, 32, 32);
    return c;
  };
  const side = face('side');
  const tex = new CubeTexture([side, side, face('top'), face('bottom'), side, side]);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
