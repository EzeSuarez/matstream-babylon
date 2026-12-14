import { ActionManager } from "@babylonjs/core/Actions/actionManager.js";
import { ExecuteCodeAction } from "@babylonjs/core/Actions/directActions.js";
import type { Camera } from "@babylonjs/core/Cameras/camera.js";
import { Ray } from "@babylonjs/core/Culling/ray.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import {
  AttentionTracker,
  DEFAULT_BILLBOARD_LAYOUTS,
  MATSTREAM_FORMATS,
  computeCropFitUV,
  shouldShowQR,
  type AdData,
  type AdLayout,
  type MovementState,
  type QRRule,
  type Vec3,
} from "@matstream/webgl";
import type { CachedBabylonCreative, CreativeTextureCache } from "./creativeCache.js";
import type { BabylonZoneConfig, ZoneFormat, ZoneMode } from "./types.js";

const DEFAULT_MAX_VIEW_DISTANCE = 25;
const DEFAULT_MIN_VIEW_DOT = 0.3;
const DEFAULT_AUDIO_MAX_DISTANCE = 10;

export interface ZoneRuntimeHooks {
  scene: Scene;
  creativeCache: CreativeTextureCache;
  qrRule: QRRule;
  mapName: string;
  deviceId: string;
  getMovementState: () => MovementState;
  onClick: (ad: AdData, zoneId: string, distance: number) => void;
}

/** Computes target width/height aspect ratio from a mesh's local bounding box. */
export function computeMeshAspect(mesh: AbstractMesh): number {
  const info = mesh.getBoundingInfo?.();
  if (!info) return MATSTREAM_FORMATS.VIDEO_16X9;
  const size = info.boundingBox.extendSizeWorld;
  const width = Math.max(Math.abs(size.x) * 2, Math.abs(size.z) * 2);
  const height = Math.abs(size.y) * 2;
  if (width > 1e-4 && height > 1e-4) {
    return width / height;
  }
  return MATSTREAM_FORMATS.VIDEO_16X9;
}

export function resolveTargetAspect(format: ZoneFormat | undefined, mesh: AbstractMesh | null): number {
  if (typeof format === "number" && format > 0) return format;
  if (format === "auto") {
    return mesh ? computeMeshAspect(mesh) : MATSTREAM_FORMATS.VIDEO_16X9;
  }
  if (typeof format === "string" && format in MATSTREAM_FORMATS) {
    return MATSTREAM_FORMATS[format as keyof typeof MATSTREAM_FORMATS];
  }
  return mesh ? computeMeshAspect(mesh) : MATSTREAM_FORMATS.VIDEO_16X9;
}

export class MatStreamBabylonZone {
  readonly zoneId: string;
  readonly mode: ZoneMode;
  readonly config: BabylonZoneConfig;
  readonly tracker: AttentionTracker;
  readonly root: TransformNode | null;
  mesh: AbstractMesh;

  private readonly ownsMesh: boolean;
  private readonly hooks: ZoneRuntimeHooks;
  private readonly material: StandardMaterial;
  private readonly frameMaterial: StandardMaterial | null;

  private billboardParts: AbstractMesh[] = [];
  private activeLayout: AdLayout = "landscape";
  private currentAd: AdData | null = null;
  private currentCreative: CachedBabylonCreative | null = null;
  private clonedTexture: Texture | null = null;
  private disposed = false;

  constructor(config: BabylonZoneConfig, hooks: ZoneRuntimeHooks) {
    this.zoneId = config.zoneId;
    this.mode = config.mode ?? (config.mesh ? "surface" : "surface");
    this.config = config;
    this.hooks = hooks;

    this.tracker = new AttentionTracker({
      zoneId: config.zoneId,
      maxDistance: config.maxViewDistance ?? DEFAULT_MAX_VIEW_DISTANCE,
      minDot: config.minViewDot ?? DEFAULT_MIN_VIEW_DOT,
    });

    this.material = new StandardMaterial(`matstream_mat_${config.zoneId}`, hooks.scene);
    this.material.disableLighting = false;
    this.material.specularColor = Color3.Black();
    this.material.emissiveColor = new Color3(0.18, 0.18, 0.18);

    if (this.mode === "dynamic-billboard") {
      this.root = new TransformNode(`matstream_billboard_${config.zoneId}`, hooks.scene);
      if (config.position) {
        this.root.position.set(config.position.x, config.position.y, config.position.z);
      }
      if (typeof config.rotationY === "number") {
        this.root.rotation.y = config.rotationY;
      }
      if (typeof config.scale === "number" && config.scale > 0) {
        this.root.scaling.setAll(config.scale);
      }

      this.frameMaterial = new StandardMaterial(`matstream_frame_${config.zoneId}`, hooks.scene);
      this.frameMaterial.diffuseColor = new Color3(0.12, 0.13, 0.16);
      this.frameMaterial.specularColor = new Color3(0.25, 0.25, 0.3);

      this.ownsMesh = true;
      this.mesh = this.rebuildDynamicBillboard("landscape");
    } else if (config.mesh) {
      this.root = null;
      this.frameMaterial = null;
      this.mesh = config.mesh;
      this.ownsMesh = false;
      this.mesh.material = this.material;
      this.bindPointerPick(this.mesh);
    } else {
      this.root = null;
      this.frameMaterial = null;
      const height = config.screenHeight ?? 2;
      const aspect = resolveTargetAspect(config.format ?? "VIDEO_16X9", null);
      const plane = MeshBuilder.CreatePlane(
        `matstream_zone_${config.zoneId}`,
        { width: height * aspect, height },
        hooks.scene
      );
      if (config.position) {
        plane.position.set(config.position.x, config.position.y, config.position.z);
      }
      if (typeof config.rotationY === "number") {
        plane.rotation.y = config.rotationY;
      }
      plane.material = this.material;
      this.mesh = plane;
      this.ownsMesh = true;
      this.bindPointerPick(this.mesh);
    }
  }

  private bindPointerPick(mesh: AbstractMesh): void {
    if (this.config.enablePointerClick === false) return;
    mesh.isPickable = true;
    const am = mesh.actionManager ?? new ActionManager(this.hooks.scene);
    mesh.actionManager = am;
    am.registerAction(
      new ExecuteCodeAction(ActionManager.OnPickTrigger, () => {
        this.triggerClick();
      })
    );
  }

  /**
   * Builds or rebuilds a responsive double-sided 3D billboard with posts & frame
   * matching the detected creative layout (landscape 16:9, portrait 9:16, square 1:1).
   */
  private rebuildDynamicBillboard(layout: AdLayout): AbstractMesh {
    for (const part of this.billboardParts) {
      part.dispose();
    }
    this.billboardParts = [];
    this.activeLayout = layout;

    const baseHeight = this.config.screenHeight ?? 2.2;
    const poleHeight = this.config.poleHeight ?? baseHeight * 0.75;
    const spec = DEFAULT_BILLBOARD_LAYOUTS[layout];
    const screenH = baseHeight * spec.heightRatio;
    const screenW = screenH * spec.aspect;
    const centerY = poleHeight + screenH * 0.5;
    const frameThick = Math.max(0.08, screenH * 0.045);
    const backingDepth = Math.max(0.1, screenH * 0.05);
    const postRadius = Math.max(0.07, screenH * 0.04);

    // Backing box (prevents z-fighting between front and back quads)
    const backing = MeshBuilder.CreateBox(
      `matstream_back_${this.zoneId}`,
      { width: screenW + frameThick * 2, height: screenH + frameThick * 2, depth: backingDepth },
      this.hooks.scene
    );
    backing.parent = this.root;
    backing.position.set(0, centerY, 0);
    backing.material = this.frameMaterial;
    backing.isPickable = false;

    // Two support posts anchored into the ground
    const postOffset = screenW * 0.5 + frameThick * 0.5;
    const postTotalH = poleHeight + screenH + frameThick;
    for (const side of [-1, 1]) {
      const post = MeshBuilder.CreateBox(
        `matstream_post_${this.zoneId}_${side > 0 ? "r" : "l"}`,
        { width: postRadius * 2, height: postTotalH, depth: postRadius * 2 },
        this.hooks.scene
      );
      post.parent = this.root;
      post.position.set(side * postOffset, postTotalH * 0.5 - 0.15, 0);
      post.material = this.frameMaterial;
      post.isPickable = false;
      this.billboardParts.push(post);
    }

    // Front & back screen planes
    const zOffset = backingDepth * 0.5 + 0.02;
    const front = MeshBuilder.CreatePlane(
      `matstream_screen_front_${this.zoneId}`,
      { width: screenW, height: screenH },
      this.hooks.scene
    );
    front.parent = this.root;
    front.position.set(0, centerY, -zOffset);
    front.material = this.material;
    this.bindPointerPick(front);

    const back = MeshBuilder.CreatePlane(
      `matstream_screen_back_${this.zoneId}`,
      { width: screenW, height: screenH },
      this.hooks.scene
    );
    back.parent = this.root;
    back.position.set(0, centerY, zOffset);
    back.rotation.y = Math.PI;
    back.material = this.material;
    this.bindPointerPick(back);

    this.billboardParts.push(backing, front, back);
    this.mesh = front;
    return front;
  }

  getCurrentAd(): AdData | null {
    return this.currentAd;
  }

  getActiveLayout(): AdLayout {
    return this.activeLayout;
  }

  shouldDisplayQR(): boolean {
    if (!this.currentAd) return false;
    return shouldShowQR(this.currentAd, this.hooks.qrRule);
  }

  /** Binds a session-cached ad creative onto this zone's material. */
  applyAd(ad: AdData): void {
    if (this.disposed) return;
    if (this.currentAd?.id === ad.id && this.currentAd?.mediaUrl === ad.mediaUrl) {
      return;
    }

    this.disposeClonedTexture();
    this.currentAd = ad;

    const creative = this.hooks.creativeCache.getOrCreate(ad, () => {
      if (this.disposed || this.currentAd?.id !== ad.id) return;
      this.onCreativeReady(creative);
    });
    this.currentCreative = creative;

    if (this.mode === "dynamic-billboard") {
      // Dynamic billboard reshapes to native aspect, so it uses the shared texture directly.
      this.material.diffuseTexture = creative.texture;
      this.material.emissiveTexture = creative.texture;
    } else {
      // Surface mode clones the lightweight Texture wrapper (same GPU InternalTexture & <video>)
      // so per-zone crop-to-fit UVs never mutate other zones sharing the same campaign.
      const handle = creative.texture.clone();
      this.clonedTexture = handle;
      this.material.diffuseTexture = handle;
      this.material.emissiveTexture = handle;
    }

    if (creative.ready) {
      this.onCreativeReady(creative);
    }
  }

  private onCreativeReady(creative: CachedBabylonCreative): void {
    if (this.mode === "dynamic-billboard") {
      if (creative.layout !== this.activeLayout) {
        this.rebuildDynamicBillboard(creative.layout);
      }
      return;
    }

    const targetTex = this.clonedTexture ?? creative.texture;
    const targetAspect = resolveTargetAspect(this.config.format, this.mesh);
    const uv = computeCropFitUV(creative.width, creative.height, targetAspect);
    targetTex.uScale = uv.uScale;
    targetTex.vScale = uv.vScale;
    targetTex.uOffset = uv.uOffset;
    targetTex.vOffset = uv.vOffset;
  }

  /** Samples attention & reports proximity to the shared creative cache for spatial audio. */
  update(dtSeconds: number, camera: Camera): void {
    if (this.disposed || !this.currentAd) return;

    const camPos = camera.globalPosition ?? camera.position;
    const camFwd = camera.getDirection(Vector3.Forward());
    const targetPos = this.mesh.getAbsolutePosition();

    const cameraVec: Vec3 = { x: camPos.x, y: camPos.y, z: camPos.z };
    const forwardVec: Vec3 = { x: camFwd.x, y: camFwd.y, z: camFwd.z };
    const targetVec: Vec3 = { x: targetPos.x, y: targetPos.y, z: targetPos.z };

    const isOccluded = this.config.checkOcclusion
      ? this.config.checkOcclusion(cameraVec, targetVec)
      : this.checkBabylonOcclusion(camPos, targetPos);

    this.tracker.sample(dtSeconds, {
      cameraPos: cameraVec,
      cameraForward: forwardVec,
      targetPos: targetVec,
      isOccluded,
    });

    if (this.currentCreative) {
      this.hooks.creativeCache.reportAudioProximity(
        this.currentCreative,
        this.tracker.getLastDistance(),
        this.config.allowAudio !== false,
        this.config.audioMaxDistance ?? DEFAULT_AUDIO_MAX_DISTANCE,
        this.config.audioVolume ?? 1.0
      );
    }
  }

  private checkBabylonOcclusion(camPos: Vector3, targetPos: Vector3): boolean {
    const dir = targetPos.subtract(camPos);
    const dist = dir.length();
    if (dist <= 1e-4) return false;

    const ray = new Ray(camPos, dir.scale(1 / dist), dist);
    const ownSet = new Set<AbstractMesh>(this.billboardParts);
    ownSet.add(this.mesh);
    const hit = this.hooks.scene.pickWithRay(
      ray,
      (m) => !ownSet.has(m) && m.isVisible && m.isEnabled()
    );
    return Boolean(hit?.hit && hit.distance < dist - 0.15);
  }

  /** Flushes accumulated VIEW telemetry if >= 1s was recorded. */
  flushViewEvent() {
    if (!this.currentAd) return null;
    return this.tracker.flush({
      campaignId: this.currentAd.id,
      deviceId: this.hooks.deviceId,
      mapName: this.hooks.mapName,
      movementState: this.hooks.getMovementState(),
    });
  }

  /** Fires an immediate CLICK event and notifies the host click callback. */
  triggerClick(): void {
    if (this.disposed || !this.currentAd) return;
    this.hooks.onClick(this.currentAd, this.zoneId, this.tracker.getLastDistance());
  }

  private disposeClonedTexture(): void {
    if (this.clonedTexture) {
      this.clonedTexture.dispose();
      this.clonedTexture = null;
    }
    this.material.diffuseTexture = null;
    this.material.emissiveTexture = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeClonedTexture();
    this.material.dispose();
    this.frameMaterial?.dispose();
    if (this.billboardParts.length > 0) {
      for (const part of this.billboardParts) part.dispose();
      this.billboardParts = [];
      this.root?.dispose();
    } else if (this.ownsMesh) {
      this.mesh.dispose();
    }
  }
}
