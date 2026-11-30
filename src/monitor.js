// -----------------------------------------------------------------------------
// The refresh loop: reads the Metro status and the departures boards, publishes
// the device states, fires the scene triggers and keeps the latest snapshot for
// the dashboard widget.
//
// Gladys polls at most once a minute and a cloud service deserves less: the
// integration drives its own timer at the `poll_frequency` the user chose (the
// SDK README, "Polling devices"), and one refresh serves every device.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { fetchMetroStatus, findMetroLine } from './metro.js';
import { fetchDepartures } from './cp.js';
import { metroNetwork, cpStation } from './devices/index.js';

const logger = createLogger({ name: 'monitor' });

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
// Keys are forever: scenes store them.
export const TRIGGERS = {
  METRO_LINE_DISRUPTED: 'metro_line_disrupted',
  METRO_LINE_RESTORED: 'metro_line_restored',
  TRAIN_DELAYED: 'train_delayed',
  TRAIN_CANCELLED: 'train_cancelled',
};

// An unchanged value is re-sent this often, so it stays recently dated.
const HEARTBEAT_MS = 30 * 60 * 1000;

const trainKey = (stationId, train) => `${stationId}:${train.date}:${train.trainNumber}`;

/**
 * @param {object} gladys the SDK client
 * @param {object} options
 * @param {() => object} options.getConfig current normalized config
 * @param {Function} [options.fetchMetro] Metro status reader (tests)
 * @param {Function} [options.fetchBoard] departures board reader (tests)
 * @param {() => Date} [options.now] clock (tests)
 * @param {() => void} [options.onChange] called when the snapshot changed
 */
export function createMonitor(
  gladys,
  {
    getConfig,
    fetchMetro = fetchMetroStatus,
    fetchBoard = fetchDepartures,
    now = () => new Date(),
    onChange = () => {},
  },
) {
  let stations = [];
  let metro = null; // { lines, updatedAt } of the last successful read
  let metroError = null;
  const boards = new Map(); // station id -> { trains, updatedAt, error }
  // Trains a trigger was already fired for: one event per train, not per refresh.
  let firedDelays = new Set();
  let firedCancellations = new Set();
  let timer = null;
  let running = null;
  let signature = '';

  async function fireEvent(key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.error(`Scene event ${key} refused`, err);
    }
  }

  async function refreshMetro(config, states) {
    if (!config.metro_enabled) {
      metro = null;
      metroError = null;
      return;
    }
    try {
      const fresh = await fetchMetro();
      const previous = metro;
      metro = { lines: fresh.lines, updatedAt: now().toISOString() };
      metroError = null;
      states.push(...metroNetwork.buildStates(gladys, fresh));
      // The first read is a baseline: a restart is not a transition.
      if (!previous) {
        return;
      }
      for (const line of fresh.lines) {
        const before = previous.lines.find((known) => known.key === line.key);
        if (!before || before.disrupted === line.disrupted) {
          continue;
        }
        const { name } = findMetroLine(line.key);
        const data = { line: line.key, line_name: name.en };
        if (line.disrupted) {
          await fireEvent(TRIGGERS.METRO_LINE_DISRUPTED, { ...data, status: line.status });
        } else {
          await fireEvent(TRIGGERS.METRO_LINE_RESTORED, data);
        }
      }
    } catch (err) {
      metroError = err.message;
      logger.warn(`Metro status unavailable: ${err.message}`);
    }
  }

  async function refreshStation(config, station, states, fired) {
    try {
      const board = await fetchBoard(station.id, {
        now: now(),
        windowMinutes: config.cp_window_minutes,
      });
      boards.set(station.id, { trains: board.trains, updatedAt: now().toISOString() });
      states.push(...cpStation.buildStates(gladys, station.id, board));
      const device = cpStation.deviceExternalId(gladys, station.id);
      for (const train of board.trains) {
        const key = trainKey(station.id, train);
        const data = {
          device,
          station_name: station.name,
          train_number: train.trainNumber,
          service: train.service,
          destination: train.destination,
          scheduled_time: train.scheduledTime,
        };
        if (train.cancelled) {
          fired.cancellations.add(key);
          if (!firedCancellations.has(key)) {
            await fireEvent(TRIGGERS.TRAIN_CANCELLED, data);
          }
        } else if (train.delay >= config.delay_threshold) {
          fired.delays.add(key);
          if (!firedDelays.has(key)) {
            await fireEvent(TRIGGERS.TRAIN_DELAYED, { ...data, delay: train.delay });
          }
        }
      }
    } catch (err) {
      const previous = boards.get(station.id);
      boards.set(station.id, { ...previous, trains: previous?.trains ?? [], error: err.message });
      // Keep the trains of a board that failed once: they have not left yet.
      for (const train of previous?.trains ?? []) {
        const key = trainKey(station.id, train);
        if (firedCancellations.has(key)) fired.cancellations.add(key);
        if (firedDelays.has(key)) fired.delays.add(key);
      }
      logger.warn(`Departures of ${station.name} unavailable: ${err.message}`);
    }
  }

  async function runRefresh() {
    const config = getConfig();
    const states = [];
    const fired = { delays: new Set(), cancellations: new Set() };
    await refreshMetro(config, states);
    for (const station of stations) {
      await refreshStation(config, station, states, fired);
    }
    // Forget the trains that left the boards: the sets stay small.
    firedDelays = fired.delays;
    firedCancellations = fired.cancellations;

    if (states.length > 0) {
      try {
        await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
      } catch (err) {
        logger.error('Publishing the states failed', err);
      }
    }
    await reportConnection(config);

    const snapshot = getSnapshot();
    const next = JSON.stringify({ ...snapshot, updatedAt: undefined });
    if (next !== signature) {
      signature = next;
      onChange(snapshot);
    }
    return snapshot;
  }

  async function reportConnection(config) {
    const sources = (config.metro_enabled ? 1 : 0) + stations.length;
    const failures =
      (config.metro_enabled && metroError ? 1 : 0) +
      stations.filter((station) => boards.get(station.id)?.error).length;
    try {
      if (sources > 0 && failures === sources) {
        await gladys.setConnectionStatus(false, {
          en: 'The transport services do not answer, check the integration logs.',
          fr: "Les services de transport ne répondent pas, consultez les logs de l'intégration.",
          de: 'Die Verkehrsdienste antworten nicht, prüfen Sie die Logs der Integration.',
          es: 'Los servicios de transporte no responden, revise los registros de la integración.',
        });
      } else {
        await gladys.setConnectionStatus(true);
      }
    } catch (err) {
      logger.error('Connection status refused', err);
    }
  }

  /** Refresh now; concurrent calls share the refresh in flight. */
  function refresh() {
    if (!running) {
      running = runRefresh().finally(() => {
        running = null;
      });
    }
    return running;
  }

  function getSnapshot() {
    return {
      metro: metro ? { ...metro, error: metroError } : metroError ? { error: metroError } : null,
      stations: stations.map((station) => ({
        ...station,
        device: cpStation.deviceExternalId(gladys, station.id),
        trains: boards.get(station.id)?.trains ?? [],
        error: boards.get(station.id)?.error ?? null,
      })),
      updatedAt: now().toISOString(),
    };
  }

  return {
    refresh,
    getSnapshot,

    get stations() {
      return stations;
    },

    /** Follow these stations from the next refresh on. */
    setStations(list) {
      stations = [...list];
      for (const id of boards.keys()) {
        if (!stations.some((station) => station.id === id)) {
          boards.delete(id);
        }
      }
    },

    /** Refresh now, then every `poll_frequency` seconds. */
    start() {
      this.stop();
      const periodMs = getConfig().poll_frequency * 1000;
      timer = setInterval(() => {
        refresh().catch((err) => logger.error('Refresh failed', err));
      }, periodMs);
      // The WebSocket keeps the process alive, not this timer.
      timer.unref?.();
      return refresh();
    },

    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
