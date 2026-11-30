import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  TRANSPORT_STATUS_WIDGET,
  buildTransportStatusContent,
  createWidgets,
} from '../src/widgets.js';
import { parseDepartures } from '../src/cp.js';
import { parseMetroStatus } from '../src/metro.js';
import { BOARD_NOW, boardBody, metroBody } from './helpers/fixtures.js';

const metro = () => ({
  ...parseMetroStatus(metroBody({ azul: 'Atrasos', tipo_msg_az: '1' })),
  updatedAt: BOARD_NOW.toISOString(),
  error: null,
});
const station = (overrides = {}) => ({
  id: '9431039',
  name: 'Lisboa-Oriente',
  device: 'ext:test-integration:cp-station:9431039',
  trains: parseDepartures(boardBody(), BOARD_NOW).trains,
  error: null,
  ...overrides,
});

test('the content shows the next trains and the Metro lines, within the budget', () => {
  const content = buildTransportStatusContent({ metro: metro(), stations: [station()] });
  assert.deepEqual(validateWidgetContent(content), []);
  const types = content.components.map((component) => component.type);
  assert.deepEqual(types, ['text', 'value', 'value', 'card-list', 'status', 'button']);
  const list = content.components.find((component) => component.type === 'card-list');
  assert.equal(list.items.length, 6);
  assert.deepEqual(list.items[0], {
    title: '16:53 → Lisboa-Apolónia',
    subtitle: 'IC 512',
    badge: { text: '+11 min', color: 'warning' },
  });
  assert.equal(list.items[1].badge.text.fr, "À l'heure");
  const status = content.components.find((component) => component.type === 'status');
  assert.equal(status.items[1].label.es, 'Línea azul');
  assert.equal(status.items[1].value.de, 'Gestört');
  assert.equal(status.items[0].color, 'success');
});

test('the station chosen in the widget settings is shown', () => {
  const sintra = station({ id: '9461101', name: 'Sintra', device: 'ext:sintra', trains: [] });
  const content = buildTransportStatusContent(
    { metro: null, stations: [station(), sintra] },
    'ext:sintra',
  );
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].text, 'CP Sintra');
  assert.equal(content.components[1].text.en, 'No train in the time window.');
});

test('failures and an empty configuration have their own texts', () => {
  const failing = buildTransportStatusContent({
    metro: { error: 'HTTP 500' },
    stations: [station({ trains: [], error: 'HTTP 403' })],
  });
  assert.deepEqual(validateWidgetContent(failing), []);
  assert.equal(failing.components[1].text.en, 'Data unavailable for now.');

  const empty = buildTransportStatusContent({ metro: null, stations: [] });
  assert.deepEqual(validateWidgetContent(empty), []);
  assert.deepEqual(
    empty.components.map((component) => component.type),
    ['text'],
  );
  assert.ok(empty.components[0].text.fr.includes('gare CP'));
});

test('a cancelled train has a red badge', () => {
  const trains = parseDepartures(boardBody(), BOARD_NOW).trains;
  trains[0].cancelled = true;
  const content = buildTransportStatusContent({ metro: null, stations: [station({ trains })] });
  const list = content.components.find((component) => component.type === 'card-list');
  assert.deepEqual(list.items[0].badge, {
    text: { en: 'Cancelled', fr: 'Supprimé', de: 'Ausgefallen', es: 'Suprimido' },
    color: 'danger',
  });
});

test('the widget is served by the fake Gladys and its button refreshes', async () => {
  const gladys = createFakeGladys();
  let refreshes = 0;
  const monitor = {
    getSnapshot: () => ({ metro: metro(), stations: [station()] }),
    refresh: async () => {
      refreshes += 1;
    },
  };
  const widget = createWidgets(monitor)[TRANSPORT_STATUS_WIDGET];
  gladys.onWidgetGet(TRANSPORT_STATUS_WIDGET, (request) => widget.get(gladys, request));
  gladys.onWidgetAction(TRANSPORT_STATUS_WIDGET, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings }),
  );
  const got = await gladys.fake.widgetGet(TRANSPORT_STATUS_WIDGET, { settings: {} });
  assert.equal(got.success, true);
  assert.equal(got.data.content.components.length, 6);

  const tapped = await gladys.fake.widgetAction(TRANSPORT_STATUS_WIDGET, 'refresh', {}, {});
  assert.equal(tapped.success, true);
  assert.equal(refreshes, 1);
  const unknown = await gladys.fake.widgetAction(TRANSPORT_STATUS_WIDGET, 'nope', {}, {});
  assert.equal(unknown.success, false);
});
