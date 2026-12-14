# AGENTS.md — `@matstream/babylon`

## Purpose
Babylon.js 9.x adapter built on top of `@matstream/webgl`:
- `MatStreamBabylon(scene, camera, options)` manager (`addZone`, `removeZone`, `update(dt)`, `dispose()`)
- `MatStreamBabylonZone` binding live image/video textures, crop-to-fit UVs, `auto` mesh aspect ratio, Babylon raycast occlusion, spatial audio falloff, and click handling.

## Hard Rules
1. **No game-specific code**: Never hardcode PCW map names, chat UI, i18n strings, or prop-specific GLB vertex-color masks in the core adapter path.
2. **Core logic lives in `@matstream/webgl`**: Do not duplicate HTTP fetch, backoff, pool rotation, crop math, or attention accumulation here.
3. **Peer dependency**: Keep `@babylonjs/core` as a `peerDependency` (`>=9.0.0`), never bundled.
4. **Never start dev servers or launch browser automation** without explicit user permission.
5. **Respond in English**, ultra-concise and direct.
6. **Test every change**: Run `npm test` and `npm run build` after edits.

## Commands
- `npm run build` — compile TypeScript ESM + `.d.ts` to `dist/`
- `npm test` — run Node built-in unit tests (`node --test`)
- `npm run typecheck` — `tsc --noEmit`

## Key Files
- `llms.txt` — AI-first quickstart index
- `docs/extraction-plan.md` — extraction boundary from PCWWebPage
- `ROADMAP.md` — ordered milestones
- `src/manager.ts` — `MatStreamBabylon` manager
- `src/zone.ts` — `MatStreamBabylonZone` (`surface` + `dynamic-billboard` modes)
- `src/creativeCache.ts` — shared session Texture/VideoTexture cache & nearest-zone audio
- `src/types.ts` — public TypeScript interfaces
