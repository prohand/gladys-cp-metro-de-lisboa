// -----------------------------------------------------------------------------
// Device registry.
//
// Two device types, one file each:
//   - metroNetwork: the Metro de Lisboa network (one device, the four lines);
//   - cpStation: one device per CP station the user follows.
// Their states are refreshed by src/monitor.js, on its own timer.
// -----------------------------------------------------------------------------

import { metroNetwork } from './metroNetwork.js';
import { cpStation } from './cpStation.js';

export { metroNetwork, cpStation };

/**
 * Build the discovery payload for Gladys.
 * @param {object} config normalized config
 * @param {Array<{ id: string, name: string }>} stations resolved CP stations
 */
export function buildDiscoveredDevices(gladys, config, stations = []) {
  const devices = [];
  if (config.metro_enabled) {
    devices.push(metroNetwork.buildDevice(gladys));
  }
  for (const station of stations) {
    devices.push(cpStation.buildDevice(gladys, station));
  }
  return devices;
}
