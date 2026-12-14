# MatStream Babylon Project Rules
- Keep `@babylonjs/core` as a peer dependency (`>=9.0.0`) using tree-shakable subpath imports where possible.
- Delegate delivery, pool rotation, crop-to-fit math, and attention accumulation to `@matstream/webgl`.
- Never bake game-specific UI, chat notices, or hardcoded map names into the adapter; expose callbacks/options instead.
- Always dispose Babylon textures, materials, video elements, and timers in `dispose()`.
- Keep `package.json` `"private": true` until publishing is explicitly approved.
