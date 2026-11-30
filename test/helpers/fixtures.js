// Shared test data: real answers of the services, captured once, so no test
// ever touches the network.
import { readFileSync } from 'node:fs';

// Departures board of Lisboa-Oriente, 30 November 2026 around 16:50 (UTC = Lisbon in winter).
export const BOARD_NOW = new Date('2026-11-30T16:50:00Z');

export function boardBody() {
  return JSON.parse(
    readFileSync(new URL('../fixtures/ip-departures.json', import.meta.url), 'utf8'),
  );
}

export function metroBody(overrides = {}) {
  return {
    resposta: {
      amarela: ' Ok',
      azul: ' Ok',
      verde: ' Ok',
      vermelha: ' Ok',
      tipo_msg_am: '0',
      tipo_msg_az: '0',
      tipo_msg_vd: '0',
      tipo_msg_vm: '0',
      ...overrides,
    },
    codigo: '200',
  };
}

/** A fetch answer as the mocked `globalThis.fetch` resolves it. */
export function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}
