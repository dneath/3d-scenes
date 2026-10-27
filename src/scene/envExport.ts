// The studio environment as an HDR image. The live rig is a cube render
// target; this unwraps it into an equirectangular Radiance (.hdr) file, with
// the rig turn baked in, so Blender's world and the web embed reflect the
// same light the app does. Equirect layout matches three.js (and, through the
// glTF axis change, Blender), so neither needs a rotation fix.
import { FloatType, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type Texture } from 'three';
import { bridge } from './bridge';

const fragment = /* glsl */ `
uniform samplerCube env;
uniform float turn;
varying vec2 vUv;
void main() {
  float phi = (vUv.x - 0.5) * 6.28318530718;
  float theta = (vUv.y - 0.5) * 3.14159265359;
  vec3 d = vec3(cos(theta) * cos(phi), sin(theta), cos(theta) * sin(phi));
  float c = cos(turn);
  float s = sin(turn);
  d = vec3(c * d.x + s * d.z, d.y, -s * d.x + c * d.z);
  gl_FragColor = vec4(textureCube(env, d).rgb, 1.0);
}`;

const vertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Linear float RGB pixels of the environment, rows bottom-up, or null before the renderer is ready. */
export function environmentPixels(width = 512, turnRadians = 0): { data: Float32Array; width: number; height: number } | null {
  const gl = bridge.gl;
  const env = bridge.envTexture as Texture | null;
  if (!gl || !env) return null;
  const height = width / 2;
  const target = new WebGLRenderTarget(width, height, { type: FloatType, depthBuffer: false });
  const material = new ShaderMaterial({ uniforms: { env: { value: env }, turn: { value: turnRadians } }, vertexShader: vertex, fragmentShader: fragment, depthTest: false });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  const scene = new Scene();
  scene.add(quad);
  const prev = gl.getRenderTarget();
  gl.setRenderTarget(target);
  gl.render(scene, new OrthographicCamera());
  const data = new Float32Array(width * height * 4);
  gl.readRenderTargetPixels(target, 0, 0, width, height, data);
  gl.setRenderTarget(prev);
  target.dispose();
  material.dispose();
  quad.geometry.dispose();
  return { data, width, height };
}

/** Encodes linear RGB as a flat (uncompressed) Radiance RGBE file. */
export function encodeHDR({ data, width, height }: { data: Float32Array; width: number; height: number }): Uint8Array {
  const header = new TextEncoder().encode(`#?RADIANCE\n# Made with Formscape\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`);
  const out = new Uint8Array(header.length + width * height * 4);
  out.set(header, 0);
  let o = header.length;
  // Radiance rows run top-down; render-target rows run bottom-up.
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = Math.max(0, data[i]);
      const g = Math.max(0, data[i + 1]);
      const b = Math.max(0, data[i + 2]);
      const m = Math.max(r, g, b);
      if (m < 1e-32) {
        o += 4;
        continue;
      }
      const e = Math.floor(Math.log2(m)) + 1;
      const scale = 256 / 2 ** e;
      out[o] = Math.min(255, Math.floor(r * scale));
      out[o + 1] = Math.min(255, Math.floor(g * scale));
      out[o + 2] = Math.min(255, Math.floor(b * scale));
      out[o + 3] = e + 128;
      o += 4;
    }
  }
  return out;
}

/** The studio environment as .hdr bytes, with the current rig turn baked in. */
export function environmentHDR(width: number, turnDegrees: number): Uint8Array | null {
  const px = environmentPixels(width, (turnDegrees * Math.PI) / 180);
  return px ? encodeHDR(px) : null;
}
