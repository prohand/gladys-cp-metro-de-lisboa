import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { TRIGGERS, createMonitor } from '../src/monitor.js';
import { normalizeConfig } from '../src/config.js';
import { parseDepartures } from '../src/cp.js';
import { parseMetroStatus } from '../src/metro.js';
import { cpStation, metroNetwork } from '../src/devices/index.js';
import { BOARD_NOW, boardBody, metroBody } from './helpers/fixtures.js';

const ORIENTE = { id: '9431039', name: 'Lisboa-Oriente' };

// A monitor over scripted service answers: push the next answers in `metro`
// and `board`, an Error instance makes the read fail.
function setup({ config = {}, stations = [ORIENTE] } = {}) {
  const gladys = createFakeGladys();
  const answers = { metro: [], board: [] };
  const changes = [];
  const next = (queue, fallback) => {
    const answer = queue.length > 1 ? queue.shift() : (queue[0] ?? fallback);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const monitor = createMonitor(gladys, {
    getConfig: () => normalizeConfig(config),
    fetchMetro: async () => next(answers.metro, parseMetroStatus(metroBody())),
    fetchBoard: async () => next(answers.board, parseDepartures(boardBody(), BOARD_NOW)),
    now: () => BOARD_NOW,
    onChange: (snapshot) => changes.push(snapshot),
  });
  monitor.setStations(stations);
  return { gladys, monitor, answers, changes };
}

const disruptedBlue = () =>
  parseMetroStatus(metroBody({ azul: 'Circulação interrompida', tipo_msg_az: '1' }));

test('a refresh publishes the Metro and station states and reports connected', async () => {
  const { gladys, monitor } = setup();
  await monitor.refresh();
  assert.equal(gladys.fake.lastState(metroNetwork.featureExternalIds(gladys, 'azul').status), 'Ok');
  const ids = cpStation.featureExternalIds(gladys, ORIENTE.id);
  assert.equal(gladys.fake.lastState(ids.nextDeparture), 14);
  assert.equal(gladys.fake.lastState(ids.nextDelay), 11);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('unchanged values are not published again', async () => {
  const { gladys, monitor } = setup();
  await monitor.refresh();
  const count = gladys.fake.states.length;
  await monitor.refresh();
  assert.equal(gladys.fake.states.length, count);
});

test('the first Metro read is a baseline, then each transition fires one event', async () => {
  const { gladys, monitor, answers } = setup({ stations: [] });
  answers.metro.push(disruptedBlue());
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0, 'a restart is not a transition');

  answers.metro.splice(0, 1, parseMetroStatus(metroBody()));
  await monitor.refresh();
  assert.deepEqual(gladys.fake.sceneEvents.at(-1), {
    key: TRIGGERS.METRO_LINE_RESTORED,
    data: { line: 'azul', line_name: 'Blue line' },
  });

  answers.metro.splice(0, 1, disruptedBlue());
  await monitor.refresh();
  await monitor.refresh();
  const disrupted = gladys.fake.sceneEvents.filter(
    (event) => event.key === TRIGGERS.METRO_LINE_DISRUPTED,
  );
  assert.equal(disrupted.length, 1, 'one event per transition, not per refresh');
  assert.deepEqual(disrupted[0].data, {
    line: 'azul',
    line_name: 'Blue line',
    status: 'Circulação interrompida',
  });
});

test('a late train fires train_delayed once, with its details', async () => {
  const { gladys, monitor } = setup({ config: { metro_enabled: false, delay_threshold: 10 } });
  await monitor.refresh();
  await monitor.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: TRIGGERS.TRAIN_DELAYED,
      data: {
        device: cpStation.deviceExternalId(gladys, ORIENTE.id),
        station_name: 'Lisboa-Oriente',
        train_number: 512,
        service: 'IC',
        destination: 'Lisboa-Apolónia',
        scheduled_time: '16:53',
        delay: 11,
      },
    },
  ]);
});

test('a delay under the threshold fires nothing', async () => {
  const { gladys, monitor } = setup({ config: { metro_enabled: false, delay_threshold: 12 } });
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('a cancelled train fires train_cancelled once', async () => {
  const { gladys, monitor, answers } = setup({ config: { metro_enabled: false } });
  const board = parseDepartures(boardBody(), BOARD_NOW);
  board.trains[1].cancelled = true;
  answers.board.push(board);
  await monitor.refresh();
  await monitor.refresh();
  const cancelled = gladys.fake.sceneEvents.filter((e) => e.key === TRIGGERS.TRAIN_CANCELLED);
  assert.equal(cancelled.length, 1);
  assert.equal(cancelled[0].data.train_number, 4425);
  assert.equal(cancelled[0].data.delay, undefined);
});

test('a board failing once does not fire the same delay again', async () => {
  const { gladys, monitor, answers } = setup({ config: { metro_enabled: false } });
  const board = parseDepartures(boardBody(), BOARD_NOW);
  answers.board.push(board, new Error('HTTP 503'), board);
  await monitor.refresh();
  await monitor.refresh();
  assert.equal(monitor.getSnapshot().stations[0].error, 'HTTP 503');
  assert.equal(monitor.getSnapshot().stations[0].trains.length, 6, 'last trains kept');
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.equal(monitor.getSnapshot().stations[0].error, null);
});

test('every source failing reports the integration disconnected', async () => {
  const { gladys, monitor, answers } = setup();
  answers.metro.push(new Error('HTTP 500'));
  answers.board.push(new Error('HTTP 403'));
  await monitor.refresh();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.ok(gladys.fake.connectionStatus.message.de);
  assert.equal(monitor.getSnapshot().metro.error, 'HTTP 500');
});

test('one source failing among others stays connected', async () => {
  const { gladys, monitor, answers } = setup();
  answers.board.push(new Error('HTTP 403'));
  await monitor.refresh();
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('a refused scene event or state batch never breaks the refresh', async (t) => {
  const { gladys, monitor } = setup({ config: { metro_enabled: false } });
  t.mock.method(gladys, 'publishSceneEvent', async () => {
    throw new Error('429');
  });
  t.mock.method(gladys, 'publishChangedStates', async () => {
    throw new Error('429');
  });
  const snapshot = await monitor.refresh();
  assert.equal(snapshot.stations[0].trains.length, 6);
});

test('the widgets are nudged only when the data changed', async () => {
  const { monitor, answers, changes } = setup();
  await monitor.refresh();
  await monitor.refresh();
  assert.equal(changes.length, 1);
  answers.metro.push(disruptedBlue());
  await monitor.refresh();
  assert.equal(changes.length, 2);
});

test('concurrent refreshes share the one in flight', async () => {
  const { monitor } = setup();
  const [a, b] = [monitor.refresh(), monitor.refresh()];
  assert.equal(a, b);
  await a;
});

test('removed stations are forgotten', async () => {
  const { monitor } = setup();
  await monitor.refresh();
  monitor.setStations([]);
  assert.deepEqual(monitor.getSnapshot().stations, []);
  assert.deepEqual(monitor.stations, []);
});

test('start refreshes now and then at the configured interval', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { gladys, monitor } = setup({ config: { poll_frequency: 300 } });
  let refreshes = 0;
  t.mock.method(gladys, 'setConnectionStatus', async () => {
    refreshes += 1;
  });
  await monitor.start();
  assert.equal(refreshes, 1);
  t.mock.timers.tick(299_000);
  assert.equal(refreshes, 1);
  t.mock.timers.tick(1_000);
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(refreshes, 2);
  monitor.stop();
  t.mock.timers.tick(600_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(refreshes, 2);
});
