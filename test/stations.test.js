import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createStationResolver, pickStation } from '../src/stations.js';

const LISBOA = [
  { id: '9430007', name: 'Lisboa-Apolónia' },
  { id: '9431039', name: 'Lisboa-Oriente' },
];

test('pickStation prefers the exact name, accents and case ignored', () => {
  assert.equal(pickStation('lisboa oriente', LISBOA).id, '9431039');
  assert.equal(pickStation('LISBOA-APOLONIA', LISBOA).id, '9430007');
  assert.equal(pickStation('lisboa', LISBOA).id, '9430007', 'else the first result');
});

test('names are searched once, ids named from their board', async () => {
  const search = mock.fn(async () => LISBOA);
  const board = mock.fn(async () => ({ stationName: 'Sintra', trains: [] }));
  const resolve = createStationResolver({ search, board });

  const first = await resolve('Lisboa-Oriente, 9461101');
  assert.deepEqual(first, {
    stations: [
      { id: '9431039', name: 'Lisboa-Oriente' },
      { id: '9461101', name: 'Sintra' },
    ],
    errors: [],
  });
  await resolve('lisboa-oriente, 9461101');
  assert.equal(search.mock.callCount(), 1, 'cached');
  assert.equal(board.mock.callCount(), 1, 'cached');
});

test('an unknown name is reported, the other stations kept', async () => {
  const resolve = createStationResolver({
    search: async (query) => (query === 'Nowhere' ? [] : LISBOA),
    board: async () => ({ stationName: '' }),
  });
  const { stations, errors } = await resolve('Nowhere, Lisboa-Oriente, 9431039');
  assert.deepEqual(stations, [{ id: '9431039', name: 'Lisboa-Oriente' }], 'no duplicate id');
  assert.deepEqual(errors, [{ entry: 'Nowhere', message: 'no CP station matches "Nowhere"' }]);
});

test('a search failure is reported and retried next time', async () => {
  let calls = 0;
  const resolve = createStationResolver({
    search: async () => {
      calls += 1;
      if (calls === 1) throw new Error('HTTP 403');
      return LISBOA;
    },
  });
  assert.deepEqual((await resolve('Lisboa-Oriente')).errors, [
    { entry: 'Lisboa-Oriente', message: 'HTTP 403' },
  ]);
  assert.equal((await resolve('Lisboa-Oriente')).stations[0].id, '9431039');
});

test('an id whose board is unavailable still becomes a station', async () => {
  const resolve = createStationResolver({
    board: async () => {
      throw new Error('HTTP 403');
    },
  });
  assert.deepEqual((await resolve('9431039')).stations, [{ id: '9431039', name: 'CP 9431039' }]);
});
