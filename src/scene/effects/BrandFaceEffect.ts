// Keeps the logo's front face in its exact file colors. The face is drawn a
// second time, alone, into its own multisampled buffer (with no background,
// lights, fog or shadows), and laid over the image after tone mapping and the
// grade, so a sampled face pixel matches the brand hex whatever the look does
// to the rest of the frame. Edges keep their antialiasing because the buffer
// stores coverage in alpha.
//
// When forms may cover the logo (Make room off), the pass first draws the
// rest of the scene as depth only, so the face is laid over just the parts
// you can actually see.
import { Effect } from 'postprocessing';
import {
  Color,
  DoubleSide,
  HalfFloatType,
  MeshBasicMaterial,
  Uniform,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Mesh,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three';

/** Meshes on this layer (and only this layer) are the logo's exact-color faces. */
export const LOGO_FACE_LAYER = 7;

const fragment = /* glsl */ `
uniform sampler2D bfFace;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 face = texture2D(bfFace, uv);
  outputColor = vec4(inputColor.rgb * (1.0 - face.a) + face.rgb, max(inputColor.a, face.a));
}
`;

/** Whether an object can hide the logo's face: solid surfaces that write depth, not points, shells, fuzz or editing aids. */
function occludes(o: Object3D, skip: Set<Object3D>): boolean {
  if (skip.has(o)) return false;
  const m = o as Mesh;
  // Groups pass through and their meshes decide; points, lines, sprites and instanced fuzz never hide it.
  if (!(o as Mesh & { geometry?: unknown }).geometry) return true;
  if (!m.isMesh || (m as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) return false;
  const mat = m.material as Material | Material[];
  const one = Array.isArray(mat) ? mat[0] : mat;
  return !!one && one.depthWrite && !(one.transparent && one.opacity < 0.99);
}

export class BrandFaceEffect extends Effect {
  private readonly target: WebGLRenderTarget;
  private readonly clearColor = new Color();
  private readonly matte = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
  /** Set when forms may pass in front of the logo, so the face must respect the scene's depth. */
  occlude = false;
  constructor(private readonly view: () => { scene: Scene | null; camera: Camera | null; logo: Object3D | null; helpers: Set<Object3D> }) {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    super('BrandFaceEffect', fragment, { uniforms: new Map([['bfFace', new Uniform(target.texture)]]) });
    this.target = target;
  }

  override update(renderer: WebGLRenderer) {
    const { scene, camera, logo, helpers } = this.view();
    if (!scene || !camera) return;
    const mask = camera.layers.mask;
    const background = scene.background;
    const shadows = renderer.shadowMap.autoUpdate;
    const alpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear;
    renderer.getClearColor(this.clearColor);

    scene.background = null;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();

    if (this.occlude) {
      // Depth only, from everything solid except the logo itself.
      const skip = new Set<Object3D>(helpers);
      if (logo) skip.add(logo);
      const hidden: Object3D[] = [];
      scene.traverse((o) => {
        if (o.visible && !occludes(o, skip)) {
          o.visible = false;
          hidden.push(o);
        }
      });
      camera.layers.disable(LOGO_FACE_LAYER);
      scene.overrideMaterial = this.matte;
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      hidden.forEach((o) => (o.visible = true));
    }

    camera.layers.set(LOGO_FACE_LAYER);
    renderer.render(scene, camera);

    camera.layers.mask = mask;
    scene.background = background;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.autoClear = autoClear;
    renderer.setClearColor(this.clearColor, alpha);
  }

  override setSize(width: number, height: number) {
    this.target.setSize(width, height);
  }

  override dispose() {
    this.target.dispose();
    this.matte.dispose();
    super.dispose();
  }
}
