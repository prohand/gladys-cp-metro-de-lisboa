// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, SDK v0.14+, Gladys 5.1+).
//
// Both actions READ the services live and return outputs the following actions
// of the scene can use ("send me a message if the blue line is disrupted",
// "tell me when the next train to Sintra leaves"). They never feed the refresh
// loop: an action must never fire a scene event, a scene bound to that event
// would loop through the integration.
//
// Scene TRIGGERS are fired by the refresh loop, see src/monitor.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { fetchMetroStatus, findMetroLine } from './metro.js';
import { fetchDepartures, normalizeName, trainSummary } from './cp.js';
import { cpStation } from './devices/index.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async get_metro_line_status(_gladys, { fields }) {
    const line = findMetroLine(fields.line);
    if (!line) {
      throw new Error(`Unknown Metro line: ${fields.line}`);
    }
    logger.info(`Scene action get_metro_line_status <- ${line.key}`);
    const { lines } = await fetchMetroStatus();
    const status = lines.find((known) => known.key === line.key);
    return { disrupted: status.disrupted, status: status.status };
  },

  async get_next_train(gladys, { fields, config }) {
    const stationId = cpStation.stationIdOf(gladys, fields.station);
    if (!stationId) {
      throw new Error('Choose a CP station device');
    }
    logger.info(`Scene action get_next_train <- ${stationId}`);
    const { trains } = await fetchDepartures(stationId, {
      windowMinutes: config.cp_window_minutes,
    });
    const wanted = normalizeName(fields.destination);
    const matching = wanted
      ? trains.filter((train) => normalizeName(train.destination).includes(wanted))
      : trains;
    const next = matching.find((train) => !train.cancelled);
    const cancelled = matching.filter((train) => train.cancelled).length;
    if (!next) {
      return { found: false, cancelled_count: cancelled };
    }
    return {
      found: true,
      train_number: next.trainNumber,
      service: next.service,
      destination: next.destination,
      scheduled_time: next.scheduledTime,
      minutes: next.minutes,
      delay: next.delay,
      cancelled_count: cancelled,
      summary: trainSummary(next),
    };
  },
};
