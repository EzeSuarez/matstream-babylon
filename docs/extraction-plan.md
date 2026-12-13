# Extraction plan: PCWWebPage → matstream-webgl + matstream-babylon

Source: `PCWWebPage/src/pcw_engine/matstream/` (6 files, ~1,600 lines, running in
production in the PCW MMORPG).

| Source file | Lines | Goes to | Notes |
|---|---|---|---|
| `matStreamClient.js` | 55 | **webgl core** `client` | Already engine-free (plain `fetch`). Make the endpoints configurable; add the keyed route, fallback and backoff. |
| `matStreamManager.js` | 69 | **webgl core** `pool` + **babylon** `MatStreamBabylon` | Split: the refresh timers and analytics sweep become core; scene/update wiring stays Babylon. |
| `matStreamZone.js` | 913 | **babylon** `Zone` (+ core `attention`) | Heavy. Mesh creation, GLB poster masking, audio and picking are Babylon. Distance/view/occlusion accumulation and VIEW/CLICK reporting move to core. |
| `matStreamZones.js` | 67 | **not extracted** | Game-specific zone list for the PCW world. Becomes the example. |
| `pcgAds.js` | 508 | **not extracted** | Procedural ad placement for that game. Keep in the game repo. |
| `cropFit.js` | 23 | **webgl core** `crop` | Same maths as the Unreal plugin's crop-to-fit. |

## Game-specific pieces to strip out of `matStreamZone.js`

- The GLB re-export / vertex-colour mask logic that confines the ad to one
  poster layer (specific to the PCW prop set). Keep as an optional "mask"
  extension, not in the default path.
- Chat messages (`ui.addChatMessage`) and the i18n string `matstream_new_tab_notice`.
- The hard-coded `mapName: "pcw_web_mmorpg"` and `speed01` movement mapping:
  both become options supplied by the host game.
- Audio engine import side effects (the side-effect import of Babylon's
  audio engine must land before `new Engine(...)`); document this requirement.

## Behaviour to align with the Unreal plugin 1.2 while extracting

1. Session pool of unique campaigns, stable per zone, refresh timer (default 60 s).
2. GIF support (frame timing, frame/byte caps).
3. QR rule (toggle decides) once the contract question is settled.
4. `Auto` format from the mesh shape.
5. Retry with backoff (10 s, doubling, max 300 s) and keep-last-ad on failure.

## Definition of done for the first publishable version

- The PCW game runs on the extracted package with no behaviour change.
- One minimal example (a quad with a Babylon camera) works with no API keys.
- Types published; unit tests for the pool, crop maths and attention accumulation.
