import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  IP_BASE_URL,
  departuresUrl,
  fetchDepartures,
  formatStationName,
  lisbonDateTime,
  lisbonLocalToEpoch,
  normalizeName,
  parseDepartures,
  parseObservations,
  searchStations,
  trainSummary,
} from '../src/cp.js';
import { BOARD_NOW, boardBody, jsonResponse } from './helpers/fixtures.js';

test('the board URL carries the Lisbon local times of the window', () => {
  // 1 July: Lisbon is UTC+1.
  const url = departuresUrl('9431039', new Date('2026-07-01T07:00:00Z'), 120);
  assert.equal(
    url,
    `${IP_BASE_URL}/partidas-chegadas/9431039/2026-07-01%2008%3A00/2026-07-01%2010%3A00/` +
      'INTERNACIONAL%2C%20ALFA%2C%20IC%2C%20IR%2C%20REGIONAL%2C%20URB%7CSUBUR%2C%20ESPECIAL',
  );
});

test('Lisbon time follows summer and winter time', () => {
  assert.equal(lisbonDateTime(new Date('2026-01-15T23:30:00Z')), '2026-01-15 23:30');
  assert.equal(lisbonDateTime(new Date('2026-07-15T23:30:00Z')), '2026-07-16 00:30');
  assert.equal(lisbonLocalToEpoch(2026, 7, 16, 0, 30), Date.parse('2026-07-15T23:30:00Z'));
  assert.equal(lisbonLocalToEpoch(2026, 1, 15, 23, 30), Date.parse('2026-01-15T23:30:00Z'));
});

test('the observations give the delay and the cancellations', () => {
  assert.deepEqual(parseObservations('Circula com atraso de 11 min.', '16:53'), {
    cancelled: false,
    delay: 11,
    notes: 'Circula com atraso de 11 min.',
  });
  assert.equal(parseObservations('Hora Prevista:17:10', '16:53').delay, 17);
  assert.equal(parseObservations('Hora Prevista:00:05', '23:55').delay, 10, 'across midnight');
  assert.equal(parseObservations('SUPRIMIDO', '16:53').cancelled, true);
  assert.deepEqual(parseObservations('', '16:53'), { cancelled: false, delay: 0, notes: '' });
  assert.deepEqual(parseObservations(undefined), { cancelled: false, delay: 0, notes: '' });
});

test('a real departures board is parsed into the trains to come', () => {
  const board = parseDepartures(boardBody(), BOARD_NOW);
  assert.equal(board.stationId, '9431039');
  assert.equal(board.stationName, 'Lisboa-Oriente');
  assert.equal(board.trains.length, 6);
  const [ic] = board.trains;
  assert.deepEqual(
    { ...ic },
    {
      trainNumber: 512,
      service: 'IC',
      operator: 'CP LONGO CURSO',
      origin: 'Guarda',
      destination: 'Lisboa-Apolónia',
      scheduledTime: '16:53',
      scheduledAt: Date.parse('2026-11-30T16:53:00Z'),
      date: '30-11-2026',
      delay: 11,
      cancelled: false,
      minutes: 14, // 3 minutes to the timetable + 11 late
      notes: 'Circula com atraso de 11 min.',
    },
  );
  const suburban = board.trains.find((train) => train.trainNumber === 18064);
  assert.equal(suburban.service, 'URB');
  assert.equal(suburban.destination, 'Sintra');
  assert.equal(suburban.minutes, 8);
});

test('trains that already left and undated trains are skipped, the rest sorted', () => {
  const body = boardBody();
  const trains = body.response[0].NodesComboioTabelsPartidasChegadas;
  trains[0].ComboioPassou = true;
  trains[1].DataHoraPartidaChegada_ToOrderByi = '';
  trains[1].DataHoraPartidaChegada_ToOrderBy = '';
  trains.reverse();
  const board = parseDepartures(body, BOARD_NOW);
  assert.equal(board.trains.length, 4);
  const times = board.trains.map((train) => train.scheduledAt);
  assert.deepEqual(
    times,
    [...times].sort((a, b) => a - b),
  );
});

test('the local time column is used when the epoch one is missing', () => {
  const body = boardBody();
  const [first] = body.response[0].NodesComboioTabelsPartidasChegadas;
  first.DataHoraPartidaChegada_ToOrderByi = null;
  const board = parseDepartures(body, BOARD_NOW);
  assert.equal(board.trains[0].scheduledAt, Date.parse('2026-11-30T16:53:00Z'));
});

test('a malformed board answer is refused', () => {
  assert.throws(() => parseDepartures({}), /unexpected departures answer/);
  assert.throws(() => parseDepartures({ response: [] }), /unexpected departures answer/);
});

test('station names are shown in title case', () => {
  assert.equal(formatStationName('LISBOA-APOLÓNIA'), 'Lisboa-Apolónia');
  assert.equal(formatStationName('VILA FRANCA DE XIRA'), 'Vila Franca de Xira');
  assert.equal(formatStationName('ÉVORA'), 'Évora');
  assert.equal(normalizeName('Lisboa - Apolónia'), 'lisboa apolonia');
});

test('a train summary is a short language-neutral line', () => {
  const [ic, regional] = parseDepartures(boardBody(), BOARD_NOW).trains;
  assert.equal(trainSummary(ic), '16:53 IC 512 → Lisboa-Apolónia (+11 min)');
  assert.equal(trainSummary(regional), '16:53 REGIONAL 4425 → Tomar');
  assert.equal(trainSummary({ ...regional, cancelled: true }), '16:53 REGIONAL 4425 → Tomar ✕');
});

test('fetchDepartures requests the board of the station', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse(boardBody()));
  const board = await fetchDepartures('9431039', { now: BOARD_NOW, windowMinutes: 60 });
  assert.equal(board.trains.length, 6);
  const [url] = globalThis.fetch.mock.calls[0].arguments;
  assert.ok(url.startsWith(`${IP_BASE_URL}/partidas-chegadas/9431039/2026-11-30%2016%3A50/`));
  assert.ok(url.includes('/2026-11-30%2017%3A50/'));
});

test('fetchDepartures reports a refusal of the website', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse('Forbidden', 403));
  await assert.rejects(fetchDepartures('9431039'), /Infraestruturas de Portugal: HTTP 403/);
});

test('searchStations returns the ids and the names', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    jsonResponse({
      response: [
        { Distancia: 0, NodeID: 9430007, Nome: 'LISBOA-APOLÓNIA' },
        { Distancia: 0, NodeID: 9431039, Nome: 'LISBOA-ORIENTE' },
      ],
    }),
  );
  assert.deepEqual(await searchStations(' lisboa '), [
    { id: '9430007', name: 'Lisboa-Apolónia' },
    { id: '9431039', name: 'Lisboa-Oriente' },
  ]);
  assert.equal(globalThis.fetch.mock.calls[0].arguments[0], `${IP_BASE_URL}/estacao-nome/lisboa`);
  globalThis.fetch.mock.mockImplementation(async () => jsonResponse({}));
  await assert.rejects(searchStations('x'), /unexpected station search answer/);
});
