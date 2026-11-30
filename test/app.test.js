// End to end: the integration wired on the SDK's fake Gladys, the services
// answered by a mocked `fetch` (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerIntegration } from '../src/app.js';
import { cpStation, metroNetwork } from '../src/devices/index.js';
import { METRO_STATUS_URL } from '../src/metro.js';
import { BOARD_NOW, boardBody, jsonResponse, metroBody } from './helpers/fixtures.js';

// Route the mocked fetch by URL, like the real services.
function mockServices(t, { metro = metroBody(), board = boardBody(), searchStatus = 200 } = {}) {
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === METRO_STATUS_URL) return jsonResponse(metro);
    if (url.includes('/estacao-nome/')) {
      const known = /oriente/i.test(url);
      return jsonResponse(
        { response: known ? [{ Distancia: 0, NodeID: 9431039, Nome: 'LISBOA-ORIENTE' }] : [] },
        searchStatus,
      );
    }
    if (url.includes('/partidas-chegadas/')) return jsonResponse(board);
    throw new Error(`unexpected URL ${url}`);
  });
}

async function start(t, config, services) {
  t.mock.timers.enable({ apis: ['Date'], now: BOARD_NOW.getTime() });
  mockServices(t, services);
  const gladys = createFakeGladys({ config });
  const integration = registerIntegration(gladys);
  t.after(() => integration.stop());
  await gladys.connect();
  return { gladys, integration };
}

test('on connection the devices are published and their states follow', async (t) => {
  const { gladys } = await start(t, { cp_stations: 'Lisboa-Oriente' });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['Metro de Lisboa', 'CP Lisboa-Oriente'],
  );
  assert.equal(
    gladys.fake.lastState(cpStation.featureExternalIds(gladys, '9431039').nextTrain),
    '16:53 IC 512 → Lisboa-Apolónia (+11 min)',
  );
  assert.equal(
    gladys.fake.lastState(metroNetwork.featureExternalIds(gladys, 'amarela').disrupted),
    0,
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.ok(gladys.fake.widgetRefreshes.length > 0, 'open dashboards re-synced');
});

test('a station the search cannot find is skipped, the Metro still published', async (t) => {
  const { gladys } = await start(t, { cp_stations: 'Lisboa-Oriente' }, { searchStatus: 403 });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['Metro de Lisboa'],
  );
});

test('a configuration update re-publishes the devices', async (t) => {
  const { gladys } = await start(t, {});
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  await gladys.fake.configUpdated({ metro_enabled: false, cp_stations: '9431039' });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['CP Lisboa-Oriente'],
  );
});

test('a scan re-publishes the devices', async (t) => {
  const { gladys } = await start(t, {});
  const before = gladys.fake.requests.length;
  await gladys.fake.scanRequest();
  assert.ok(gladys.fake.requests.length > before);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('a created device gets its states right away', async (t) => {
  const { gladys, integration } = await start(t, {});
  let refreshed = false;
  t.mock.method(integration.monitor, 'refresh', async () => {
    refreshed = true;
  });
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(device);
  assert.equal(refreshed, true);
});

test('the manifest actions answer in the four languages', async (t) => {
  const { gladys } = await start(t, { cp_stations: 'Lisboa-Oriente, Nowhere' });
  const tested = await gladys.fake.action('test_connection', {});
  assert.equal(tested.success, true);
  const tests = tested.data.message;
  assert.match(tests.en, /Metro de Lisboa: OK, normal service/);
  assert.match(tests.fr, /CP Lisboa-Oriente : OK, 6 train\(s\)/);
  assert.match(tests.en, /"Nowhere": no CP station matches "Nowhere"\./);
  assert.ok(tests.de && tests.es);

  const found = await gladys.fake.action('search_station', { query: 'oriente' });
  assert.equal(found.success, true);
  assert.match(found.data.message.en, /Lisboa-Oriente \(9431039\)/);
  assert.ok(found.data.message.es.includes('Estaciones encontradas'));
});

test('the scene actions run through the fake Gladys', async (t) => {
  const { gladys } = await start(t, { cp_stations: 'Lisboa-Oriente' });
  const line = await gladys.fake.sceneAction('get_metro_line_status', { line: 'azul' });
  assert.deepEqual(line, { success: true, data: { outputs: { disrupted: false, status: 'Ok' } } });
  const train = await gladys.fake.sceneAction('get_next_train', {
    station: cpStation.deviceExternalId(gladys, '9431039'),
  });
  assert.equal(train.data.outputs.train_number, 512);
});

test('the widget is filled from the last refresh', async (t) => {
  const { gladys } = await start(t, { cp_stations: 'Lisboa-Oriente' });
  const { success, data } = await gladys.fake.widgetGet('transport_status');
  assert.equal(success, true);
  const list = data.content.components.find((component) => component.type === 'card-list');
  assert.equal(list.items[0].title, '16:53 → Lisboa-Apolónia');
});
