# CP / Metro de Lisboa

Follow Lisbon public transport in Gladys: the service status of the four **Metro de Lisboa** lines and the live departures of **CP** (Comboios de Portugal) trains at the stations you choose, with their delays and cancellations.

No account and no API key: the integration reads the public status of the Metro and the real-time departures boards published by Infraestruturas de Portugal (IP), the rail network manager, which carry the CP trains. It needs Internet access.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **CP / Metro de Lisboa** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **Follow the Metro de Lisboa**: creates the _Metro de Lisboa_ device (enabled by default).
- **CP stations**: the stations to follow, separated by commas (5 at most), as names (`Lisboa-Oriente, Sintra`) or 7-digit station ids (`9431039`). Not sure of the spelling? Use the **Search a CP station** button: it lists the matching stations with their ids.
- **Departures window**: how far ahead the boards look (120 minutes by default).
- **Delay alert from**: a train late by at least this many minutes fires the _Train delayed_ scene trigger (5 minutes by default).
- **Refresh interval**: how often the data is read, in seconds (120 by default, 60 minimum).

Save, then use **Test the connection**: it tells, for the Metro and for each station, whether the service answers. The devices then show up in the **Discovery** tab: add them.

## Devices

- **Metro de Lisboa**: for each line (yellow, blue, green, red), a _disruption_ value (0 = normal service, 1 = disrupted) and a _status_ text (the operator's message, in Portuguese), e.g. _Blue line – disruption_.
- **CP _station_** (one per station): _Next train in_ (minutes before the next train leaves, delay included), _Next train delay_ (minutes) and _Next train_ (e.g. `16:53 IC 512 → Lisboa-Apolónia (+11 min)`). A cancelled train is never the "next train"; with no train in the window, the text shows `—`.

## Scenes and dashboards

**Scene triggers**

- **Metro line disrupted** / **Metro line back to normal**: filter on the lines; variables: line, line name, operator message.
- **Train delayed**: a train calling at a followed station is late by at least the configured delay (once per train); filter on the station; variables: station, train number, service, destination, scheduled time, delay.
- **Train cancelled**: a train expected at a followed station is cancelled (once per train); same filter and variables, without the delay.

**Scene actions**

- **Get a Metro line status**: outputs _disrupted_ (yes/no) and the operator message — e.g. send yourself a message before leaving if the blue line is disrupted.
- **Get the next CP train**: for a station, optionally towards a destination (`Sintra`); outputs train found, number, service, destination, scheduled time, minutes before departure, delay, number of cancelled trains and a ready-to-send summary.

**Dashboard widget**

**Lisbon transport** shows the next trains of a station (chosen in the widget settings, the first one otherwise) with their delays, the status of the four Metro lines and a **Refresh** button.

## Good to know

- The data comes from the operators' public websites, without any guarantee: an unannounced change on their side can interrupt it until the integration is updated.
- The IP website may refuse requests coming from some networks: the connection test then shows `HTTP 403` for the stations. The Metro keeps working.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-cp-metro-de-lisboa/issues).
