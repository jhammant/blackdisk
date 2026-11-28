import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clumpEinsteinRadius, deflectMain, deflectClump, traceToSource,
  resolutionMas, coinDistanceKm, parsecsToUnits,
} from '../public/lens.js';

test('einstein radius scales with the square root of mass', () => {
  const small = clumpEinsteinRadius(1e6);
  const big = clumpEinsteinRadius(1e8);
  assert.ok(Math.abs(big / small - 10) < 1e-9);
});

test('a point on the Einstein ring maps to the centre of the source plane', () => {
  const [bx, by] = traceToSource(1, 0, { shear: [0, 0], clump: null });
  assert.ok(Math.abs(bx) < 1e-9 && Math.abs(by) < 1e-9);
  const [dx] = deflectMain(0, 2, [0, 0]);
  assert.ok(Math.abs(dx) < 1e-9);
});

test('all three clump shapes bend light the same way far away', () => {
  const base = { x: 0, y: 0, b: 0.05, R: 0.04, a: 0.12 };
  const far = (shape) => deflectClump(3, 0, { ...base, shape })[0];
  const p = far('point');
  assert.ok(Math.abs(far('measured') - p) / p < 1e-9);
  assert.ok(Math.abs(far('spread') - p) / p < 0.01);
});

test('inside its flat disk the measured clump bends light less than a point would', () => {
  const base = { x: 0, y: 0, b: 0.05, R: 0.04, a: 0.12 };
  const near = (shape) => deflectClump(0.02, 0, { ...base, shape })[0];
  assert.ok(near('measured') < near('point'));
});

test('telescope resolution: Earth-sized radio array at 18 cm is a few milliarcseconds', () => {
  const earth = resolutionMas(0.176, 10_000_000);
  assert.ok(earth > 3 && earth < 6, `got ${earth}`);
  const greenBank = resolutionMas(0.176, 100);
  assert.ok(greenBank > 400_000);
  assert.ok(coinDistanceKm(earth) > 800);
});

test('139 parsecs is a few hundredths of the Einstein radius', () => {
  const u = parsecsToUnits(139);
  assert.ok(u > 0.03 && u < 0.05, `got ${u}`);
});
