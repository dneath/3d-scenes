// Renders exactly one motion loop, frame by frame, and encodes it as video.
// Frames are stepped on the loop clock rather than recorded in real time, so
// the file is smooth at any size however fast the GPU is, and its last frame
// flows back into its first when played on repeat.
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat, canEncodeVideo } from 'mediabunny';
import { Vector2 } from 'three';
import { bridge, hideHelpers, isPerspective } from './bridge';
import { applyMotion, holdMotion } from './motion';
import { canEncodeVideoHere } from '../lib/capabilities';
import { useStore } from '../state/store';
import { usePlayhead } from '../state/playhead';
import { releaseTimeline, showTimeline } from './timelineDrive';

type VideoOptions = {
  width: number;
  height: number;
  fps: number;
  duration: number;
  onProgress?: (done: number, total: number) => void;
};

export function renderLoopVideo(opts: VideoOptions): Promise<{ blob: Blob; ext: string }> {
  return renderVideo(opts, (i, frames) => applyMotion(i / frames), () => applyMotion(0));
}

/**
 * Renders the timeline from start to end, at its own frame rate unless another is given: camera, model, lights and
 * the motion loop all follow the timeline clock. The scene goes back to the playhead afterwards.
 */
export function renderTimelineVideo(opts: Omit<VideoOptions, 'duration' | 'fps'> & { fps?: number }): Promise<{ blob: Blob; ext: string }> {
  const doc = useStore.getState().doc;
  const { duration } = doc.timeline;
  const fps = opts.fps ?? doc.timeline.fps;
  usePlayhead.getState().setPlaying(false);
  return renderVideo(
    { ...opts, fps, duration },
    (i) => {
      showTimeline(doc, i / fps);
      bridge.scene?.updateMatrixWorld(true);
    },
    () => {
      const ph = usePlayhead.getState();
      if (ph.open) showTimeline(useStore.getState().doc, ph.time);
      else releaseTimeline();
    },
  );
}

async function renderVideo(opts: VideoOptions, step: (frame: number, frames: number) => void, restore: () => void): Promise<{ blob: Blob; ext: string }> {
  const { gl, composer, camera, scene } = bridge;
  if (!gl || !composer || !camera || !scene) throw new Error('The renderer is still starting. Try again in a moment.');
  if (!canEncodeVideoHere()) throw new Error('This browser can’t encode video. Try Chrome, Edge or Safari 17+.');
  // H.264 needs even dimensions.
  const width = Math.max(2, Math.round(opts.width / 2) * 2);
  const height = Math.max(2, Math.round(opts.height / 2) * 2);
  const max = gl.capabilities.maxTextureSize;
  if (width > max || height > max) throw new Error(`This GPU can render up to ${max}px per side. Pick a smaller size.`);

  const mp4 = await canEncodeVideo('avc', { width, height });
  if (!mp4 && !(await canEncodeVideo('vp9', { width, height }))) throw new Error('No video encoder is available for this size.');

  const prevSize = gl.getSize(new Vector2());
  const prevRatio = gl.getPixelRatio();
  const persp = isPerspective(camera) ? camera : null;
  const prevAspect = persp?.aspect ?? 1;
  const frames = Math.max(2, Math.round(opts.duration * opts.fps));
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() });

  const prevTransmission = gl.transmissionResolutionScale;
  holdMotion(true);
  bridge.pauseLoop(true);
  const showHelpers = hideHelpers();
  try {
    gl.setPixelRatio(1);
    gl.transmissionResolutionScale = 1;
    composer.setSize(width, height, false);
    if (persp) {
      persp.aspect = width / height;
      persp.updateProjectionMatrix();
    }
    bridge.setExportScale(width / Math.max(1, prevSize.x * prevRatio));
    const source = new CanvasSource(gl.domElement, { codec: mp4 ? 'avc' : 'vp9', quality: QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(source, { frameRate: opts.fps });
    await output.start();
    for (let i = 0; i < frames; i++) {
      step(i, frames);
      composer.render(1 / opts.fps);
      // The canvas is read in the same task it was drawn in, while its drawing buffer is still valid.
      await source.add(i / opts.fps, 1 / opts.fps);
      opts.onProgress?.(i + 1, frames);
      if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
    }
    await output.finalize();
    const buffer = (output.target as BufferTarget).buffer;
    if (!buffer) throw new Error('The video could not be encoded.');
    return { blob: new Blob([buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm' };
  } catch (err) {
    if (output.state === 'started') await output.cancel().catch(() => {});
    throw err;
  } finally {
    restore();
    showHelpers();
    holdMotion(false);
    bridge.pauseLoop(false);
    bridge.setExportScale(1);
    gl.transmissionResolutionScale = prevTransmission;
    gl.setPixelRatio(prevRatio);
    composer.setSize(prevSize.x, prevSize.y, false);
    if (persp) {
      persp.aspect = prevAspect;
      persp.updateProjectionMatrix();
    }
    bridge.invalidate();
  }
}
