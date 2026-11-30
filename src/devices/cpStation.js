// -----------------------------------------------------------------------------
// Device type: CP STATION (one device per station followed).
//
// The platform id is the station id of the IP network (7 digits, e.g. 9431039
// for Lisboa-Oriente): stable, never the station label. Features describe the
// next train calling at the station:
//   - `next-departure`: minutes before it leaves (delay included);
//   - `next-delay`: its delay, in minutes;
//   - `next-train`: a one-line summary ("16:53 IC 512 → Lisboa-Apolónia (+11 min)").
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { trainSummary } from '../cp.js';

const DEVICE_TYPE = 'cp-station';

const FEATURE = {
  NEXT_DEPARTURE: 'next-departure',
  NEXT_DELAY: 'next-delay',
  NEXT_TRAIN: 'next-train',
};

// Text published when no train calls within the time window.
export const NO_TRAIN_TEXT = '—';

export const cpStation = {
  key: DEVICE_TYPE,

  deviceExternalId(gladys, stationId) {
    return gladys.externalIds(DEVICE_TYPE, stationId).device;
  },

  /** Station id of a CP station device external id, or undefined. */
  stationIdOf(gladys, externalId) {
    const prefix = gladys.externalIds(DEVICE_TYPE, '').device;
    const id = String(externalId ?? '').startsWith(prefix)
      ? String(externalId).slice(prefix.length)
      : '';
    return /^\d{7}$/.test(id) ? id : undefined;
  },

  featureExternalIds(gladys, stationId) {
    const ids = gladys.externalIds(DEVICE_TYPE, stationId);
    return {
      nextDeparture: ids.feature(FEATURE.NEXT_DEPARTURE),
      nextDelay: ids.feature(FEATURE.NEXT_DELAY),
      nextTrain: ids.feature(FEATURE.NEXT_TRAIN),
    };
  },

  buildDevice(gladys, station) {
    const ids = this.featureExternalIds(gladys, station.id);
    return {
      name: `CP ${station.name}`,
      external_id: this.deviceExternalId(gladys, station.id),
      should_poll: false,
      params: [{ name: 'station_id', value: station.id }],
      features: [
        {
          name: 'Next train in',
          external_id: ids.nextDeparture,
          category: DEVICE_FEATURE_CATEGORIES.DURATION,
          type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
          unit: DEVICE_FEATURE_UNITS.MINUTES,
          min: 0,
          max: 1440,
          read_only: true,
          has_feedback: false,
          keep_history: false,
        },
        {
          name: 'Next train delay',
          external_id: ids.nextDelay,
          category: DEVICE_FEATURE_CATEGORIES.DURATION,
          type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
          unit: DEVICE_FEATURE_UNITS.MINUTES,
          min: 0,
          max: 1440,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Next train',
          external_id: ids.nextTrain,
          category: DEVICE_FEATURE_CATEGORIES.TEXT,
          type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
          min: 0,
          max: 0,
          read_only: true,
          has_feedback: false,
          keep_history: false,
        },
      ],
    };
  },

  /**
   * States of a departures board. The next train is the first one not
   * cancelled; with none in the window only the text says so (a stale
   * number would read as a real departure).
   */
  buildStates(gladys, stationId, board) {
    const ids = this.featureExternalIds(gladys, stationId);
    const next = board.trains.find((train) => !train.cancelled);
    if (!next) {
      return [{ device_feature_external_id: ids.nextTrain, text: NO_TRAIN_TEXT }];
    }
    return [
      { device_feature_external_id: ids.nextDeparture, state: Math.min(1440, next.minutes) },
      { device_feature_external_id: ids.nextDelay, state: Math.min(1440, next.delay) },
      { device_feature_external_id: ids.nextTrain, text: trainSummary(next) },
    ];
  },
};
