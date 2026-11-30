import { test } from 'node:test';
import assert from 'node:assert/strict';
import { METRO_LINES, METRO_STATUS_URL, fetchMetroStatus, parseMetroStatus } from '../src/metro.js';
import { USER_AGENT } from '../src/http.js';
import { jsonResponse, metroBody } from './helpers/fixtures.js';

test('a line runs normally when its text is Ok and its message type 0', () => {
  const { lines } = parseMetroStatus(metroBody());
  assert.equal(lines.length, 4);
  for (const line of lines) {
    assert.equal(line.disrupted, false);
    assert.equal(line.status, 'Ok');
  }
});

test('a line with a message is disrupted, and carries the operator text', () => {
  const message = 'circulação com atrasos. O tempo de espera pode ser superior ao normal.';
  const { lines } = parseMetroStatus(metroBody({ azul: ` ${message}`, tipo_msg_az: '2' }));
  const blue = lines.find((line) => line.key === 'azul');
  assert.equal(blue.disrupted, true);
  assert.equal(blue.status, message);
  assert.equal(blue.messageType, '2');
  assert.equal(lines.filter((line) => line.disrupted).length, 1);
});

test('an Ok text with a message type other than 0 is a disruption too', () => {
  const { lines } = parseMetroStatus(metroBody({ tipo_msg_vm: '1' }));
  assert.equal(lines.find((line) => line.key === 'vermelha').disrupted, true);
});

test('an error answer of the API is refused', () => {
  assert.throws(() => parseMetroStatus({ codigo: '500' }), /unexpected answer \(code 500\)/);
  assert.throws(() => parseMetroStatus(null), /unexpected answer/);
});

test('every line has a name in the four languages', () => {
  for (const line of METRO_LINES) {
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(line.name[lang], `${line.key}: ${lang}`);
    }
  }
});

test('fetchMetroStatus reads the public endpoint, with an identifiable User-Agent', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse(metroBody()));
  const { lines } = await fetchMetroStatus();
  assert.equal(lines.length, 4);
  const [url, options] = globalThis.fetch.mock.calls[0].arguments;
  assert.equal(url, METRO_STATUS_URL);
  assert.equal(options.headers['User-Agent'], USER_AGENT);
});

test('fetchMetroStatus reports an HTTP error or an unreachable service', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse('down', 503));
  await assert.rejects(fetchMetroStatus(), /Metro de Lisboa: HTTP 503/);
  globalThis.fetch.mock.mockImplementation(async () => {
    throw new Error('getaddrinfo ENOTFOUND');
  });
  await assert.rejects(fetchMetroStatus(), /Metro de Lisboa: unreachable/);
  globalThis.fetch.mock.mockImplementation(async () => jsonResponse('<html>'));
  await assert.rejects(fetchMetroStatus(), /invalid JSON/);
});
