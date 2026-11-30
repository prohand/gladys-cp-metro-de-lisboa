import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, parseStationList, DEFAULT_CONFIG, MAX_STATIONS } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values over the defaults', () => {
  const config = normalizeConfig({
    metro_enabled: false,
    cp_stations: 'Sintra',
    cp_window_minutes: 60,
    delay_threshold: 10,
    poll_frequency: 300,
  });
  assert.equal(config.metro_enabled, false);
  assert.equal(config.cp_stations, 'Sintra');
  assert.equal(config.cp_window_minutes, 60);
  assert.equal(config.delay_threshold, 10);
  assert.equal(config.poll_frequency, 300);
});

test('normalizeConfig coerces the strings of a form and clamps the ranges', () => {
  const config = normalizeConfig({
    metro_enabled: 'false',
    cp_window_minutes: '9999',
    delay_threshold: '0',
    poll_frequency: '10',
  });
  assert.equal(config.metro_enabled, false);
  assert.equal(config.cp_window_minutes, 360);
  assert.equal(config.delay_threshold, 1);
  assert.equal(config.poll_frequency, 60, 'never more than one refresh a minute');
});

test('normalizeConfig falls back to the defaults for empty or invalid values', () => {
  const config = normalizeConfig({ poll_frequency: '', delay_threshold: 'abc', cp_stations: 42 });
  assert.equal(config.poll_frequency, DEFAULT_CONFIG.poll_frequency);
  assert.equal(config.delay_threshold, DEFAULT_CONFIG.delay_threshold);
  assert.equal(config.cp_stations, '');
  assert.equal(normalizeConfig({ metro_enabled: null }).metro_enabled, true);
});

test('parseStationList splits, trims and deduplicates the entries', () => {
  assert.deepEqual(parseStationList(' Lisboa-Oriente, Sintra;9431039\n sintra ,, '), [
    'Lisboa-Oriente',
    'Sintra',
    '9431039',
  ]);
  assert.deepEqual(parseStationList(''), []);
  assert.deepEqual(parseStationList(undefined), []);
});

test('parseStationList keeps at most MAX_STATIONS entries', () => {
  const list = parseStationList('a1,b2,c3,d4,e5,f6,g7');
  assert.equal(list.length, MAX_STATIONS);
});
