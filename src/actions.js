// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`). Each handler resolves the multi-language message shown under the
// button; a thrown error is shown instead.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { fetchMetroStatus, findMetroLine } from './metro.js';
import { fetchDepartures, searchStations } from './cp.js';

const logger = createLogger({ name: 'actions' });

const MAX_SEARCH_RESULTS = 10;

function joinLines(parts) {
  return Object.fromEntries(
    ['en', 'fr', 'de', 'es'].map((lang) => [lang, parts.map((part) => part[lang]).join('\n')]),
  );
}

async function checkMetro() {
  try {
    const { lines } = await fetchMetroStatus();
    const disrupted = lines.filter((line) => line.disrupted).map((line) => findMetroLine(line.key));
    if (disrupted.length === 0) {
      return {
        en: 'Metro de Lisboa: OK, normal service on every line.',
        fr: 'Metro de Lisboa : OK, service normal sur toutes les lignes.',
        de: 'Metro de Lisboa: OK, normaler Betrieb auf allen Linien.',
        es: 'Metro de Lisboa: OK, servicio normal en todas las líneas.',
      };
    }
    const names = (lang) => disrupted.map((line) => line.name[lang]).join(', ');
    return {
      en: `Metro de Lisboa: OK, disrupted: ${names('en')}.`,
      fr: `Metro de Lisboa : OK, perturbé : ${names('fr')}.`,
      de: `Metro de Lisboa: OK, gestört: ${names('de')}.`,
      es: `Metro de Lisboa: OK, con incidencias: ${names('es')}.`,
    };
  } catch (err) {
    logger.warn(`Connection test, Metro: ${err.message}`);
    return {
      en: `Metro de Lisboa: unreachable (${err.message}).`,
      fr: `Metro de Lisboa : injoignable (${err.message}).`,
      de: `Metro de Lisboa: nicht erreichbar (${err.message}).`,
      es: `Metro de Lisboa: inaccesible (${err.message}).`,
    };
  }
}

async function checkStation(station, config) {
  try {
    const { trains } = await fetchDepartures(station.id, {
      windowMinutes: config.cp_window_minutes,
    });
    const n = trains.length;
    return {
      en: `CP ${station.name}: OK, ${n} train(s) in the next ${config.cp_window_minutes} min.`,
      fr: `CP ${station.name} : OK, ${n} train(s) dans les ${config.cp_window_minutes} prochaines min.`,
      de: `CP ${station.name}: OK, ${n} Zug/Züge in den nächsten ${config.cp_window_minutes} Min.`,
      es: `CP ${station.name}: OK, ${n} tren(es) en los próximos ${config.cp_window_minutes} min.`,
    };
  } catch (err) {
    logger.warn(`Connection test, ${station.name}: ${err.message}`);
    return {
      en: `CP ${station.name}: unreachable (${err.message}).`,
      fr: `CP ${station.name} : injoignable (${err.message}).`,
      de: `CP ${station.name}: nicht erreichbar (${err.message}).`,
      es: `CP ${station.name}: inaccesible (${err.message}).`,
    };
  }
}

/**
 * @param {object} deps
 * @param {(text: string) => Promise<{ stations, errors }>} deps.resolveStations
 */
export function createActions({ resolveStations }) {
  return {
    async test_connection(_gladys, { config }) {
      const parts = [];
      if (config.metro_enabled) {
        parts.push(await checkMetro());
      }
      const { stations, errors } = await resolveStations(config.cp_stations);
      for (const station of stations) {
        parts.push(await checkStation(station, config));
      }
      for (const { entry, message } of errors) {
        parts.push({
          en: `"${entry}": ${message}.`,
          fr: `« ${entry} » : ${message}.`,
          de: `„${entry}“: ${message}.`,
          es: `«${entry}»: ${message}.`,
        });
      }
      if (parts.length === 0) {
        return {
          en: 'Nothing to test: enable the Metro or add a CP station.',
          fr: 'Rien à tester : activez le métro ou ajoutez une gare CP.',
          de: 'Nichts zu testen: Metro aktivieren oder einen CP-Bahnhof hinzufügen.',
          es: 'Nada que probar: active el metro o añada una estación de CP.',
        };
      }
      return joinLines(parts);
    },

    async search_station(_gladys, { fields }) {
      const query = String(fields.query ?? '').trim();
      if (query.length < 2) {
        throw new Error('Type at least 2 characters / Tapez au moins 2 caractères');
      }
      const results = await searchStations(query);
      if (results.length === 0) {
        return {
          en: `No CP station matches "${query}".`,
          fr: `Aucune gare CP ne correspond à « ${query} ».`,
          de: `Kein CP-Bahnhof entspricht „${query}“.`,
          es: `Ninguna estación de CP coincide con «${query}».`,
        };
      }
      const list = results
        .slice(0, MAX_SEARCH_RESULTS)
        .map((station) => `${station.name} (${station.id})`)
        .join(', ');
      return {
        en: `Stations found: ${list}. Copy a name or an id into "CP stations".`,
        fr: `Gares trouvées : ${list}. Copiez un nom ou un identifiant dans « Gares CP ».`,
        de: `Gefundene Bahnhöfe: ${list}. Namen oder ID in „CP-Bahnhöfe“ kopieren.`,
        es: `Estaciones encontradas: ${list}. Copie un nombre o un id en «Estaciones de CP».`,
      };
    },
  };
}
