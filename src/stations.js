// -----------------------------------------------------------------------------
// Resolve the stations typed by the user ("Oriente", "9431039") into the
// station ids of the IP network — the platform ids of the CP station devices.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { STATION_ID_PATTERN, fetchDepartures, normalizeName, searchStations } from './cp.js';
import { parseStationList } from './config.js';

const logger = createLogger({ name: 'stations' });

/**
 * Pick the station a typed name means among the search results: the exact
 * name first (accents and case ignored), then the first result.
 */
export function pickStation(query, results) {
  const wanted = normalizeName(query);
  return results.find((station) => normalizeName(station.name) === wanted) ?? results[0];
}

/**
 * Create a resolver remembering what it found: a station id never changes,
 * so the IP website is only asked once per entry.
 */
export function createStationResolver({ search = searchStations, board = fetchDepartures } = {}) {
  const cache = new Map();

  async function resolveEntry(entry) {
    if (STATION_ID_PATTERN.test(entry)) {
      // An id: the departures board gives its name.
      try {
        const { stationName } = await board(entry, { windowMinutes: 30 });
        return { id: entry, name: stationName || `CP ${entry}` };
      } catch (err) {
        logger.warn(`Name of station ${entry} unavailable: ${err.message}`);
        return { id: entry, name: `CP ${entry}` };
      }
    }
    const results = await search(entry);
    const station = results.length > 0 ? pickStation(entry, results) : undefined;
    if (!station) {
      throw new Error(`no CP station matches "${entry}"`);
    }
    return station;
  }

  /**
   * @param {string} text the `cp_stations` config value
   * @returns {Promise<{ stations: Array<{ id: string, name: string }>, errors: Array<{ entry: string, message: string }> }>}
   */
  return async function resolveStations(text) {
    const stations = [];
    const errors = [];
    for (const entry of parseStationList(text)) {
      const key = normalizeName(entry);
      try {
        if (!cache.has(key)) {
          cache.set(key, await resolveEntry(entry));
        }
        const station = cache.get(key);
        if (!stations.some((known) => known.id === station.id)) {
          stations.push(station);
        }
      } catch (err) {
        errors.push({ entry, message: err.message });
      }
    }
    return { stations, errors };
  };
}
