import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import type {
  AdData,
  AdFormat,
  ClientOptions,
  MovementState,
  QRRule,
  Vec3,
} from "@matstream/webgl";

export type ZoneFormat = AdFormat | "auto" | number;
export type ZoneMode = "surface" | "dynamic-billboard";

export interface BabylonAdapterOptions extends ClientOptions {
  /** Number of unique campaigns kept in the session pool (default 4). */
  poolSize?: number;
  /** Ad rotation refresh interval in ms (default 60_000). */
  refreshIntervalMs?: number;
  /** Analytics sweep interval in ms (default 30_000). */
  analyticsIntervalMs?: number;
  /** Level / map identifier sent in telemetry payloads (default "babylon_scene"). */
  mapName?: string;
  /** Optional provider for the player's current movement state. */
  getMovementState?: () => MovementState;
  /** Default maximum view distance in Babylon world units (default 25). */
  maxViewDistance?: number;
  /** Default minimum camera view-cone dot product (default 0.3). */
  minViewDot?: number;
  /** Default QR display rule (default "toggle", matching Unreal 1.2). */
  qrRule?: QRRule;
  /** Optional click handler override; defaults to window.open(ad.qrContent, "_blank", "noopener"). */
  onAdClick?: (ad: AdData, zoneId: string) => void;
  /** Whether to start the pool & analytics timers immediately (default true). */
  autoStart?: boolean;
}

export interface BabylonZoneConfig {
  zoneId: string;
  /**
   * - `"surface"` (default when `mesh` is provided, Unreal/PCW style): binds to your mesh or
   *   fixed plane and applies crop-to-fit UVs.
   * - `"dynamic-billboard"` (SRO Web style): spawns a double-sided 3D billboard with posts & frame
   *   that automatically reshapes to landscape (16:9), portrait (9:16), or square (1:1) per creative.
   */
  mode?: ZoneMode;
  /** Existing mesh to bind the ad material onto (used in `"surface"` mode). */
  mesh?: AbstractMesh;
  /** Screen format: named preset, numeric aspect ratio, or "auto" (measured from mesh bounds). */
  format?: ZoneFormat;
  /** Base screen height in world units when spawning a plane or dynamic billboard (default 2). */
  screenHeight?: number;
  /** Ground-to-bottom-of-screen elevation for `"dynamic-billboard"` posts (default 0.8 * screenHeight). */
  poleHeight?: number;
  /** Uniform scale multiplier for `"dynamic-billboard"` (default 1.0). */
  scale?: number;
  /** World position when spawning a plane or dynamic billboard. */
  position?: Vec3;
  /** Y rotation in radians when spawning a plane or dynamic billboard. */
  rotationY?: number;
  /** Per-zone max view distance override. */
  maxViewDistance?: number;
  /** Per-zone min view dot override. */
  minViewDot?: number;
  /** Enable pointer-pick click interaction on the mesh (default true). */
  enablePointerClick?: boolean;
  /** Enable spatial audio volume attenuation on video ads (default true). */
  allowAudio?: boolean;
  /** Max audio distance in Babylon world units (default 10). */
  audioMaxDistance?: number;
  /** Audio volume multiplier 0..1 (default 1.0). */
  audioVolume?: number;
  /** Optional custom occlusion check override. */
  checkOcclusion?: (cameraPos: Vec3, targetPos: Vec3) => boolean;
}
