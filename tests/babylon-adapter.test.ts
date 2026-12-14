import test from "node:test";
import assert from "node:assert/strict";
import { MATSTREAM_FORMATS } from "@matstream/webgl";
import { resolveTargetAspect } from "../dist/zone.js";

test("resolveTargetAspect resolves named formats, numeric ratios, and auto mesh bounds", () => {
  assert.equal(resolveTargetAspect("BANNER_4X1", null), MATSTREAM_FORMATS.BANNER_4X1);
  assert.equal(resolveTargetAspect("SQUARE_1X1", null), 1);
  assert.equal(resolveTargetAspect(2.5, null), 2.5);

  const mockMesh = {
    getBoundingInfo: () => ({
      boundingBox: {
        extendSizeWorld: { x: 2, y: 1, z: 0.05 }, // width = 4, height = 2 -> aspect 2.0
      },
    }),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assert.equal(resolveTargetAspect("auto", mockMesh as any), 2);
});
