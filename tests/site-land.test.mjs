import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { campusHectares, siteLandFor } from '../country/site-land.mjs';

const { features } = JSON.parse(await readFile(new URL('../data/site-land.geojson', import.meta.url)));
const [clonee] = features;

test('the campus matches the actual Atlas ID or stable key, without a proximity fallback', () => {
  assert.equal(siteLandFor(features, {site_id: 'vcc-site-14634b9e8561d943493c'}), clonee);
  assert.equal(siteLandFor(features, {physical_site_stable_key: 'curated:meta-clonee-data-center-campus'}), clonee);
  assert.equal(siteLandFor(features, {site_id: 'vcc-site-1a7a99925cc9fdd0d013', name: 'Clonee'}), undefined);
  assert.equal(siteLandFor([{properties: {}}], {}), undefined);
});

test('the two separately traced Clonee blocks total approximately 88 hectares', () => {
  assert.equal(clonee.geometry.type, 'MultiPolygon');
  assert.equal(clonee.geometry.coordinates.length, 2);
  for (const [outer] of clonee.geometry.coordinates) assert.deepEqual(outer[0], outer.at(-1));
  assert.ok(Math.abs(campusHectares(clonee.geometry) - 87.985) < 0.01);
});

test('area excludes interior holes and accepts either ring orientation', () => {
  const [outer] = clonee.geometry.coordinates[0];
  const [hole] = clonee.geometry.coordinates[1];
  const geometry = coordinates => ({type: 'MultiPolygon', coordinates});
  const difference = campusHectares(geometry([[hole]])) - campusHectares(geometry([[outer]]));
  assert.ok(Math.abs(campusHectares(geometry([[hole, [...outer].reverse()]])) - difference) < 1e-9);
});
