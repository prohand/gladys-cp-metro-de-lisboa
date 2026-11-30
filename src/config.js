// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined` or out-of-range values.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  // Follow the four Metro de Lisboa lines.
  metro_enabled: true,
  // CP stations to follow: names or 7-digit station ids, comma separated.
  cp_stations: '',
  // How far ahead the departures boards look, in minutes.
  cp_window_minutes: 120,
  // A train late by at least this many minutes fires the `train_delayed` trigger.
  delay_threshold: 5,
  // Seconds between two refreshes of the Metro status and the boards.
  poll_frequency: 120,
};

// Bounds of the numeric fields, mirrored from the manifest.
const BOUNDS = {
  cp_window_minutes: [30, 360],
  delay_threshold: [1, 120],
  poll_frequency: [60, 3600],
};

// More stations would multiply the requests to the IP website at every refresh.
export const MAX_STATIONS = 5;

function toNumber(value, key) {
  const number = Number(value);
  const [min, max] = BOUNDS[key];
  if (value === undefined || value === null || value === '' || !Number.isFinite(number)) {
    return DEFAULT_CONFIG[key];
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

function toBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return value !== false && value !== 'false' && value !== 0 && value !== '0';
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    metro_enabled: toBoolean(raw.metro_enabled, DEFAULT_CONFIG.metro_enabled),
    cp_stations: typeof raw.cp_stations === 'string' ? raw.cp_stations : DEFAULT_CONFIG.cp_stations,
    cp_window_minutes: toNumber(raw.cp_window_minutes, 'cp_window_minutes'),
    delay_threshold: toNumber(raw.delay_threshold, 'delay_threshold'),
    poll_frequency: toNumber(raw.poll_frequency, 'poll_frequency'),
  };
}

/**
 * The station entries typed by the user: trimmed, without duplicates, at most
 * MAX_STATIONS. Commas, semicolons and line breaks all separate entries.
 */
export function parseStationList(text) {
  const seen = new Set();
  const entries = [];
  for (const entry of String(text ?? '').split(/[,;\n]+/)) {
    const value = entry.trim();
    const key = value.toLowerCase();
    if (value && !seen.has(key)) {
      seen.add(key);
      entries.push(value);
    }
  }
  return entries.slice(0, MAX_STATIONS);
}
