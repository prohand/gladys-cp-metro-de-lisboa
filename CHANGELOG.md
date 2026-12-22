# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the CP / Metro de Lisboa integration, created from the Gladys JavaScript template.
- Metro de Lisboa device: service status of the yellow, blue, green and red lines (disruption flag and operator message), read from the public Metro status endpoint.
- CP station devices (up to 5 stations, by name or station id): minutes before the next train, its delay and a one-line summary, from the live departures boards of Infraestruturas de Portugal.
- Scene triggers: Metro line disrupted, Metro line back to normal, train delayed (configurable threshold) and train cancelled.
- Scene actions: get a Metro line status, get the next CP train (optionally towards a destination).
- "Lisbon transport" dashboard widget: next trains of a station, status of the four Metro lines and a refresh button.
- Configuration actions: test the connection, search a CP station.
- Manifest texts and documentation in English, French, German and Spanish; integration cover image.

### Changed

- Checked the `@gladysassistant/integration-sdk` version: `0.16.1` is the latest release, no upgrade needed.

### Removed

- The template examples (demo devices, Open-Meteo weather driver, demo scene trigger, scene action and widget).

[Unreleased]: https://github.com/prohand/gladys-cp-metro-de-lisboa/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-cp-metro-de-lisboa/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-cp-metro-de-lisboa/releases/tag/v1.1.0
