import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { VideoTexture } from "@babylonjs/core/Materials/Textures/videoTexture.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { detectAdLayout, type AdData, type AdLayout } from "@matstream/webgl";

export interface CachedBabylonCreative {
  readonly key: string;
  readonly ad: AdData;
  readonly texture: Texture | VideoTexture;
  readonly video: HTMLVideoElement | null;
  width: number;
  height: number;
  layout: AdLayout;
  ready: boolean;
  /** Minimum camera distance reported by any zone using this creative this frame. */
  minDistThisFrame: number;
  maxAudioDistThisFrame: number;
  audioVolumeThisFrame: number;
  audioAllowedThisFrame: boolean;
  onReadyCallbacks: Array<() => void>;
}

/**
 * Shared session creative cache (SRO Web pattern):
 * Ensures ONE Texture / VideoTexture + <video> element per unique campaign
 * across all billboards in the scene — zero redundant video downloads or VRAM duplication.
 */
export class CreativeTextureCache {
  private readonly scene: Scene;
  private readonly entries = new Map<string, CachedBabylonCreative>();

  constructor(scene: Scene) {
    this.scene = scene;
  }

  getOrCreate(ad: AdData, onReady?: () => void): CachedBabylonCreative {
    const key = `${ad.id}::${ad.mediaUrl}`;
    const existing = this.entries.get(key);
    if (existing) {
      if (onReady) {
        if (existing.ready) onReady();
        else existing.onReadyCallbacks.push(onReady);
      }
      return existing;
    }

    const callbacks: Array<() => void> = onReady ? [onReady] : [];
    const entry: CachedBabylonCreative = {
      key,
      ad,
      texture: null as unknown as Texture,
      video: null,
      width: 1280,
      height: 720,
      layout: "landscape",
      ready: false,
      minDistThisFrame: Infinity,
      maxAudioDistThisFrame: 10,
      audioVolumeThisFrame: 1,
      audioAllowedThisFrame: false,
      onReadyCallbacks: callbacks,
    };

    const markReady = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        entry.width = w;
        entry.height = h;
        entry.layout = detectAdLayout(w, h);
      }
      entry.ready = true;
      for (const cb of entry.onReadyCallbacks) cb();
      entry.onReadyCallbacks = [];
    };

    if (ad.isVideo) {
      const videoTex = new VideoTexture(
        `matstream_shared_vid_${ad.id}`,
        ad.mediaUrl,
        this.scene,
        true,
        false,
        VideoTexture.TRILINEAR_SAMPLINGMODE,
        {
          autoPlay: true,
          loop: true,
          muted: true,
          autoUpdateTexture: true,
        }
      );
      (entry as { texture: VideoTexture }).texture = videoTex;
      (entry as { video: HTMLVideoElement | null }).video = videoTex.video;

      if (videoTex.video) {
        videoTex.video.crossOrigin = "anonymous";
        videoTex.video.playsInline = true;
        videoTex.video.onloadedmetadata = () => {
          markReady(videoTex.video.videoWidth, videoTex.video.videoHeight);
        };
      }
    } else {
      const tex = new Texture(
        ad.mediaUrl,
        this.scene,
        false,
        true,
        Texture.TRILINEAR_SAMPLINGMODE,
        () => {
          const size = tex.getSize();
          markReady(size.width, size.height);
        }
      );
      (entry as { texture: Texture }).texture = tex;
    }

    this.entries.set(key, entry);
    return entry;
  }

  /** Resets per-frame audio proximity accumulators before sampling zones. */
  beginFrame(): void {
    for (const entry of this.entries.values()) {
      entry.minDistThisFrame = Infinity;
      entry.audioAllowedThisFrame = false;
    }
  }

  /** Reports one zone's distance to its creative for shared spatial audio attenuation. */
  reportAudioProximity(
    entry: CachedBabylonCreative,
    distance: number,
    allowAudio: boolean,
    maxDistance: number,
    volumeMultiplier: number
  ): void {
    if (!allowAudio || !entry.ad.videoSoundEnabled) return;
    entry.audioAllowedThisFrame = true;
    if (distance < entry.minDistThisFrame) {
      entry.minDistThisFrame = distance;
      entry.maxAudioDistThisFrame = maxDistance;
      entry.audioVolumeThisFrame = volumeMultiplier;
    }
  }

  /** Applies spatial audio volume once per shared video using the nearest visible zone. */
  endFrame(): void {
    for (const entry of this.entries.values()) {
      if (!entry.video || !entry.ad.isVideo) continue;
      if (!entry.audioAllowedThisFrame || !Number.isFinite(entry.minDistThisFrame)) {
        entry.video.muted = true;
        continue;
      }
      const maxDist = Math.max(0.01, entry.maxAudioDistThisFrame);
      const ratio = Math.max(0, 1 - entry.minDistThisFrame / maxDist);
      const vol = ratio * Math.max(0, Math.min(1, entry.audioVolumeThisFrame));
      entry.video.muted = vol <= 0.005;
      entry.video.volume = vol;
    }
  }

  size(): number {
    return this.entries.size;
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      if (entry.video) {
        entry.video.onloadedmetadata = null;
        entry.video.pause();
      }
      entry.texture.dispose();
    }
    this.entries.clear();
  }
}
