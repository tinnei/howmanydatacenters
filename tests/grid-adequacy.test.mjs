import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { estimateDependableCapacityMw, loadGridAdequacy } from '../country/grid-adequacy.mjs';

const dataset = JSON.parse(await readFile(new URL('../data/grid-adequacy.json', import.meta.url)));
const ireland = dataset.countries.IRL;
const fetchProfile = async path => {
  assert.equal(path, '/data/grid-adequacy.json');
  return { ok: true, json: async () => dataset };
};

test('country lookup uses ISO-3 and leaves unsupported countries without a profile', async () => {
  assert.equal(await loadGridAdequacy('IRL', fetchProfile), ireland);
  assert.equal(await loadGridAdequacy('USA', fetchProfile), null);
  assert.equal(await loadGridAdequacy('constructor', fetchProfile), null);
  await assert.rejects(loadGridAdequacy('IRL', async () => ({ ok: false })), /unavailable/);
  await assert.rejects(loadGridAdequacy('IRL', async () => ({
    ok: true, json: async () => ({ schemaVersion: 2 })
  })), /Unsupported/);
});

test('Ireland preserves the signs of published margins across demand and supply scenarios', () => {
  const { peak } = ireland;
  assert.deepEqual(peak.demandCases.map(row => Object.values(row.marginPctBySupplyCase)),
    [[16.7, -1.7], [15.5, -2.8], [14, -4]]);
  assert.deepEqual(peak.supplyCases.map(row => [row.minimumMarginMw, row.winterLoleHours]),
    [[1003, 0.8], [-178, 40.6]]);
});

test('de-rated supply estimate uses demand plus reserve as the denominator', () => {
  const peak = structuredClone(ireland.peak);
  assert.equal((estimateDependableCapacityMw(peak) / 1000).toFixed(1), '7.5');
  peak.demandCases[1].marginPctBySupplyCase['with-measures'] = 0;
  assert.equal(estimateDependableCapacityMw(peak), null);
});

test('projection and storage retain separate units and link to source metadata', () => {
  const { loadProjection, storage, sources, peak, renewables, network } = ireland;
  assert.equal(loadProjection.unit, 'MVA');
  for (const row of loadProjection.rows) assert.ok(row.low <= row.median && row.median <= row.high);
  assert.deepEqual(storage.rows[0], { year: 2026, mw: 1140, mwh: 2770 });
  for (const record of [peak, loadProjection, storage, storage.winterAddition, renewables, ...network]) {
    assert.equal(new URL(sources[record.source].url).protocol, 'https:');
  }
});
