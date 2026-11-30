# CP / Metro de Lisboa

Lisbon transport in [Gladys Assistant](https://gladysassistant.com): the service status of the four **Metro de Lisboa** lines and the live departures of **CP** trains (delays, cancellations) at the stations you choose, with scene triggers, scene actions and a dashboard widget.

_Transports de Lisbonne dans Gladys : état des lignes du métro et départs des trains CP en temps réel._

Data sources (public, no account): the Metro de Lisboa status endpoint used by its app, and the real-time departures boards of [Infraestruturas de Portugal](https://www.infraestruturasdeportugal.pt/negocios-e-servicos/horarios), which carry the CP trains. Inspired by the Home Assistant integration [ha-metro-lisboa](https://github.com/k0t3n/ha-metro-lisboa).

An external integration built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-cp-metro-de-lisboa/issues).

## Install

From Gladys: **Integrations** → external integrations store → **CP / Metro de Lisboa** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-cp-metro-de-lisboa · Open in a codespace: https://codespaces.new/prohand/gladys-cp-metro-de-lisboa

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-cp-metro-de-lisboa:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
