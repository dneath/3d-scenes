// Studio rigs rendered into a cube environment (what glossy surfaces
// reflect), plus key, rim and fill lights for shading and shadows.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  CircleGeometry,
  Color,
  CubeCamera,
  DoubleSide,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  WebGLCubeRenderTarget,
  type DirectionalLight,
} from 'three';
import { useThree } from '@react-three/fiber';
import { useDoc } from '../state/store';
import { bool, num, str } from '../state/params';
import { bridge, useSceneInfo } from './bridge';
import { drive, registerTimeline } from './timelineDrive';
import { sampleTrack, type Timeline } from '../state/timeline';

const DEG = Math.PI / 180;
const LIGHT_R = 22;

/** Key and rim light positions for a key angle around the model and a height. */
function lightPositions(azDeg: number, elDeg: number) {
  const az = azDeg * DEG;
  const el = elDeg * DEG;
  const R = LIGHT_R;
  const key: [number, number, number] = [Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, Math.cos(az) * Math.cos(el) * R];
  const rim: [number, number, number] = [-Math.sin(az) * R * 0.7, R * 0.45, -Math.cos(az) * R * 0.9 - 6];
  return { key, rim };
}

type Former = {
  form: 'rect' | 'circle';
  pos: [number, number, number];
  size: [number, number];
  color: string;
  intensity: number;
};

type Rig = { ambient: string; formers: Former[] };

const RIGS: Record<string, Rig> = {
  softbox: {
    ambient: '#16171b',
    formers: [
      { form: 'rect', pos: [-6, 6, 8], size: [10, 6], color: '#ffffff', intensity: 3 },
      { form: 'rect', pos: [9, 2, 4], size: [8, 8], color: '#ffffff', intensity: 0.8 },
      { form: 'circle', pos: [0, 10, 0], size: [4, 4], color: '#ffffff', intensity: 1.6 },
      { form: 'rect', pos: [-7, 2, -8], size: [1.2, 10], color: '#ffffff', intensity: 2.2 },
      { form: 'rect', pos: [7, 2, -8], size: [1.2, 10], color: '#ffffff', intensity: 2.2 },
      { form: 'rect', pos: [0, -7, 0], size: [20, 20], color: '#f2ebe2', intensity: 0.18 },
    ],
  },
  strips: {
    ambient: '#000000',
    formers: [
      { form: 'rect', pos: [-9, 0, 2], size: [0.5, 16], color: '#ffffff', intensity: 5 },
      { form: 'rect', pos: [9, 0, 2], size: [0.5, 16], color: '#ffffff', intensity: 5 },
      { form: 'rect', pos: [-5, 0, -9], size: [0.5, 16], color: '#ffffff', intensity: 4 },
      { form: 'rect', pos: [5, 0, -9], size: [0.5, 16], color: '#ffffff', intensity: 3 },
      { form: 'rect', pos: [0, 9, 0], size: [16, 0.5], color: '#ffffff', intensity: 3 },
      { form: 'rect', pos: [0, 3, 10], size: [6, 0.4], color: '#ffffff', intensity: 2 },
      // A broad, dim panel so dark gloss shows a soft sheen between the hard strip highlights.
      { form: 'rect', pos: [0, 7, 9], size: [20, 9], color: '#ffffff', intensity: 0.32 },
    ],
  },
  golden: {
    ambient: '#2a2030',
    formers: [
      { form: 'rect', pos: [-10, 1, -4], size: [16, 3], color: '#ffb070', intensity: 4 },
      { form: 'circle', pos: [0, 12, 0], size: [12, 12], color: '#8fa6ff', intensity: 0.6 },
      { form: 'rect', pos: [4, 3, 10], size: [10, 6], color: '#ffd9b0', intensity: 0.9 },
      { form: 'rect', pos: [10, 0, -2], size: [3, 10], color: '#ff9d6b', intensity: 1.2 },
    ],
  },
  neon: {
    ambient: '#07060c',
    formers: [
      { form: 'rect', pos: [-8, 0, 3], size: [1, 14], color: '#ff3ea5', intensity: 5 },
      { form: 'rect', pos: [8, 0, 3], size: [1, 14], color: '#33d6ff', intensity: 5 },
      { form: 'rect', pos: [0, 9, -2], size: [12, 4], color: '#7a5cff', intensity: 1.6 },
      { form: 'rect', pos: [0, 2, 10], size: [8, 3], color: '#ffffff', intensity: 0.8 },
    ],
  },
  overcast: {
    ambient: '#7d828c',
    formers: [
      { form: 'circle', pos: [0, 10, 0], size: [14, 14], color: '#ffffff', intensity: 1.6 },
      { form: 'rect', pos: [0, 2, 12], size: [20, 8], color: '#ffffff', intensity: 0.9 },
      { form: 'rect', pos: [-12, 2, 0], size: [8, 8], color: '#f4f6ff', intensity: 0.6 },
    ],
  },
  // A gray paper sweep, as in product and still-life studios: one big soft source overhead, broad fill
  // from the camera side, soft panels left and right, and the sweep itself bouncing light back in.
  // Even and forgiving; forms read by gentle gradients instead of hard highlights.
  seamless: {
    ambient: '#2b2c2f',
    formers: [
      { form: 'rect', pos: [0, 11, 1], size: [16, 12], color: '#ffffff', intensity: 2.2 },
      { form: 'rect', pos: [0, 2, 12], size: [18, 8], color: '#f7f4ef', intensity: 0.75 },
      { form: 'rect', pos: [-11, 3, 2], size: [6, 12], color: '#ffffff', intensity: 1.1 },
      { form: 'rect', pos: [11, 3, 2], size: [6, 12], color: '#ffffff', intensity: 0.7 },
      { form: 'rect', pos: [0, 3, -12], size: [22, 12], color: '#e9e7e3', intensity: 0.45 },
      { form: 'rect', pos: [0, -7, 0], size: [24, 24], color: '#d9d6d1', intensity: 0.35 },
    ],
  },
  dusk: {
    ambient: '#1b1830',
    formers: [
      { form: 'rect', pos: [0, 10, 0], size: [20, 20], color: '#5a4fa0', intensity: 1 },
      { form: 'rect', pos: [0, 0, -12], size: [30, 3], color: '#ff9a7a', intensity: 3 },
      { form: 'rect', pos: [0, 3, 12], size: [12, 6], color: '#c7b6e8', intensity: 0.7 },
    ],
  },
};

function buildEnvScene(rig: Rig, gel: string) {
  const scene = new Scene();
  scene.background = new Color(rig.ambient);
  const tint = new Color(gel);
  for (const f of rig.formers) {
    const geo = f.form === 'circle' ? new CircleGeometry(f.size[0], 48) : new PlaneGeometry(f.size[0], f.size[1]);
    const color = new Color(f.color).multiply(tint).multiplyScalar(f.intensity);
    const mesh = new Mesh(geo, new MeshBasicMaterial({ color, side: DoubleSide, toneMapped: false }));
    mesh.position.set(...f.pos);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  }
  return scene;
}

export function Lighting() {
  const lighting = useDoc((d) => d.lighting);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const env = str(lighting, 'env', 'softbox');
  const gel = str(lighting, 'gel', '#ffffff');

  const target = useMemo(() => new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: false }), []);
  useEffect(() => () => target.dispose(), [target]);

  useLayoutEffect(() => {
    const envScene = buildEnvScene(RIGS[env] ?? RIGS.softbox, gel);
    const cam = new CubeCamera(0.1, 100, target);
    cam.update(gl, envScene);
    scene.environment = target.texture;
    bridge.envTexture = target.texture;
    envScene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      }
    });
    invalidate();
  }, [env, gel, gl, scene, target, invalidate]);

  useLayoutEffect(() => {
    scene.environmentIntensity = num(lighting, 'envIntensity', 1);
    scene.environmentRotation.set(0, (num(lighting, 'envRotation', 0) * Math.PI) / 180, 0);
    invalidate();
  }, [lighting, scene, invalidate]);

  const bounds = useSceneInfo((s) => s.bounds);
  const key = useRef<DirectionalLight>(null);
  const rim = useRef<DirectionalLight>(null);

  const { key: keyPos, rim: rimPos } = lightPositions(num(lighting, 'keyAzimuth', -40), num(lighting, 'keyElevation', 45));
  const shadows = bool(lighting, 'shadows');
  const soft = num(lighting, 'shadowSoftness', 0.5);

  useLayoutEffect(() => {
    const light = key.current;
    if (!light) return;
    const size = bounds.getSize(light.position.clone()).length() * 0.75 + 4;
    const cam = light.shadow.camera;
    cam.left = -size;
    cam.right = size;
    cam.top = size;
    cam.bottom = -size;
    cam.near = 1;
    cam.far = 80;
    cam.updateProjectionMatrix();
    // Soft shadows come from a smaller map blurred less, not a sharp map blurred more: the same width of
    // penumbra, without the grain a few wide filter taps leave, and cheaper to draw.
    const mapSize = soft < 0.3 ? 2048 : soft < 0.65 ? 1024 : 512;
    if (light.shadow.mapSize.x !== mapSize) {
      light.shadow.mapSize.set(mapSize, mapSize);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
    light.shadow.radius = Math.max(1, (1 + soft * 14) * (mapSize / 2048));
    light.shadow.blurSamples = 16;
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.025;
    light.shadow.needsUpdate = true;
    invalidate();
  }, [bounds, soft, invalidate]);

  // Timeline: a keyed Key around walks the key (and rim) light; a keyed Rig turn turns the reflections.
  const pose = useRef<(tl: Timeline | null, t: number) => void>(() => {});
  pose.current = (tl, t) => {
    const az = (tl ? sampleTrack(tl, 'keyLight', t)?.[0] : undefined) ?? num(lighting, 'keyAzimuth', -40);
    const p = lightPositions(az, num(lighting, 'keyElevation', 45));
    key.current?.position.set(...p.key);
    rim.current?.position.set(...p.rim);
    const turn = (tl ? sampleTrack(tl, 'rigTurn', t)?.[0] : undefined) ?? num(lighting, 'envRotation', 0);
    scene.environmentRotation.set(0, turn * DEG, 0);
  };
  useEffect(() => registerTimeline((tl, t) => pose.current(tl, t)), []);
  useLayoutEffect(() => {
    if (drive.active) pose.current(drive.timeline, drive.time);
  });

  return (
    <>
      <directionalLight
        ref={key}
        position={keyPos}
        intensity={num(lighting, 'keyIntensity', 2)}
        color={str(lighting, 'keyColor', '#ffffff')}
        castShadow={shadows}
      />
      <directionalLight ref={rim} position={rimPos} intensity={num(lighting, 'rimIntensity', 1)} color={str(lighting, 'rimColor', '#ffffff')} />
      <hemisphereLight
        intensity={num(lighting, 'fillIntensity', 0.3)}
        color={str(lighting, 'fillColor', '#ffffff')}
        groundColor={'#1a1a1f'}
      />
    </>
  );
}

export const RIG_AMBIENT = Object.fromEntries(Object.entries(RIGS).map(([k, r]) => [k, r.ambient]));
