import type { Camera } from "@babylonjs/core/Cameras/camera.js";
import type { Scene } from "@babylonjs/core/scene.js";
import {
  MatStreamClient,
  SessionAdPool,
  type AdData,
  type MovementState,
  type QRRule,
} from "@matstream/webgl";
import { CreativeTextureCache } from "./creativeCache.js";
import type { BabylonAdapterOptions, BabylonZoneConfig } from "./types.js";
import { MatStreamBabylonZone } from "./zone.js";

const DEFAULT_ANALYTICS_INTERVAL_MS = 30_000;

export class MatStreamBabylon {
  readonly scene: Scene;
  readonly camera: Camera;
  readonly client: MatStreamClient;
  readonly pool: SessionAdPool;
  readonly creativeCache: CreativeTextureCache;

  private readonly zones = new Map<string, MatStreamBabylonZone>();
  private readonly mapName: string;
  private readonly qrRule: QRRule;
  private readonly getMovementState: () => MovementState;
  private readonly maxViewDistance?: number;
  private readonly minViewDot?: number;
  private readonly onAdClick?: (ad: AdData, zoneId: string) => void;
  private readonly analyticsIntervalMs: number;

  private analyticsTimer: ReturnType<typeof setInterval> | null = null;
  private disposed = false;

  constructor(scene: Scene, camera: Camera, options: BabylonAdapterOptions = {}) {
    this.scene = scene;
    this.camera = camera;
    this.mapName = options.mapName ?? "babylon_scene";
    this.qrRule = options.qrRule ?? "toggle";
    this.getMovementState = options.getMovementState ?? (() => "STATIONARY");
    this.maxViewDistance = options.maxViewDistance;
    this.minViewDot = options.minViewDot;
    this.onAdClick = options.onAdClick;
    this.analyticsIntervalMs = Math.max(
      5_000,
      options.analyticsIntervalMs ?? DEFAULT_ANALYTICS_INTERVAL_MS
    );

    this.client = new MatStreamClient(options);
    this.creativeCache = new CreativeTextureCache(scene);
    this.pool = new SessionAdPool(this.client, {
      poolSize: options.poolSize,
      refreshIntervalMs: options.refreshIntervalMs,
      onUpdate: () => {
        this.assignAdsToZones();
      },
    });

    if (options.autoStart !== false) {
      this.start();
    }
  }

  /** Starts the session pool refresh timer and 30s analytics sweep timer. */
  start(): void {
    if (this.disposed) return;
    void this.pool.start();
    if (!this.analyticsTimer) {
      this.analyticsTimer = setInterval(() => {
        void this.flushAnalytics();
      }, this.analyticsIntervalMs);
    }
  }

  /** Registers a new ad zone (existing mesh or auto-created plane). */
  addZone(config: BabylonZoneConfig): MatStreamBabylonZone {
    const existing = this.zones.get(config.zoneId);
    if (existing) return existing;

    const mergedConfig: BabylonZoneConfig = {
      ...config,
      maxViewDistance: config.maxViewDistance ?? this.maxViewDistance,
      minViewDot: config.minViewDot ?? this.minViewDot,
    };

    const zone = new MatStreamBabylonZone(mergedConfig, {
      scene: this.scene,
      creativeCache: this.creativeCache,
      qrRule: this.qrRule,
      mapName: this.mapName,
      deviceId: this.client.deviceId,
      getMovementState: this.getMovementState,
      onClick: (ad, zoneId, distance) => {
        const clickEvent = zone.tracker.createClickEvent({
          campaignId: ad.id,
          deviceId: this.client.deviceId,
          mapName: this.mapName,
          movementState: this.getMovementState(),
          distance,
        });
        void this.client.postEvent(clickEvent);

        if (this.onAdClick) {
          this.onAdClick(ad, zoneId);
        } else if (ad.qrContent && typeof window !== "undefined") {
          window.open(ad.qrContent, "_blank", "noopener");
        }
      },
    });

    this.zones.set(config.zoneId, zone);

    const ad = this.pool.pickForZone(config.zoneId);
    if (ad) {
      zone.applyAd(ad);
    }

    return zone;
  }

  removeZone(zoneId: string): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone) return false;
    zone.dispose();
    return this.zones.delete(zoneId);
  }

  hasZone(zoneId: string): boolean {
    return this.zones.has(zoneId);
  }

  getZone(zoneId: string): MatStreamBabylonZone | undefined {
    return this.zones.get(zoneId);
  }

  getZones(): MatStreamBabylonZone[] {
    return Array.from(this.zones.values());
  }

  /** Call once per render frame with delta time in seconds. */
  update(dtSeconds: number, cameraOverride?: Camera): void {
    if (this.disposed) return;
    const cam = cameraOverride ?? this.camera;
    this.creativeCache.beginFrame();
    for (const zone of this.zones.values()) {
      zone.update(dtSeconds, cam);
    }
    this.creativeCache.endFrame();
  }

  /** Forces an immediate pool refresh and redistributes creatives to all zones. */
  async refreshNow(): Promise<void> {
    await this.pool.refresh();
    this.assignAdsToZones();
  }

  /** Flushes all zones with >= 1s accumulated attention to POST /api/analytics. */
  async flushAnalytics(): Promise<number> {
    let sent = 0;
    for (const zone of this.zones.values()) {
      const event = zone.flushViewEvent();
      if (!event) continue;
      const res = await this.client.postEvent(event);
      if (res.ok) sent += 1;
    }
    return sent;
  }

  private assignAdsToZones(): void {
    for (const zone of this.zones.values()) {
      const ad = this.pool.pickForZone(zone.zoneId);
      if (ad) zone.applyAd(ad);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.analyticsTimer) {
      clearInterval(this.analyticsTimer);
      this.analyticsTimer = null;
    }
    this.pool.dispose();
    for (const zone of this.zones.values()) {
      zone.dispose();
    }
    this.zones.clear();
    this.creativeCache.dispose();
  }
}
