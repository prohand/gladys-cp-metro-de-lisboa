// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`, SDK v0.14+, Gladys 5.1+).
//
// `transport_status`: the four Metro lines and the next trains of a CP station,
// from the last refresh of src/monitor.js (no request of its own: the content
// is pulled by every open dashboard). The monitor nudges the widget whenever
// its data changes; the TTL is only a safety net.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { findMetroLine } from './metro.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const TRANSPORT_STATUS_WIDGET = 'transport_status';
export const WIDGET_KEYS = [TRANSPORT_STATUS_WIDGET];

const ACTIONS = { REFRESH: 'refresh' };
const MAX_TRAINS = 6;

const TEXT = {
  ok: { en: 'Normal', fr: 'Normal', de: 'Normal', es: 'Normal' },
  disrupted: { en: 'Disrupted', fr: 'Perturbée', de: 'Gestört', es: 'Con incidencias' },
  onTime: { en: 'On time', fr: "À l'heure", de: 'Pünktlich', es: 'A su hora' },
  cancelled: { en: 'Cancelled', fr: 'Supprimé', de: 'Ausgefallen', es: 'Suprimido' },
  nextTrain: { en: 'Next train', fr: 'Prochain train', de: 'Nächster Zug', es: 'Próximo tren' },
  delay: { en: 'Delay', fr: 'Retard', de: 'Verspätung', es: 'Retraso' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  refreshed: {
    en: 'Transport data refreshed.',
    fr: 'Données de transport actualisées.',
    de: 'Verkehrsdaten aktualisiert.',
    es: 'Datos de transporte actualizados.',
  },
  noTrain: {
    en: 'No train in the time window.',
    fr: 'Aucun train dans la fenêtre horaire.',
    de: 'Kein Zug im Zeitfenster.',
    es: 'Ningún tren en la franja horaria.',
  },
  unavailable: {
    en: 'Data unavailable for now.',
    fr: 'Données indisponibles pour le moment.',
    de: 'Daten derzeit nicht verfügbar.',
    es: 'Datos no disponibles por ahora.',
  },
  empty: {
    en: 'Enable the Metro or add a CP station in the configuration.',
    fr: 'Activez le métro ou ajoutez une gare CP dans la configuration.',
    de: 'Metro aktivieren oder einen CP-Bahnhof in der Konfiguration hinzufügen.',
    es: 'Active el metro o añada una estación de CP en la configuración.',
  },
};

function trainBadge(train) {
  if (train.cancelled) {
    return { text: TEXT.cancelled, color: WIDGET_COLORS.DANGER };
  }
  if (train.delay > 0) {
    return { text: `+${train.delay} min`, color: WIDGET_COLORS.WARNING };
  }
  return { text: TEXT.onTime, color: WIDGET_COLORS.SUCCESS };
}

function stationComponents(station) {
  const components = [
    { type: 'text', variant: 'heading', text: `CP ${station.name}`.slice(0, 40) },
  ];
  const next = station.trains.find((train) => !train.cancelled);
  if (next) {
    components.push(
      { type: 'value', label: TEXT.nextTrain, icon: 'clock', value: next.minutes, unit: 'min' },
      {
        type: 'value',
        label: TEXT.delay,
        icon: 'alert-triangle',
        value: next.delay,
        unit: 'min',
        color: next.delay > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
      },
    );
  }
  if (station.trains.length > 0) {
    components.push({
      type: 'card-list',
      display: 'list',
      items: station.trains.slice(0, MAX_TRAINS).map((train) => ({
        title: `${train.scheduledTime} → ${train.destination}`.slice(0, 60),
        subtitle: `${train.service} ${train.trainNumber}`,
        badge: trainBadge(train),
      })),
    });
  } else {
    components.push({
      type: 'text',
      variant: 'caption',
      text: station.error ? TEXT.unavailable : TEXT.noTrain,
    });
  }
  return components;
}

function metroComponent(metro) {
  if (!metro?.lines) {
    return null;
  }
  return {
    type: 'status',
    items: metro.lines.map((line) => ({
      label: { ...findMetroLine(line.key).name },
      icon: 'navigation',
      value: line.disrupted ? TEXT.disrupted : TEXT.ok,
      color: line.disrupted ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
    })),
  };
}

/**
 * Build the widget content from a monitor snapshot.
 * @param {object} snapshot see createMonitor().getSnapshot()
 * @param {string} [stationDevice] external id of the station chosen in the widget settings
 */
export function buildTransportStatusContent(snapshot, stationDevice) {
  const components = [];
  const station =
    snapshot.stations.find((known) => known.device === stationDevice) ?? snapshot.stations[0];
  if (station) {
    components.push(...stationComponents(station));
  }
  const metro = metroComponent(snapshot.metro);
  if (metro) {
    components.push(metro);
  } else if (snapshot.metro?.error && components.filter((c) => c.type === 'text').length < 2) {
    // The content budget allows two texts: the station heading and one caption.
    components.push({ type: 'text', variant: 'caption', text: TEXT.unavailable });
  }
  if (components.length === 0) {
    components.push({ type: 'text', variant: 'body', text: TEXT.empty });
  } else {
    components.push({
      type: 'button',
      label: TEXT.refresh,
      icon: 'refresh-cw',
      style: 'secondary',
      action: { key: ACTIONS.REFRESH },
    });
  }
  return { ttl_seconds: 120, components };
}

/**
 * @param {object} monitor see src/monitor.js
 */
export function createWidgets(monitor) {
  return {
    [TRANSPORT_STATUS_WIDGET]: {
      async get(_gladys, { settings = {} }) {
        logger.debug(`onWidgetGet <- ${TRANSPORT_STATUS_WIDGET}`);
        return buildTransportStatusContent(monitor.getSnapshot(), settings.station);
      },

      async action(_gladys, { actionKey }) {
        logger.info(`onWidgetAction <- ${TRANSPORT_STATUS_WIDGET}.${actionKey}`);
        if (actionKey !== ACTIONS.REFRESH) {
          throw new Error(`Unknown widget action: ${actionKey}`);
        }
        await monitor.refresh();
        return TEXT.refreshed;
      },
    },
  };
}

/** Ask every open dashboard to re-pull the widgets now. */
export function refreshWidgets(gladys) {
  for (const key of WIDGET_KEYS) {
    gladys.requestWidgetRefresh(key);
  }
}
