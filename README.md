# matstream-babylon

> **Status: pre-release. Not published. No stable API yet.**

MatStream for **Babylon.js**: put live MatStream ads on any Babylon mesh.
It is a thin adapter on top of the engine-agnostic core
[`matstream-webgl`](https://github.com/EzeSuarez/matstream-webgl): the core
fetches ads, pools them and reports attention; this package turns that into
Babylon meshes, textures, spatial audio and click handling.

```
 your Babylon scene ──▶ @matstream/babylon ──▶ @matstream/webgl ──▶ matstream.live
   (meshes, camera)       zones, materials,       client, pool,         ads + analytics
                          audio, picking          telemetry
```

## Where the code comes from

A working Babylon integration already runs in production in the PCW MMORPG
(`PCWWebPage/src/pcw_engine/matstream`, about 1,600 lines). This repo extracts
and generalises it so any Babylon project can use it. See
[`docs/extraction-plan.md`](docs/extraction-plan.md) for the file-by-file plan.

## Planned API (draft, will change)

```ts
const matstream = new MatStreamBabylon(scene, camera, { projectId, apiKey? });
matstream.addZone({ zoneId: "MAIN", mesh: billboardMesh, format: "auto" });
// per frame: matstream.update(dt)
```

No keys? It uses the public network fill out of the box.

## Related

| Repo | What |
|---|---|
| [`matstream-webgl`](https://github.com/EzeSuarez/matstream-webgl) | Core client, pool, telemetry. API contract lives in its `docs/` |
| Unreal Engine plugin | Live on Fab (UE 5.4 – 5.9) |

## License

Copyright © 2026 EazyLabs / MatStream. All rights reserved. See `LICENSE`.

> Developed against Babylon.js 9.26 (the version the PCW game runs). Older majors are untested.
