// Keeps the logo's front face in its exact file colors. The face is drawn a
// second time, alone, into its own multisampled buffer (with no background,
// lights, fog or shadows), and laid over the image after tone mapping and the
// grade, so a sampled face pixel matches the brand hex whatever the look does
// to the rest of the frame. Edges keep their antialiasing because the buffer
// stores coverage in alpha.
import { Effect } from 'postprocessing';
import { Color, HalfFloatType, Uniform, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';

/** Meshes on this layer (and only this layer) are the logo's exact-color faces. */
export const LOGO_FACE_LAYER = 7;

const fragment = /* glsl */ `
uniform sampler2D bfFace;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 face = texture2D(bfFace, uv);
  outputColor = vec4(inputColor.rgb * (1.0 - face.a) + face.rgb, max(inputColor.a, face.a));
}
`;

export class BrandFaceEffect extends Effect {
  private readonly target: WebGLRenderTarget;
  private readonly clearColor = new Color();
  constructor(private readonly view: () => { scene: Scene | null; camera: Camera | null }) {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    super('BrandFaceEffect', fragment, { uniforms: new Map([['bfFace', new Uniform(target.texture)]]) });
    this.target = target;
  }

  override update(renderer: WebGLRenderer) {
    const { scene, camera } = this.view();
    if (!scene || !camera) return;
    const mask = camera.layers.mask;
    const background = scene.background;
    const shadows = renderer.shadowMap.autoUpdate;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColor);

    camera.layers.set(LOGO_FACE_LAYER);
    scene.background = null;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);

    camera.layers.mask = mask;
    scene.background = background;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setClearColor(this.clearColor, alpha);
  }

  override setSize(width: number, height: number) {
    this.target.setSize(width, height);
  }

  override dispose() {
    this.target.dispose();
    super.dispose();
  }
}
