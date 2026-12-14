---
name: integrate-matstream-babylon
description: Integrate @matstream/babylon into any Babylon.js 9.x scene using either surface binding (Unreal/PCW style) or dynamic responsive 3D billboards (SRO Web style).
---
# Integrate `@matstream/babylon`

1. Construct `const matstream = new MatStreamBabylon(scene, camera, { mapName: "my_level" })` (add `projectId` + `apiKey` for keyed studio zones, or omit for free public network fill).
2. Choose a zone mode per placement:
   - **Surface mode (Unreal / PCW style — existing mesh or fixed screen):**
     `matstream.addZone({ zoneId: "screen_1", mode: "surface", mesh, format: "auto" })`
     Uses `computeCropFitUV` on a lightweight cloned texture handle (shared GPU/video memory, independent per-zone UVs).
   - **Dynamic Billboard mode (SRO Web style — standalone responsive 3D frame):**
     `matstream.addZone({ zoneId: "plaza_1", mode: "dynamic-billboard", position: { x: 0, y: 0, z: 10 }, rotationY: 0, screenHeight: 2.5 })`
     Spawns a double-sided 3D billboard with posts & backing and automatically reshapes to `landscape` (16:9), `portrait` (9:16), or `square` (1:1) when the creative loads.
3. Call `matstream.update(dtSeconds)` inside your render loop (`engine.runRenderLoop` or `scene.onBeforeRenderObservable`). This handles attention tracking, Babylon raycast occlusion, and nearest-zone shared video audio attenuation.
4. For Babylon's audio engine (if used by host), import `@babylonjs/core/Audio/audioEngine.js` before `new Engine(...)`. HTML `<video>` proximity audio works out of the box without it.
5. Call `matstream.dispose()` when tearing down the scene.
