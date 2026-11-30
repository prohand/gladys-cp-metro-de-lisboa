// -----------------------------------------------------------------------------
// Device type: METRO DE LISBOA network.
//
// One device, two features per line (like the four "problem" binary sensors of
// the Home Assistant integration, plus the operator's message):
//   - `<line>-disrupted`: 0 = normal service, 1 = disruption (scene conditions);
//   - `<line>-status`: the operator's text ("Ok" or the disruption message).
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { METRO_LINES } from '../metro.js';

const DEVICE_TYPE = 'metro-lisboa';

// There is one network: its operator is the platform id. Never change it.
const PLATFORM_ID = 'metropolitano-de-lisboa';

export const metroNetwork = {
  key: DEVICE_TYPE,

  deviceExternalId(gladys) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_ID).device;
  },

  featureExternalIds(gladys, lineKey) {
    const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_ID);
    return {
      disrupted: ids.feature(`${lineKey}-disrupted`),
      status: ids.feature(`${lineKey}-status`),
    };
  },

  buildDevice(gladys) {
    return {
      name: 'Metro de Lisboa',
      external_id: this.deviceExternalId(gladys),
      // Refreshed by the integration's own timer (src/monitor.js): no poll.
      should_poll: false,
      features: METRO_LINES.flatMap((line) => {
        const ids = this.featureExternalIds(gladys, line.key);
        return [
          {
            name: `${line.name.en} – disruption`,
            external_id: ids.disrupted,
            category: DEVICE_FEATURE_CATEGORIES.RISK,
            type: DEVICE_FEATURE_TYPES.RISK.INTEGER,
            min: 0,
            max: 1,
            read_only: true,
            has_feedback: false,
            keep_history: true,
          },
          {
            name: `${line.name.en} – status`,
            external_id: ids.status,
            category: DEVICE_FEATURE_CATEGORIES.TEXT,
            type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
            min: 0,
            max: 0,
            read_only: true,
            has_feedback: false,
            keep_history: false,
          },
        ];
      }),
    };
  },

  /** States of a parsed Metro status, in the publishStates format. */
  buildStates(gladys, metro) {
    return metro.lines.flatMap((line) => {
      const ids = this.featureExternalIds(gladys, line.key);
      return [
        { device_feature_external_id: ids.disrupted, state: line.disrupted ? 1 : 0 },
        { device_feature_external_id: ids.status, text: line.status || '—' },
      ];
    });
  },
};
