// -----------------------------------------------------------------------------
// CP (Comboios de Portugal) driver: live departures board of a station.
//
// The real-time positions of the CP trains are published by Infraestruturas de
// Portugal (IP), the rail network manager — CP's own "next trains" page relays
// them. Two public endpoints of the IP website, no account, no key:
//   - station search:  /negocios-e-servicos/estacao-nome/<name>
//       { "response": [{ "NodeID": 9431039, "Nome": "LISBOA-ORIENTE", ... }] }
//   - departures board: /negocios-e-servicos/partidas-chegadas/<NodeID>/<from>/<to>/<services>
//       { "response": [{ "NodeID", "NomeEstacao", "NodesComboioTabelsPartidasChegadas": [train...] }] }
// The times in the URL and in the answer are Lisbon local times.
// -----------------------------------------------------------------------------

import { getJson, ServiceError } from './http.js';

export const IP_BASE_URL = 'https://www.infraestruturasdeportugal.pt/negocios-e-servicos';

const SERVICE = 'Infraestruturas de Portugal';
const TIME_ZONE = 'Europe/Lisbon';
// Every service type the board knows (long distance, regional, suburban...).
const SERVICE_TYPES = 'INTERNACIONAL, ALFA, IC, IR, REGIONAL, URB|SUBUR, ESPECIAL';

// A station NodeID: 7 digits ("94" = Portugal + 5 digits), e.g. 9431039.
export const STATION_ID_PATTERN = /^\d{7}$/;

const lisbonFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function lisbonParts(date) {
  const parts = Object.fromEntries(
    lisbonFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return parts;
}

/** `YYYY-MM-DD HH:mm` in Lisbon local time, the format of the board URL. */
export function lisbonDateTime(date) {
  const p = lisbonParts(date);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/** Epoch (ms) of a Lisbon wall-clock time. */
export function lisbonLocalToEpoch(year, month, day, hour, minute, second = 0) {
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  // Offset of Lisbon at that instant (0 in winter, +1 h in summer).
  const p = lisbonParts(new Date(asUtc));
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - (shown - asUtc);
}

/** "LISBOA-ORIENTE" -> "Lisboa-Oriente", "VILA FRANCA DE XIRA" -> "Vila Franca de Xira". */
export function formatStationName(name) {
  const small = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\p{L}\p{N}]+/gu, (word, offset) =>
      offset > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    );
}

/** Comparison key of a station name: no accents, no case, no punctuation. */
export function normalizeName(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * What the "Observacoes" column tells about a train:
 *   "Circula com atraso de 11 min."  -> 11 minutes late
 *   "Hora Prevista:17:10"            -> expected at 17:10
 *   "SUPRIMIDO"                      -> cancelled
 */
export function parseObservations(text, scheduledTime) {
  const notes = String(text ?? '').trim();
  const cancelled = /suprimid/i.test(notes);
  let delay = 0;
  const late = notes.match(/atraso\s+de\s+(\d+)\s*min/i);
  const expected = notes.match(/hora\s+prevista\s*:?\s*(\d{1,2}):(\d{2})/i);
  if (late) {
    delay = Number(late[1]);
  } else if (expected && /^\d{1,2}:\d{2}$/.test(scheduledTime ?? '')) {
    const [h, m] = scheduledTime.split(':').map(Number);
    let diff = Number(expected[1]) * 60 + Number(expected[2]) - (h * 60 + m);
    if (diff < -720) diff += 1440; // expected after midnight
    delay = Math.max(0, diff);
  }
  return { cancelled, delay, notes };
}

function scheduledEpoch(train) {
  const ms = String(train.DataHoraPartidaChegada_ToOrderByi ?? '').match(/Date\((-?\d+)/);
  if (ms) {
    return Number(ms[1]);
  }
  const local = String(train.DataHoraPartidaChegada_ToOrderBy ?? '').match(
    /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?/,
  );
  if (!local) {
    return null;
  }
  const [, d, mo, y, h, mi, s] = local.map(Number);
  return lisbonLocalToEpoch(y, mo, d, h, mi, s || 0);
}

/**
 * Parse a departures board answer into the trains still to come, soonest first.
 * @param {object} body answer of the board endpoint
 * @param {Date} now
 */
export function parseDepartures(body, now = new Date()) {
  const board = Array.isArray(body?.response) ? body.response[0] : undefined;
  if (!board || typeof board !== 'object') {
    throw new ServiceError(SERVICE, 'unexpected departures answer');
  }
  const trains = [];
  for (const raw of board.NodesComboioTabelsPartidasChegadas ?? []) {
    if (raw.ComboioPassou === true) {
      continue; // already left the station
    }
    const scheduledAt = scheduledEpoch(raw);
    if (scheduledAt === null) {
      continue;
    }
    const scheduledTime = String(raw.DataHoraPartidaChegada ?? '').slice(0, 5);
    const { cancelled, delay, notes } = parseObservations(raw.Observacoes, scheduledTime);
    const expectedAt = scheduledAt + delay * 60_000;
    trains.push({
      trainNumber: Number(raw.NComboio1),
      service: String(raw.TipoServico ?? '').replace('URB|SUBUR', 'URB'),
      operator: String(raw.Operador ?? ''),
      origin: formatStationName(raw.NomeEstacaoOrigem),
      destination: formatStationName(raw.NomeEstacaoDestino),
      scheduledTime,
      scheduledAt,
      date: String(raw.DataRealizacao ?? ''),
      delay,
      cancelled,
      minutes: Math.max(0, Math.floor((expectedAt - now.getTime()) / 60_000)),
      notes,
    });
  }
  trains.sort((a, b) => a.scheduledAt - b.scheduledAt || a.trainNumber - b.trainNumber);
  return {
    stationId: String(board.NodeID ?? ''),
    stationName: formatStationName(board.NomeEstacao),
    trains,
  };
}

export function departuresUrl(stationId, now, windowMinutes) {
  const from = lisbonDateTime(now);
  const to = lisbonDateTime(new Date(now.getTime() + windowMinutes * 60_000));
  return [
    IP_BASE_URL,
    'partidas-chegadas',
    encodeURIComponent(stationId),
    encodeURIComponent(from),
    encodeURIComponent(to),
    encodeURIComponent(SERVICE_TYPES),
  ].join('/');
}

/** Live departures board of a station over the next `windowMinutes`. */
export async function fetchDepartures(stationId, { now = new Date(), windowMinutes = 120 } = {}) {
  const body = await getJson(SERVICE, departuresUrl(stationId, now, windowMinutes));
  return parseDepartures(body, now);
}

/** Stations whose name matches `query`: `[{ id: '9431039', name: 'Lisboa-Oriente' }]`. */
export async function searchStations(query) {
  const body = await getJson(
    SERVICE,
    `${IP_BASE_URL}/estacao-nome/${encodeURIComponent(String(query).trim())}`,
  );
  if (!Array.isArray(body?.response)) {
    throw new ServiceError(SERVICE, 'unexpected station search answer');
  }
  return body.response
    .filter((station) => station && station.NodeID !== undefined)
    .map((station) => ({ id: String(station.NodeID), name: formatStationName(station.Nome) }));
}

/** One-line summary of a train, published as a text state (language-neutral). */
export function trainSummary(train) {
  const head = `${train.scheduledTime} ${train.service} ${train.trainNumber} → ${train.destination}`;
  if (train.cancelled) {
    return `${head} ✕`;
  }
  return train.delay > 0 ? `${head} (+${train.delay} min)` : head;
}
