// -----------------------------------------------------------------------------
// SDK wiring: registers every handler on the Gladys client. index.js calls it
// before connect(); the tests call it on the SDK's fake Gladys.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { buildDiscoveredDevices } from './devices/index.js';
import { createStationResolver } from './stations.js';
import { createMonitor } from './monitor.js';
import { createActions } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { createWidgets, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

/**
 * @param {object} gladys GladysIntegration (or the fake one in the tests)
 * @param {object} [deps] replacements for the tests
 */
export function registerIntegration(gladys, deps = {}) {
  let config = normalizeConfig();
  const resolveStations = deps.resolveStations ?? createStationResolver();
  const monitor = createMonitor(gladys, {
    getConfig: () => config,
    fetchMetro: deps.fetchMetro,
    fetchBoard: deps.fetchBoard,
    now: deps.now,
    onChange: () => refreshWidgets(gladys),
  });
  const widgets = createWidgets(monitor);
  const actions = createActions({ resolveStations });

  // Resolve the stations of the config, then publish the devices.
  async function syncDevices() {
    const { stations, errors } = await resolveStations(config.cp_stations);
    for (const { entry, message } of errors) {
      logger.warn(`CP station "${entry}" ignored: ${message}`);
    }
    monitor.setStations(stations);
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config, stations));
  }

  async function restart() {
    await syncDevices();
    await monitor.start();
  }

  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> publishing the devices');
    await syncDevices();
  });

  // A device just created: publish its states now rather than at the next tick
  // (Gladys drops the states of a feature that does not exist yet).
  gladys.onDeviceCreated(async () => {
    await monitor.refresh();
  });

  for (const [key, handler] of Object.entries(actions)) {
    gladys.onAction(key, (fields) => handler(gladys, { fields, config }));
  }

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(gladys, { fields, config }));
  }

  for (const [key, widget] of Object.entries(widgets)) {
    gladys.onWidgetGet(key, (request) => widget.get(gladys, { ...request, config }));
    gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config }),
    );
  }

  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    config = normalizeConfig(newConfig);
    await restart();
  });

  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      await restart();
      // Nudges sent while the socket was down were dropped: re-sync dashboards.
      refreshWidgets(gladys);
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
          de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Logs der Integration.',
          es: 'La inicialización falló, revise los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  gladys.on('disconnected', () => monitor.stop());

  return { monitor, widgets, actions, stop: () => monitor.stop() };
}
