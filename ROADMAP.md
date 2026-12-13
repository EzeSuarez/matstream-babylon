# Roadmap: matstream-babylon

Depends on `matstream-webgl` reaching its steps 1–4 (client, telemetry, pool, media).

- [ ] **0. Extraction plan agreed** — `docs/extraction-plan.md`.
- [ ] **1. Adapter skeleton** — `MatStreamBabylon(scene, camera, options)`, `addZone`, `removeZone`, `update(dt)`, `dispose()`.
- [ ] **2. Zone on a mesh** — Babylon material/texture binding, crop-to-fit, format `auto`.
- [ ] **3. Attention** — camera distance + view cone + Babylon picking for occlusion; feeds the core tracker.
- [ ] **4. Video & audio** — `<video>` texture, spatial audio with the campaign radius.
- [ ] **5. Click & QR** — pick the mesh to open the link; QR overlay per the agreed rule.
- [ ] **6. Port PCWWebPage onto the package** — no behaviour change.
- [ ] **7. Example + docs page** — minimal quad example; docs on matstream.live.
- [ ] **8. Package + publish** — `@matstream/babylon` (decision pending: public vs private).

Open decisions: same as `matstream-webgl` (QR rule, license, publishing).
