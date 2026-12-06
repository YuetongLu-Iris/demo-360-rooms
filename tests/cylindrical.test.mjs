import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../vendor/three.module.js';
import { configureCylindricalCamera, cylindricalFrustum, cylindricalTargetSize, useCylindrical } from '../js/cylindrical.js';

const rendererWithHalfFloat = isWebGL2 => ({
  capabilities: { isWebGL2 },
  extensions: { has: name => name === 'EXT_color_buffer_half_float' },
});

test('cylindrical mode follows the viewport unless explicitly overridden', () => {
  const renderer = rendererWithHalfFloat(true);
  assert.equal(useCylindrical(renderer, null, 16 / 9), false);
  assert.equal(useCylindrical(renderer, null, 2.2), true);
  assert.equal(useCylindrical(renderer, null, 4), true);
  assert.equal(useCylindrical(renderer, 'perspective', 4), false);
  assert.equal(useCylindrical(renderer, 'cylindrical', 16 / 9), true);
});

test('WebGL 1 with half-float render targets uses perspective even when cylindrical mode is forced', () => {
  const renderer = rendererWithHalfFloat(false);
  assert.equal(useCylindrical(renderer, null, 4), false);
  assert.equal(useCylindrical(renderer, 'cylindrical', 4), false);
  assert.equal(useCylindrical(renderer, 'cylindrical', 16 / 9), false);
});

test('three cameras cover the cylinder without gaps while panning and looking up and down', () => {
  const source = new THREE.PerspectiveCamera(38, 4, .08, 180);
  source.position.set(4, 1.58, -2);
  source.rotation.y = .83;
  const tile = new THREE.PerspectiveCamera();
  const up = new THREE.Vector3(0, 1, 0);
  for (const aspect of [16 / 9, 2.2, 4, 6]) {
    for (const pitch of [-.795, -.045, .705]) {
      const f = cylindricalFrustum(aspect, pitch);
      assert.ok(Math.abs(2 * f.halfHeight * aspect - f.span) < 1e-12);
      for (const segment of [-1, 0, 1]) {
        const offset = segment * f.step;
        configureCylindricalCamera(tile, source, f, offset);
        tile.updateMatrixWorld();
        assert.ok(tile.position.equals(source.position));
        for (const angle of [-f.step / 2, 0, f.step / 2]) {
          const theta = offset + angle;
          const localDepth = Math.cos(angle);
          const ySpan = 2 * f.halfHeight;
          const projected = [-1, 1].map(edge => {
            const y = f.center + edge * ySpan / 2;
            const ray = new THREE.Vector3(Math.sin(theta), y, -Math.cos(theta));
            ray.applyAxisAngle(up, source.rotation.y).multiplyScalar(6).add(source.position);
            const ndc = ray.project(tile);
            assert.ok(Math.abs(ndc.x - Math.tan(angle) / f.side) < 1e-12);
            assert.ok(Math.abs(ndc.y - (2 * (y / localDepth - f.bottom) / (f.top - f.bottom) - 1)) < 1e-12);
            assert.ok(Math.abs(ndc.x) < 1 && Math.abs(ndc.y) <= 1 + 1e-12);
            return ndc.x;
          });
          assert.ok(Math.abs(projected[0] - projected[1]) < 1e-12);
        }
      }
    }
  }
});

test('offscreen buffers preserve the requested scale at preview size and cap native projector allocation', () => {
  assert.deepEqual(cylindricalTargetSize(1600, 400, 8192), [534, 400]);
  const [w, h] = cylindricalTargetSize(8640, 2160, 8192);
  assert.ok(3 * w * h <= 4_000_000);
  assert.ok(3 * w * h >= 3_990_000);
  assert.ok(cylindricalTargetSize(8640, 2160, 512).every(side => side <= 512));
});
