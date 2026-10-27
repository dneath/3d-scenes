// <seedbed-scene>: plays a scene exported from Seedbed on any web page.
//
//   <script type="module" src="./seedbed-scene.js"></script>
//   <seedbed-scene src="./scene.glb" environment="./studio.hdr" parallax="0.5"></seedbed-scene>
//
// It loads the GLB (geometry, PBR materials, camera, lights and the baked
// motion loop), lights it with the studio HDR, plays the loop forever, and
// eases the camera a few degrees toward the pointer. Needs `three` 0.180 or
// newer (for HDRLoader) from your bundler, or from an import map as in index.html.
//
// Attributes (all optional except src):
//   src            GLB file
//   environment    Equirectangular .hdr used for lighting and reflections
//   env-intensity  Strength of the environment light (default 1)
//   tone           neutral | agx | aces | reinhard | cineon | linear (default neutral)
//   exposure       In stops (default 0)
//   target         "x y z" the camera looks at (default: 15 units ahead of the camera)
//   parallax       0–1, how far the camera follows the pointer (default 0.5; 0 turns it off)
//   follow         window | element: what the pointer is measured against (default window)
//   backdrop       Any CSS background for the element (default none: transparent)
//   shadows        Present to cast soft shadows from the exported lights
//   paused         Present to hold the loop on its first frame
//
// Respects prefers-reduced-motion (no loop, no parallax), pauses while
// off screen, and dispatches `load` when the scene is ready.
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  AnimationMixer,
  CineonToneMapping,
  EquirectangularReflectionMapping,
  NeutralToneMapping,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  ReinhardToneMapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const TONES = {
  neutral: NeutralToneMapping,
  agx: AgXToneMapping,
  aces: ACESFilmicToneMapping,
  reinhard: ReinhardToneMapping,
  cineon: CineonToneMapping,
  linear: NoToneMapping,
};

// Largest pointer-follow turn at parallax="1", in radians.
const MAX_YAW = (10 * Math.PI) / 180;
const MAX_PITCH = (6 * Math.PI) / 180;
const UP = new Vector3(0, 1, 0);

class SeedbedScene extends HTMLElement {
  static get observedAttributes() {
    return ['parallax', 'paused', 'exposure', 'env-intensity', 'backdrop'];
  }

  connectedCallback() {
    if (this._renderer) return;
    const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>:host{display:block;position:relative;overflow:hidden}canvas{position:absolute;inset:0;width:100%;height:100%;display:block}</style>';
    this._applyBackdrop();

    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = TONES[this.getAttribute('tone') || 'neutral'] ?? NeutralToneMapping;
    renderer.toneMappingExposure = 2 ** this._num('exposure', 0);
    renderer.shadowMap.enabled = this.hasAttribute('shadows');
    renderer.shadowMap.type = PCFShadowMap;
    root.appendChild(renderer.domElement);
    this._renderer = renderer;

    this._scene = new Scene();
    this._camera = new PerspectiveCamera(32, 1, 0.1, 400);
    this._last = performance.now();
    this._pointer = { x: 0, y: 0 };
    this._turn = { yaw: 0, pitch: 0 };
    this._reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this._visible = true;

    const env = this.getAttribute('environment');
    if (env) {
      new HDRLoader().load(env, (tex) => {
        tex.mapping = EquirectangularReflectionMapping;
        this._scene.environment = tex;
        this._scene.environmentIntensity = this._num('env-intensity', 1);
        this._envTexture = tex;
      });
    }

    const src = this.getAttribute('src');
    if (src) new GLTFLoader().load(src, (gltf) => this._setup(gltf), undefined, (err) => console.error('<seedbed-scene> could not load', src, err));

    this._onPointer = (e) => {
      const r = this.getAttribute('follow') === 'element' ? this.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      this._pointer.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1));
      this._pointer.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1));
    };
    this._onLeave = () => {
      this._pointer.x = 0;
      this._pointer.y = 0;
    };
    window.addEventListener('pointermove', this._onPointer, { passive: true });
    document.addEventListener('pointerleave', this._onLeave);
    window.addEventListener('blur', this._onLeave);

    this._resize = new ResizeObserver(() => this._fit());
    this._resize.observe(this);
    this._seen = new IntersectionObserver(([entry]) => {
      this._visible = entry.isIntersecting;
      this._loop();
    });
    this._seen.observe(this);
    this._fit();
    this._loop();
  }

  disconnectedCallback() {
    window.removeEventListener('pointermove', this._onPointer);
    document.removeEventListener('pointerleave', this._onLeave);
    window.removeEventListener('blur', this._onLeave);
    this._resize?.disconnect();
    this._seen?.disconnect();
    this._renderer?.setAnimationLoop(null);
    this._scene?.traverse((o) => {
      o.geometry?.dispose?.();
      for (const m of [].concat(o.material ?? [])) {
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
        m.dispose?.();
      }
    });
    this._envTexture?.dispose();
    this._renderer?.dispose();
    this._renderer?.domElement.remove();
    this._renderer = null;
  }

  attributeChangedCallback(name) {
    if (!this._renderer) return;
    if (name === 'exposure') this._renderer.toneMappingExposure = 2 ** this._num('exposure', 0);
    if (name === 'env-intensity') this._scene.environmentIntensity = this._num('env-intensity', 1);
    if (name === 'backdrop') this._applyBackdrop();
    this._loop();
  }

  _num(name, fallback) {
    const v = parseFloat(this.getAttribute(name) ?? '');
    return Number.isFinite(v) ? v : fallback;
  }

  _applyBackdrop() {
    const b = this.getAttribute('backdrop');
    if (b) this.style.background = b;
  }

  _setup(gltf) {
    this._scene.add(gltf.scene);
    gltf.scene.updateMatrixWorld(true);
    // Take the exported camera's lens and pose, then drive our own camera from it.
    const exported = gltf.cameras[0];
    const cam = this._camera;
    if (exported?.isPerspectiveCamera) {
      cam.fov = exported.fov;
      cam.near = exported.near;
      cam.far = exported.far;
      exported.getWorldPosition(cam.position);
      exported.getWorldQuaternion(cam.quaternion);
    } else {
      cam.position.set(0, 1.2, 15.5);
      cam.lookAt(0, 0, 0);
    }
    const t = (this.getAttribute('target') || '').trim().split(/\s+/).map(Number);
    this._target = t.length === 3 && t.every(Number.isFinite) ? new Vector3(...t) : cam.position.clone().add(new Vector3(0, 0, -15).applyQuaternion(cam.quaternion));
    this._offset = cam.position.clone().sub(this._target);

    if (this.hasAttribute('shadows')) {
      gltf.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
        if (o.isDirectionalLight && !this._shadowLight) {
          // One soft shadow from the key light; the rest only light.
          this._shadowLight = o;
          o.castShadow = true;
          o.shadow.mapSize.set(2048, 2048);
          o.shadow.bias = -0.0004;
          o.shadow.normalBias = 0.02;
          o.shadow.radius = 4;
          const s = this._offset.length();
          Object.assign(o.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: s * 6 });
        }
      });
    }

    this._mixer = new AnimationMixer(gltf.scene);
    for (const clip of gltf.animations) this._mixer.clipAction(clip).play();
    this._fit();
    this._loop();
    this.dispatchEvent(new Event('load'));
  }

  _fit() {
    const r = this._renderer;
    if (!r) return;
    const w = Math.max(1, this.clientWidth);
    const h = Math.max(1, this.clientHeight);
    r.setSize(w, h, false);
    this._camera.aspect = w / h;
    this._camera.updateProjectionMatrix();
    this._loop();
  }

  _loop() {
    const r = this._renderer;
    if (!r) return;
    const run = this._visible && document.visibilityState !== 'hidden';
    if (run && !this._running) {
      this._running = true;
      this._last = performance.now();
      r.setAnimationLoop(() => this._frame());
    } else if (!run && this._running) {
      this._running = false;
      r.setAnimationLoop(null);
    }
    if (!run) this._frame();
  }

  _frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this._last) / 1000);
    this._last = now;
    const still = this._reduced.matches;
    if (this._mixer && !still && !this.hasAttribute('paused')) this._mixer.update(dt);
    if (this._target) {
      const p = still ? 0 : Math.max(0, Math.min(1, this._num('parallax', 0.5)));
      // Ease toward the pointer: about a third of a second to settle.
      const k = 1 - Math.exp(-dt * 6);
      this._turn.yaw += (-this._pointer.x * MAX_YAW * p - this._turn.yaw) * k;
      this._turn.pitch += (this._pointer.y * MAX_PITCH * p - this._turn.pitch) * k;
      const cam = this._camera;
      const offset = this._offset.clone();
      const right = new Vector3().crossVectors(UP, offset).normalize();
      offset.applyQuaternion(new Quaternion().setFromAxisAngle(right, this._turn.pitch));
      offset.applyQuaternion(new Quaternion().setFromAxisAngle(UP, this._turn.yaw));
      cam.position.copy(this._target).add(offset);
      cam.lookAt(this._target);
    }
    this._renderer.render(this._scene, this._camera);
  }
}

if (!customElements.get('seedbed-scene')) customElements.define('seedbed-scene', SeedbedScene);
export { SeedbedScene };
