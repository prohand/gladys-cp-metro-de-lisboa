import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { normalizeConfig } from '../src/config.js';
import { cpStation } from '../src/devices/index.js';
import { boardBody, jsonResponse, metroBody } from './helpers/fixtures.js';

const gladys = createFakeGladys();
const config = normalizeConfig();
const station = cpStation.deviceExternalId(gladys, '9431039');

test('get_metro_line_status reads the live status of a line', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    jsonResponse(metroBody({ verde: 'Circulação interrompida', tipo_msg_vd: '1' })),
  );
  const run = (line) => SCENE_ACTIONS.get_metro_line_status(gladys, { fields: { line }, config });
  assert.deepEqual(await run('verde'), { disrupted: true, status: 'Circulação interrompida' });
  assert.deepEqual(await run('azul'), { disrupted: false, status: 'Ok' });
  await assert.rejects(run('rosa'), /Unknown Metro line/);
});

test('get_next_train returns the next train of the station', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-30T16:50:00Z') });
  t.mock.method(globalThis, 'fetch', async () => jsonResponse(boardBody()));
  const outputs = await SCENE_ACTIONS.get_next_train(gladys, { fields: { station }, config });
  assert.deepEqual(outputs, {
    found: true,
    train_number: 512,
    service: 'IC',
    destination: 'Lisboa-Apolónia',
    scheduled_time: '16:53',
    minutes: 14,
    delay: 11,
    cancelled_count: 0,
    summary: '16:53 IC 512 → Lisboa-Apolónia (+11 min)',
  });
});

test('get_next_train filters on the destination and skips cancelled trains', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-30T16:50:00Z') });
  const body = boardBody();
  body.response[0].NodesComboioTabelsPartidasChegadas[2].Observacoes = 'SUPRIMIDO';
  t.mock.method(globalThis, 'fetch', async () => jsonResponse(body));
  const outputs = await SCENE_ACTIONS.get_next_train(gladys, {
    fields: { station, destination: 'sintra' },
    config,
  });
  assert.equal(outputs.train_number, 18294);
  assert.equal(outputs.scheduled_time, '17:08');
  assert.equal(outputs.cancelled_count, 1);
});

test('get_next_train says when no train matches', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse(boardBody()));
  const outputs = await SCENE_ACTIONS.get_next_train(gladys, {
    fields: { station, destination: 'Porto' },
    config,
  });
  assert.deepEqual(outputs, { found: false, cancelled_count: 0 });
});

test('get_next_train refuses a device that is not a CP station', async () => {
  await assert.rejects(
    SCENE_ACTIONS.get_next_train(gladys, { fields: { station: 'ext:other:x' }, config }),
    /Choose a CP station device/,
  );
});
