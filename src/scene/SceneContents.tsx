// Builds the generated composition: geometry from the active generator,
// colors from the palette, surfaces from Material + Pattern.
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Box3, CubeTexture, Euler, Matrix4, MeshPhysicalMaterial, Quaternion, SRGBColorSpace, Vector3, type Group, type Material } from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GENERATORS, type GenItem } from '../generators';
import { useAssets } from '../state/assets';
import { useDoc } from '../state/store';
import { bool, num, str } from '../state/params';
import { averageHex, mixHex } from '../lib/color';
import { bridge, useSceneInfo } from './bridge';
import { applySurface, createSurfaceMaterial, paintItems, type SurfaceMaterial } from './materials';
import { applyFuzz, createFuzzMaterial, type FuzzMaterial } from './fuzz';
import { MeshReflectorMaterial } from '@react-three/drei';
import { loopPhase, motionHeld, registerMotion } from './motion';
import { drive, registerTimeline } from './timelineDrive';
import { sampleTrack, type Timeline, type TrackId } from '../state/timeline';
import { logoDepth, parseLogo } from '../logo/ingest';
import { SAMPLE_LOGO } from '../logo/sample';
import { placeLogo } from '../logo/place';
import { clearForLogo, liftAt, makeKeepOut, type KeepOut } from '../logo/keepout';

const DEG = Math.PI / 180;

export function SceneContents() {
  const generator = useDoc((d) => d.generator);
  const shapeValues = useDoc((d) => d.shape[d.generator]);
  const seed = useDoc((d) => d.seed);
  const source = useAssets((s) => s.source);
  const version = useAssets((s) => s.version);
  const logoVals = useDoc((d) => d.logo);
  const logoFile = useDoc((d) => d.logoFile);
  const logoOn = bool(logoVals, 'enabled');
  const logo = useMemo(() => {
    const parsed = logoOn ? parseLogo(logoFile?.text ?? SAMPLE_LOGO) : null;
    return parsed && !parsed.strokeOnly ? parsed : null;
  }, [logoOn, logoFile]);

  // Heavy rebuilds trail slider drags instead of blocking them.
  const deferredShape = useDeferredValue(shapeValues);
  const deferredSeed = useDeferredValue(seed);
  const deferredGen = useDeferredValue(generator);

  const items = useMemo<GenItem[]>(() => {
    try {
      return GENERATORS[deferredGen].build(deferredShape, { seed: deferredSeed, assets: { source, version }, logo: !!logo });
    } catch (err) {
      console.error('Generator failed', err);
      return [];
    }
  }, [deferredGen, deferredShape, deferredSeed, source, version, logo]);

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
  const motion = useDoc((d) => d.motion);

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

  // Make room for the logo: generated forms leave its keep-out (see src/logo/keepout.ts).
  const cameraPose = useDoc((d) => d.camera);
  const view = useDoc((d) => d.view);
  const toWorld = useMemo(
    () =>
      new Matrix4().compose(
        new Vector3(0, num(composition, 'lift', 0), 0),
        new Quaternion().setFromEuler(new Euler(num(composition, 'rotX') * DEG, num(composition, 'rotY') * DEG, num(composition, 'rotZ') * DEG)),
        new Vector3().setScalar(num(composition, 'scale', 1)),
      ),
    [composition],
  );
  const keepOutFor = (pose: typeof cameraPose) =>
    logo ? makeKeepOut(logo, placeLogo({ camera: pose, view, logo: logoVals }), logoDepth(logoVals), num(logoVals, 'clearance', 0.5)) : null;
  const ko = useMemo(() => keepOutFor(cameraPose), [logo, cameraPose, view, logoVals]); // eslint-disable-line react-hooks/exhaustive-deps
  // With Make room off the logo sits exactly where it was put, and forms pass in front of it or behind it.
  const makeRoom = logoVals.makeRoom !== false;
  const cleared = useMemo(() => {
    const placed = items.map((it, i) => ({ ...it, geometry: painted.geometries[i] ?? it.geometry }));
    if (!ko || !makeRoom) return { items: placed, clones: [], lift: 0 };
    try {
      return clearForLogo(placed, ko, toWorld);
    } catch (err) {
      console.error('Logo keep-out failed', err);
      return { items: placed, clones: [], lift: 0 };
    }
  }, [items, painted, ko, toWorld, makeRoom]);
  useEffect(() => () => cleared.clones.forEach((g) => g.dispose()), [cleared]);

  // While the camera moves, rebuilding the clearance would stutter: the logo floats forward past
  // whatever crosses it instead, and the pieces settle around it once the camera rests. The ripple's
  // calm zone follows the live camera too, so it stays around the logo as the view turns.
  const setLogoLift = useSceneInfo((s) => s.setLogoLift);
  const livePose = useSceneInfo((s) => s.livePose);
  useLayoutEffect(() => {
    const live = livePose && logo ? keepOutFor(livePose) : null;
    setLogoLift(live && makeRoom ? liftAt(cleared.items, live, toWorld) : cleared.lift);
    const k = live ?? ko;
    if (k)
      materials.forEach((m) => {
        const sf = (m as SurfaceMaterial).userData.sf;
        sf.sfLogoCenter.value.copy(k.placement.center);
        calmAxis(k, sf.sfLogoAxis.value);
      });
  }, [cleared, livePose, logo, toWorld, setLogoLift, ko, materials, makeRoom]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const drift = useRef<Group>(null);
  const itemGroups = useRef<(Group | null)[]>([]);
  const setBounds = useSceneInfo((s) => s.setBounds);
  const invalidate = useThree((s) => s.invalidate);

  // Motion: one loop clock (0 → 1 per loop) drives every movement, and each completes whole cycles per loop.
  const moving = bool(motion, 'enabled');
  const radius = useMemo(() => {
    const [a, b] = [localBounds.min, localBounds.max];
    return Math.max(0.5, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2);
  }, [localBounds]);
  useLayoutEffect(() => {
    const angle = (num(motion, 'rippleAngle', 0) * Math.PI) / 180;
    const wave = moving ? num(motion, 'ripple', 0.2) * radius * 0.035 : 0;
    const freq = 1 / (radius * 1.2 * Math.max(0.05, num(motion, 'rippleSize', 1)));
    const wobble = moving ? num(motion, 'wobble', 0) * radius * 0.022 : 0;
    materials.forEach((m, i) => {
      const sf = (m as SurfaceMaterial).userData.sf;
      sf.sfWave.value = wave;
      sf.sfWaveFreq.value = freq;
      sf.sfWaveDir.value.set(Math.cos(angle), 0, Math.sin(angle));
      sf.sfWaveAxis.value.set(0, 0.8, 0.6).normalize();
      const it = items[i];
      // Pieces that share a moveWith key ripple, float and swell as one (a reef's body and its polyps).
      sf.sfWavePhase.value = ((it?.moveWith ?? it?.index ?? i) * 0.173) % 1;
      sf.sfWobble.value = wobble;
      sf.sfWobbleFreq.value = 2.2 / radius;
      sf.sfWobbleShared.value = it?.moveWith !== undefined ? 1 : 0;
      // Wind moves strands in the current: how far the tips travel, and how wide one gust is.
      sf.sfSway.value = moving && it?.sway ? num(motion, 'wind', 0.4) * it.sway : 0;
      sf.sfSwayFreq.value = 0.55 / radius;
      sf.sfLogoR.value = ko ? ko.radius : 0;
      if (ko) {
        sf.sfLogoCenter.value.copy(ko.placement.center);
        calmAxis(ko, sf.sfLogoAxis.value);
      }
      if (!moving) {
        sf.sfTime.value = 0;
        sf.sfPatFlow.value = 0;
        sf.sfPatOrbit.value.set(0, 0);
      }
    });
    const wind = moving ? num(motion, 'wind', 0.4) * 0.8 : 0;
    fuzzMaterials.forEach((m) => ((m as FuzzMaterial).userData.fz.fzWind.value = wind));
    if (!moving) {
      if (drift.current) drift.current.rotation.set(0, 0, 0);
      itemGroups.current.forEach((g) => {
        g?.position.set(0, 0, 0);
        g?.rotation.set(0, 0, 0);
      });
    }
    invalidate();
  }, [motion, moving, radius, materials, fuzzMaterials, items, ko, invalidate]);

  const update = useRef<(t: number) => void>(() => {});
  update.current = (t: number) => {
    if (!moving) return;
    const TAU = Math.PI * 2;
    const cells = Math.round(num(motion, 'patternFlow', 0));
    for (const m of materials) {
      const sf = (m as SurfaceMaterial).userData.sf;
      sf.sfTime.value = t;
      sf.sfPatFlow.value = cells * t;
      sf.sfPatOrbit.value.set(Math.cos(TAU * t), Math.sin(TAU * t)).multiplyScalar(cells > 0 ? 0.35 * cells : 0);
    }
    const float = num(motion, 'float', 0.2);
    items.forEach((it, i) => {
      const g = itemGroups.current[i];
      if (!g || it.still || it.role === 'water') return;
      const ph = (((it.moveWith ?? it.index) * 0.618) % 1) * TAU;
      g.position.y = float * radius * 0.022 * Math.sin(TAU * t + ph);
      g.rotation.x = float * 0.05 * Math.sin(TAU * t + ph * 1.7);
      g.rotation.z = float * 0.04 * Math.sin(TAU * t + ph * 2.3 + 1);
    });
    if (drift.current) {
      const d = num(motion, 'drift', 0.15);
      drift.current.rotation.y = d * 0.07 * Math.sin(TAU * t);
      drift.current.rotation.x = d * 0.015 * Math.sin(TAU * 2 * t + 0.6);
    }
  };
  useEffect(() => registerMotion((t) => update.current(t)), []);
  useFrame((state) => {
    if (moving && !motionHeld()) update.current(loopPhase(state.clock.elapsedTime, num(motion, 'duration', 12)));
  });

  // Timeline: keyed Turn, Tilt, Roll, Scale and Lift move the whole composition; settings without keys keep the document's value.
  const pose = useRef<(tl: Timeline | null, t: number) => void>(() => {});
  pose.current = (tl, t) => {
    const g = group.current;
    if (!g) return;
    const at = (track: TrackId, key: string, fallback: number) => (tl ? sampleTrack(tl, track, t)?.[0] : undefined) ?? num(composition, key, fallback);
    g.rotation.set(at('tilt', 'rotX', 0) * DEG, at('turn', 'rotY', 0) * DEG, at('roll', 'rotZ', 0) * DEG);
    g.scale.setScalar(at('scale', 'scale', 1));
    g.position.set(0, at('lift', 'lift', 0), 0);
  };
  useEffect(() => registerTimeline((tl, t) => pose.current(tl, t)), []);
  // A re-render puts the document's transform back on the group; while the timeline drives, it takes it again.
  useLayoutEffect(() => {
    if (drive.active) pose.current(drive.timeline, drive.time);
  });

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
  }, [cleared, composition, setBounds, invalidate]);

  return (
    <group
      ref={group}
      name="Composition"
      rotation={[num(composition, 'rotX') * DEG, num(composition, 'rotY') * DEG, num(composition, 'rotZ') * DEG]}
      scale={num(composition, 'scale', 1)}
      position={[0, num(composition, 'lift', 0), 0]}
    >
      <group ref={drift} name="Drift">
      {cleared.items.map((it, i) => {
        const geometry = it.geometry;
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
          <group key={`${deferredGen}-${i}`} ref={(g) => void (itemGroups.current[i] = g)}>
            {/* A piece left out to open a window for the logo keeps its slot, so indices still line up with materials. */}
            {it.dropped ? null : (
            <mesh
              name={it.name ?? `Item ${i + 1}`}
              geometry={geometry}
              material={special.get(i) ?? materials[i]}
              {...transform}
              castShadow={it.castShadow !== false}
              receiveShadow
              userData={{ role: it.role ?? 'body', index: it.index }}
            />
            )}
            {!it.dropped && painted.paints[i]?.fuzz && fuzzMaterials[i] ? (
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

/** The ripple calms in a column around the line from the logo to the camera, wherever the logo sits. */
function calmAxis(ko: KeepOut, out: Vector3) {
  const p = ko.placement;
  return p.ortho ? out.copy(p.view) : out.copy(p.camera).sub(p.center).normalize();
}
