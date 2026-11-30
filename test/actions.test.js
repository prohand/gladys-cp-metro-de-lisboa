import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createActions } from '../src/actions.js';
import { normalizeConfig } from '../src/config.js';
import { METRO_STATUS_URL } from '../src/metro.js';
import { jsonResponse, metroBody } from './helpers/fixtures.js';

const noStations = async () => ({ stations: [], errors: [] });

test('test_connection names the disrupted lines', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    jsonResponse(metroBody({ azul: 'Atrasos', tipo_msg_az: '1' })),
  );
  const { test_connection } = createActions({ resolveStations: noStations });
  const message = await test_connection(null, { config: normalizeConfig() });
  assert.equal(message.en, 'Metro de Lisboa: OK, disrupted: Blue line.');
  assert.equal(message.fr, 'Metro de Lisboa : OK, perturbé : Ligne bleue.');
});

test('test_connection reports what does not answer', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) =>
    url === METRO_STATUS_URL ? jsonResponse('', 500) : jsonResponse('Forbidden', 403),
  );
  const { test_connection } = createActions({
    resolveStations: async () => ({
      stations: [{ id: '9431039', name: 'Lisboa-Oriente' }],
      errors: [{ entry: 'Nowhere', message: 'no CP station matches "Nowhere"' }],
    }),
  });
  const message = await test_connection(null, { config: normalizeConfig() });
  assert.deepEqual(message.en.split('\n'), [
    'Metro de Lisboa: unreachable (Metro de Lisboa: HTTP 500).',
    'CP Lisboa-Oriente: unreachable (Infraestruturas de Portugal: HTTP 403).',
    '"Nowhere": no CP station matches "Nowhere".',
  ]);
});

test('test_connection with nothing to test says so', async () => {
  const { test_connection } = createActions({ resolveStations: noStations });
  const message = await test_connection(null, {
    config: normalizeConfig({ metro_enabled: false }),
  });
  assert.match(message.en, /Nothing to test/);
});

test('search_station says when nothing matches, and refuses a too short query', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse({ response: [] }));
  const { search_station } = createActions({ resolveStations: noStations });
  const message = await search_station(null, { fields: { query: 'Xyz' } });
  assert.equal(message.de, 'Kein CP-Bahnhof entspricht „Xyz“.');
  await assert.rejects(search_station(null, { fields: { query: ' a ' } }), /at least 2/);
});
