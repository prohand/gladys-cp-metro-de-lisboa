import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, cpStation, metroNetwork } from '../src/devices/index.js';
import { NO_TRAIN_TEXT } from '../src/devices/cpStation.js';
import { normalizeConfig } from '../src/config.js';
import { parseDepartures } from '../src/cp.js';
import { parseMetroStatus } from '../src/metro.js';
import { BOARD_NOW, boardBody, metroBody } from './helpers/fixtures.js';

const gladys = createFakeGladys();
const config = normalizeConfig();
const STATIONS = [
  { id: '9431039', name: 'Lisboa-Oriente' },
  { id: '9461101', name: 'Sintra' },
];

test('the Metro device and one device per station are discovered', () => {
  const devices = buildDiscoveredDevices(gladys, config, STATIONS);
  assert.deepEqual(
    devices.map((device) => device.name),
    ['Metro de Lisboa', 'CP Lisboa-Oriente', 'CP Sintra'],
  );
  assert.equal(buildDiscoveredDevices(gladys, normalizeConfig({ metro_enabled: false })).length, 0);
});

test('external ids are built from the platform ids, never from the labels', () => {
  assert.equal(
    metroNetwork.deviceExternalId(gladys),
    'ext:test-integration:metro-lisboa:metropolitano-de-lisboa',
  );
  assert.equal(
    cpStation.deviceExternalId(gladys, '9431039'),
    'ext:test-integration:cp-station:9431039',
  );
  const renamed = cpStation.buildDevice(gladys, { id: '9431039', name: 'Oriente' });
  assert.equal(renamed.external_id, cpStation.deviceExternalId(gladys, '9431039'));
});

test('a station id is read back from its device external id', () => {
  assert.equal(cpStation.stationIdOf(gladys, 'ext:test-integration:cp-station:9431039'), '9431039');
  assert.equal(cpStation.stationIdOf(gladys, metroNetwork.deviceExternalId(gladys)), undefined);
  assert.equal(cpStation.stationIdOf(gladys, 'ext:test-integration:cp-station:../x'), undefined);
  assert.equal(cpStation.stationIdOf(gladys, undefined), undefined);
});

test('Gladys accepts the discovery payload', async () => {
  // The fake checks it like the host API: external_id prefix, known
  // category/type/unit, poll fields and the NOT NULL feature columns.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, config, STATIONS));
  assert.equal(fresh.fake.discoveredDevices.length, 3);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, config, STATIONS)) {
    assert.equal(device.should_poll, false, `${device.name}: refreshed by the monitor`);
    assert.equal(device.poll_frequency, undefined);
    const ids = device.features.map((feature) => feature.external_id);
    assert.equal(new Set(ids).size, ids.length, `${device.name}: unique feature ids`);
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(feature.read_only, true, `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
      assert.ok(feature.external_id.startsWith(`${device.external_id}:`), `${where}: id`);
    }
  }
});

test('the Metro states are accepted by Gladys', async () => {
  const fresh = createFakeGladys();
  const metro = parseMetroStatus(metroBody({ verde: 'Circulação interrompida', tipo_msg_vd: '1' }));
  await fresh.publishStates(metroNetwork.buildStates(fresh, metro));
  const ids = metroNetwork.featureExternalIds(fresh, 'verde');
  assert.equal(fresh.fake.lastState(ids.disrupted), 1);
  assert.equal(fresh.fake.lastState(ids.status), 'Circulação interrompida');
  assert.equal(fresh.fake.lastState(metroNetwork.featureExternalIds(fresh, 'azul').disrupted), 0);
});

test('the station states describe the next train that is not cancelled', async () => {
  const fresh = createFakeGladys();
  const board = parseDepartures(boardBody(), BOARD_NOW);
  board.trains[0].cancelled = true;
  await fresh.publishStates(cpStation.buildStates(fresh, '9431039', board));
  const ids = cpStation.featureExternalIds(fresh, '9431039');
  assert.equal(fresh.fake.lastState(ids.nextTrain), '16:53 REGIONAL 4425 → Tomar');
  assert.equal(fresh.fake.lastState(ids.nextDeparture), 3);
  assert.equal(fresh.fake.lastState(ids.nextDelay), 0);
});

test('with no train in the window, only the text says so', () => {
  const states = cpStation.buildStates(gladys, '9431039', { trains: [] });
  assert.deepEqual(states, [
    {
      device_feature_external_id: cpStation.featureExternalIds(gladys, '9431039').nextTrain,
      text: NO_TRAIN_TEXT,
    },
  ]);
});
