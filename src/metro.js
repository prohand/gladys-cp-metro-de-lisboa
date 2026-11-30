// -----------------------------------------------------------------------------
// Metro de Lisboa driver: service status of the four lines.
//
// Same public endpoint as the Metro de Lisboa app and the Home Assistant
// integration: no account, no key. Its answer:
//   { "codigo": "200", "resposta": { "amarela": " Ok", ..., "tipo_msg_am": "0", ... } }
// A line runs normally when its text is "Ok" AND its message type is "0";
// otherwise the text is the operator's message (in Portuguese).
// -----------------------------------------------------------------------------

import { getJson, ServiceError } from './http.js';

export const METRO_STATUS_URL = 'https://app.metrolisboa.pt/status/getLinhas.php';

const SERVICE = 'Metro de Lisboa';

// `key` is used in the feature external ids and the scene fields: never rename.
export const METRO_LINES = [
  {
    key: 'amarela',
    messageKey: 'tipo_msg_am',
    color: 'yellow',
    name: { en: 'Yellow line', fr: 'Ligne jaune', de: 'Gelbe Linie', es: 'Línea amarilla' },
    pt: 'Linha Amarela',
  },
  {
    key: 'azul',
    messageKey: 'tipo_msg_az',
    color: 'blue',
    name: { en: 'Blue line', fr: 'Ligne bleue', de: 'Blaue Linie', es: 'Línea azul' },
    pt: 'Linha Azul',
  },
  {
    key: 'verde',
    messageKey: 'tipo_msg_vd',
    color: 'green',
    name: { en: 'Green line', fr: 'Ligne verte', de: 'Grüne Linie', es: 'Línea verde' },
    pt: 'Linha Verde',
  },
  {
    key: 'vermelha',
    messageKey: 'tipo_msg_vm',
    color: 'red',
    name: { en: 'Red line', fr: 'Ligne rouge', de: 'Rote Linie', es: 'Línea roja' },
    pt: 'Linha Vermelha',
  },
];

export const METRO_LINE_KEYS = METRO_LINES.map((line) => line.key);

export function findMetroLine(key) {
  return METRO_LINES.find((line) => line.key === key);
}

/**
 * Parse the status answer.
 * @returns {{ lines: Array<{ key: string, disrupted: boolean, status: string, messageType: string }> }}
 */
export function parseMetroStatus(body) {
  if (String(body?.codigo) !== '200' || typeof body.resposta !== 'object' || !body.resposta) {
    throw new ServiceError(SERVICE, `unexpected answer (code ${body?.codigo ?? 'none'})`);
  }
  const answer = body.resposta;
  return {
    lines: METRO_LINES.map((line) => {
      const status = String(answer[line.key] ?? '').trim();
      const messageType = String(answer[line.messageKey] ?? '0').trim();
      return {
        key: line.key,
        disrupted: !(status.toLowerCase() === 'ok' && messageType === '0'),
        status,
        messageType,
      };
    }),
  };
}

export async function fetchMetroStatus() {
  return parseMetroStatus(await getJson(SERVICE, METRO_STATUS_URL));
}
