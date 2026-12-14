export { MatStreamBabylon } from "./manager.js";
export { MatStreamBabylonZone, computeMeshAspect, resolveTargetAspect } from "./zone.js";
export { CreativeTextureCache, type CachedBabylonCreative } from "./creativeCache.js";
export type { BabylonAdapterOptions, BabylonZoneConfig, ZoneFormat, ZoneMode } from "./types.js";

// Re-export key core types for convenience
export {
  DEFAULT_BILLBOARD_LAYOUTS,
  MATSTREAM_FORMATS,
  detectAdLayout,
  type AdData,
  type AdFormat,
  type AdLayout,
  type AnalyticsEvent,
  type MovementState,
  type QRRule,
} from "@matstream/webgl";
