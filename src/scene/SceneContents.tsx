// Builds the generated composition: geometry from the active generator,
// colors from the palette, surfaces from Material + Pattern.
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Box3, MeshPhysicalMaterial, Vector3, type Group, type Material } from 'three';
import { useThree } from '@react-three/fiber';
import { GENERATORS, type GenItem } from '../generators';
import { useAssets } from '../state/assets';
import { useDoc } from '../state/store';
import { num } from '../state/params';
import { mixHex } from '../lib/color';
import { bridge, useSceneInfo } from './bridge';
import { applySurface, createSurfaceMaterial, createWaterMaterial, paintItems, type SurfaceMaterial } from './materials';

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
  const composition = useDoc((d) => d.composition);
  const stops = useDoc((d) => d.stops);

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
    () => paintItems(items, colors, colorVals, pattern, deferredSeed, localBounds),
    [items, colors, colorVals, pattern, deferredSeed, localBounds],
  );
  useEffect(() => () => painted.clones.forEach((g) => g.dispose()), [painted]);

  const special = useMemo(() => {
    const map = new Map<number, Material>();
    items.forEach((it, i) => {
      if (it.role === 'water') map.set(i, createWaterMaterial(mixHex(stops[stops.length - 1]?.color ?? '#556', '#000000', 0.55)));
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
      if (mesh.isMesh && mesh.userData.role !== 'water') box.expandByObject(o, false);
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
      {items.map((it, i) => (
        <mesh
          key={`${deferredGen}-${i}`}
          name={it.name ?? `Item ${i + 1}`}
          geometry={painted.geometries[i] ?? it.geometry}
          material={special.get(i) ?? materials[i]}
          position={it.position ?? [0, 0, 0]}
          rotation={it.rotation ?? [0, 0, 0]}
          scale={it.scale ?? 1}
          castShadow={it.castShadow !== false}
          receiveShadow
          userData={{ role: it.role ?? 'body', index: it.index }}
        />
      ))}
    </group>
  );
}
