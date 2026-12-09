// 3D files. Exports rebuild the visible composition as a clean scene: standard PBR materials, procedural patterns baked to UV
// textures, plus the camera (and optionally lights) so Blender, Cinema 4D or
// Maya open on the same framing.
import {
  AnimationClip,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Matrix4,
  Vector3,
  Mesh,
  MeshPhysicalMaterial,
  NoBlending,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderTarget,
  type Material,
  type Texture,
} from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { bridge, isPerspective } from './bridge';
import type { SurfaceMaterial } from './materials';
import { bakeMotion, type GroupLink, type MeshLink } from './loopExport';
import { useStore } from '../state/store';
import { keyCount } from '../state/timeline';
import { PATTERN_FN_GLSL, PATTERN_UNIFORMS_GLSL } from './pattern-glsl';

// ── Pattern bake ────────────────────────────────────────────────────

const BAKE_VERTEX = /* glsl */ `
attribute vec3 color;
attribute float edge;
varying vec2 vUv;
varying vec3 vColor;
varying float vEdge;
uniform float uVertexColors;
uniform vec2 uOffset;
void main() {
  vUv = uv;
  vColor = uVertexColors > 0.5 ? color : vec3(1.0);
  vEdge = edge;
  gl_Position = vec4(uv * 2.0 - 1.0 + uOffset, 0.0, 1.0);
}`;

const BAKE_FRAGMENT = /* glsl */ `
${PATTERN_UNIFORMS_GLSL}
uniform vec3 uBase;
uniform float uChannel; // 0 color+alpha, 1 roughness, 2 emissive, 3 normal
uniform float uRoughness;
uniform float uGlow;
uniform float uEdge;
uniform vec3 uEdgeColor;
uniform float uEmissiveScale;
uniform float uBump;
uniform float uTexel;
varying vec2 vUv;
varying vec3 vColor;
varying float vEdge;
${PATTERN_FN_GLSL}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  float m = sfOn > 0.5 && sfPatType > 0.5 ? sfPattern(vUv, 0.0) : 0.0;
  if (uChannel < 0.5) {
    vec3 c = mix(uBase * vColor, sfInk, m * sfInkAmt);
    float cellAA;
    float a = (sfCut > 0.5 && sfOn > 0.5 && sfPatType > 0.5 && sfPatternCell(vUv, 0.0, cellAA) > 0.5) ? 0.0 : 1.0;
    gl_FragColor = vec4(toSRGB(c), a);
  } else if (uChannel < 1.5) {
    float r = clamp(uRoughness + sfGloss * m, 0.02, 1.0);
    gl_FragColor = vec4(1.0, r, 0.0, 1.0);
  } else if (uChannel < 2.5) {
    // Pattern glow plus edge light (its view-dependent part averaged), scaled into the texture's range.
    vec3 e = sfInk * m * uGlow + uEdgeColor * uEdge * smoothstep(0.3, 1.0, vEdge);
    gl_FragColor = vec4(toSRGB(min(e / uEmissiveScale, vec3(1.0))), 1.0);
  } else {
    // Relief as a tangent-space normal map: the slope of the softened pattern, as the live shader embosses it.
    vec2 d = vec2(uTexel, 0.0);
    float hx = sfPattern(vUv + d.xy, 0.12) - sfPattern(vUv - d.xy, 0.12);
    float hy = sfPattern(vUv + d.yx, 0.12) - sfPattern(vUv - d.yx, 0.12);
    vec2 slope = vec2(hx, hy) / (2.0 * uTexel) * uBump;
    vec3 n = normalize(vec3(-slope, 1.0));
    gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
  }
}`;

type BakeExtras = { glow?: number; edge?: number; edgeColor?: Color; emissiveScale?: number; bump?: number };

function bakeChannel(geometry: BufferGeometry, mat: SurfaceMaterial, channel: 0 | 1 | 2 | 3, size: number, extras: BakeExtras = {}): CanvasTexture {
  const gl = bridge.gl!;
  const shader = new ShaderMaterial({
    vertexShader: BAKE_VERTEX,
    fragmentShader: BAKE_FRAGMENT,
    uniforms: {
      ...mat.userData.sf,
      uBase: { value: mat.color.clone() },
      uVertexColors: { value: mat.vertexColors && geometry.getAttribute('color') ? 1 : 0 },
      uChannel: { value: channel },
      uRoughness: { value: mat.roughness },
      uOffset: { value: new Vector2() },
      uGlow: { value: extras.glow ?? 0 },
      uEdge: { value: extras.edge ?? 0 },
      uEdgeColor: { value: extras.edgeColor ?? new Color(1, 1, 1) },
      uEmissiveScale: { value: extras.emissiveScale ?? 1 },
      uBump: { value: extras.bump ?? 0 },
      uTexel: { value: 1 / size },
    },
    side: DoubleSide,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const target = new WebGLRenderTarget(size, size);
  const scene = new Scene();
  const mesh = new Mesh(geometry, shader);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const cam = new PerspectiveCamera();
  const prevTarget = gl.getRenderTarget();
  const prevAutoClear = gl.autoClear;
  const prevClearColor = gl.getClearColor(new Color());
  const prevClearAlpha = gl.getClearAlpha();
  gl.setRenderTarget(target);
  gl.setClearColor(0x000000, 0);
  gl.autoClear = true;
  gl.clear();
  // Draw slightly offset copies first so seams get padded with the edge color.
  gl.autoClear = false;
  for (const [dx, dy] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
    [0, 0],
  ]) {
    shader.uniforms.uOffset.value.set((dx * 2) / size, (dy * 2) / size);
    gl.render(scene, cam);
  }
  gl.autoClear = prevAutoClear;
  const pixels = new Uint8Array(size * size * 4);
  gl.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  gl.setRenderTarget(prevTarget);
  gl.setClearColor(prevClearColor, prevClearAlpha);
  target.dispose();
  shader.dispose();

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  // readPixels rows run bottom-up; canvas rows run top-down.
  for (let y = 0; y < size; y++) {
    img.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  if (channel === 0 || channel === 2) tex.colorSpace = SRGBColorSpace;
  return tex;
}

// ── Export scene ────────────────────────────────────────────────────

export type ExportOptions = {
  camera: boolean;
  lights: boolean;
  stage: boolean;
  particles: boolean;
  bake: boolean;
  bakeSize: number;
  /** Bake the motion loop as keyframes and shape keys (glTF and GLB only). */
  loop?: { duration: number; shapeKeys: number } | null;
  /** Bake the timeline, start to end, as its own clip (glTF and GLB only). */
  timeline?: boolean;
};

const ORIGIN = new Vector3();
const UP = new Vector3(0, 1, 0);

/** Shape keys beyond this many bytes are dropped (or thinned) so files stay openable. */
const SHAPE_KEY_BUDGET = 80 * 1024 * 1024;

function exportMaterial(src: Material, geometry: BufferGeometry, opts: ExportOptions): { material: Material; geometry: BufferGeometry; textures: Texture[] } {
  const textures: Texture[] = [];
  const surface = (src as SurfaceMaterial).userData?.surface ? (src as SurfaceMaterial) : null;
  if (!(src instanceof MeshPhysicalMaterial)) return { material: src, geometry, textures };
  const m = new MeshPhysicalMaterial();
  m.copy(src);
  m.userData = {};
  m.defines = {};
  m.onBeforeCompile = () => {};
  m.name = src.name || 'Formscape surface';
  let geo = geometry;

  const sf = surface?.userData.sf;
  const patterned = !!sf && sf.sfOn.value > 0.5 && sf.sfPatType.value > 0.5;
  // Edge light (Folds' fine bright rims) lives in a vertex attribute; it bakes into the glow texture.
  const edge = sf && geometry.getAttribute('edge') ? sf.sfEdgeLight.value * 0.8 : 0;
  if (surface && sf && (patterned || edge > 0.001) && opts.bake && geometry.getAttribute('uv')) {
    if (patterned) {
      const map = bakeChannel(geometry, surface, 0, opts.bakeSize);
      textures.push(map);
      m.map = map;
      m.color = new Color(1, 1, 1);
      m.vertexColors = false;
      if (sf.sfCut.value > 0.5) {
        m.alphaTest = 0.5;
        m.transparent = false;
      }
      if (Math.abs(sf.sfGloss.value) > 0.001) {
        const rough = bakeChannel(geometry, surface, 1, opts.bakeSize);
        textures.push(rough);
        m.roughnessMap = rough;
        m.roughness = 1;
      }
      // Relief: the embossed pattern as a normal map, so the surface catches light the same way.
      if (sf.sfRelief.value > 0.001) {
        const repeat = Math.max(sf.sfPatRepeat.value.x, sf.sfPatRepeat.value.y, 1);
        const normal = bakeChannel(geometry, surface, 3, opts.bakeSize, { bump: (sf.sfRelief.value * 0.6) / repeat });
        textures.push(normal);
        m.normalMap = normal;
      }
      // The base gradient now lives in the texture; drop COLOR_0 so DCC apps don't multiply it twice.
      if (geometry.getAttribute('color')) {
        geo = geometry.clone();
        geo.deleteAttribute('color');
      }
    }
    const glow = patterned ? sf.sfGlow.value : 0;
    if (glow > 0.001 || edge > 0.001) {
      const scale = Math.max(glow, edge);
      const map = bakeChannel(geometry, surface, 2, opts.bakeSize, { glow, edge, edgeColor: sf.sfEdgeColor.value, emissiveScale: scale });
      textures.push(map);
      m.emissiveMap = map;
      m.emissive = new Color(1, 1, 1);
      m.emissiveIntensity = scale;
    }
  }
  if (m.emissiveIntensity <= 0) m.emissive = new Color(0, 0, 0);
  return { material: m, geometry: geo, textures };
}

export function buildExportScene(opts: ExportOptions): { scene: Scene; dispose: () => void; meshes: MeshLink[]; groups: GroupLink[] } {
  const { content, scene: live, camera, stage } = bridge;
  if (!content || !live) throw new Error('Nothing to export yet.');
  const root = new Scene();
  root.name = 'Formscape';
  const disposables: { dispose: () => void }[] = [];
  // Live → exported pairs, so the motion loop can be sampled onto the copies.
  const meshes: MeshLink[] = [];
  const groups: GroupLink[] = [];

  const cloneMeshes = (src: Object3D, name: string) => {
    src.updateMatrixWorld(true);
    const group = new Group();
    group.name = name;
    group.position.copy(src.position);
    group.quaternion.copy(src.quaternion);
    group.scale.copy(src.scale);
    const toLocal = new Matrix4().copy(src.matrixWorld).invert();
    src.traverse((child) => {
      const mesh = child as Mesh;
      // Fuzz shells and dust are shader effects with no meaningful geometry outside Formscape.
      if (!mesh.isMesh || (mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh || mesh.userData.noExport) return;
      const { material, geometry, textures } = exportMaterial(mesh.material as Material, mesh.geometry, opts);
      const out = new Mesh(geometry, material);
      out.name = mesh.name;
      new Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld).decompose(out.position, out.quaternion, out.scale);
      group.add(out);
      meshes.push({ live: mesh, out, parentInv: toLocal });
      if (material !== mesh.material) disposables.push(material);
      if (geometry !== mesh.geometry) disposables.push(geometry);
      textures.forEach((t) => disposables.push(t));
    });
    return group;
  };

  root.add(cloneMeshes(content, 'Composition'));
  if (bridge.logo) {
    // The logo group itself hovers, so its transform is what gets keyed.
    const logo = cloneMeshes(bridge.logo, 'Logo');
    root.add(logo);
    groups.push({ live: bridge.logo, out: logo });
  }

  if (opts.stage && stage) {
    stage.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh && !mesh.userData.shadowOnly) {
        const m = new Mesh(mesh.geometry, (mesh.material as Material).clone());
        m.name = mesh.name || 'Stage';
        root.add(m);
      }
    });
  }

  if (opts.particles) {
    for (const name of ['Droplets', 'Confetti']) {
      const g = live.getObjectByName(name);
      if (g) root.add(cloneMeshes(g, name));
    }
  }

  if (opts.camera && camera) {
    let cam: PerspectiveCamera | OrthographicCamera;
    if (isPerspective(camera)) {
      cam = new PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far);
    } else {
      // Bake zoom into the frustum so DCC apps see world units.
      const z = camera.zoom;
      cam = new OrthographicCamera(camera.left / z, camera.right / z, camera.top / z, camera.bottom / z, camera.near, camera.far);
    }
    cam.name = 'Formscape Camera';
    cam.position.copy(camera.position);
    cam.quaternion.copy(camera.quaternion);
    root.add(cam);
    // The camera is keyed when the timeline moves it.
    groups.push({ live: camera, out: cam });
  }

  if (opts.lights) {
    live.traverse((o) => {
      const l = o as DirectionalLight;
      if (!l.isDirectionalLight) return;
      const light = new DirectionalLight(l.color, l.intensity);
      light.name = root.getObjectByName('Key Light') ? 'Rim Light' : 'Key Light';
      light.position.copy(l.position);
      light.lookAt(0, 0, 0);
      light.target.position.set(0, 0, -1);
      light.add(light.target);
      root.add(light);
      // Keyed when the timeline walks the key light around; it always aims at the middle.
      groups.push({ live: l, out: light, matrix: () => new Matrix4().lookAt(l.position, ORIGIN, UP).setPosition(l.position) });
    });
  }

  root.updateMatrixWorld(true);
  return { scene: root, dispose: () => disposables.forEach((d) => d.dispose()), meshes, groups };
}

/** GLB bytes (or glTF JSON) of the current scene, with the motion loop baked in when asked. */
export async function exportGLTF(opts: ExportOptions, binary: boolean): Promise<{ data: ArrayBuffer | object; notes: string[] }> {
  // The camera and logo as you framed them, not as the Interact preview has turned them.
  const unpark = bridge.park();
  let built: ReturnType<typeof buildExportScene> | null = null;
  let clones: BufferGeometry[] = [];
  try {
    built = buildExportScene(opts);
    let animations: AnimationClip[] = [];
    const notes: string[] = [];
    const doc = useStore.getState().doc;
    const timeline = opts.timeline && keyCount(doc.timeline) > 0 ? doc : null;
    if (opts.loop || timeline) {
      const baked = bakeMotion(built.meshes, built.groups, {
        loop: opts.loop ? { duration: opts.loop.duration, samples: Math.max(24, Math.round(opts.loop.duration * 5)) } : null,
        timeline,
        shapeKeys: opts.loop?.shapeKeys ?? 12,
        budgetBytes: SHAPE_KEY_BUDGET,
      });
      clones = baked.clones;
      notes.push(...baked.notes);
      animations = baked.clips;
    }
    const data = await new GLTFExporter().parseAsync(built.scene, { binary, maxTextureSize: 4096, animations });
    return { data: data as ArrayBuffer | object, notes };
  } finally {
    clones.forEach((g) => g.dispose());
    built?.dispose();
    unpark();
  }
}

export type ModelFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'usdz';

export async function exportModel(format: ModelFormat, opts: ExportOptions): Promise<{ blob: Blob; notes: string[] }> {
  if (format === 'glb' || format === 'gltf') {
    const { data, notes } = await exportGLTF(opts, format === 'glb');
    const blob = format === 'glb' ? new Blob([data as ArrayBuffer], { type: 'model/gltf-binary' }) : new Blob([JSON.stringify(data)], { type: 'model/gltf+json' });
    return { blob, notes };
  }
  const unpark = bridge.park();
  let built: ReturnType<typeof buildExportScene>;
  try {
    built = buildExportScene({ ...opts, loop: null, timeline: false });
  } finally {
    unpark();
  }
  const { scene, dispose } = built;
  try {
    switch (format) {
      case 'obj': {
        const text = new OBJExporter().parse(scene);
        return { blob: new Blob([`# Exported from Formscape\n${text}`], { type: 'text/plain' }), notes: [] };
      }
      case 'stl': {
        const view = new STLExporter().parse(scene, { binary: true }) as DataView;
        return { blob: new Blob([view.buffer as ArrayBuffer], { type: 'model/stl' }), notes: [] };
      }
      case 'usdz': {
        const bytes = await new USDZExporter().parseAsync(scene);
        return { blob: new Blob([bytes as BlobPart], { type: 'model/vnd.usdz+zip' }), notes: [] };
      }
    }
  } finally {
    dispose();
  }
}
