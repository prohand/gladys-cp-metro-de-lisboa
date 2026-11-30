# CP / Metro de Lisboa

Verfolgen Sie den Nahverkehr von Lissabon in Gladys: den Betriebsstatus der vier Linien der **Metro de Lisboa** und die Echtzeit-Abfahrten der **CP**-Züge (Comboios de Portugal) an den Bahnhöfen Ihrer Wahl, mit Verspätungen und Ausfällen.

Kein Konto und kein API-Schlüssel: Die Integration liest den öffentlichen Status der Metro und die Echtzeit-Abfahrtstafeln von Infraestruturas de Portugal (IP), dem Betreiber des Schienennetzes, auf denen die CP-Züge stehen. Sie benötigt Internetzugang.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **CP / Metro de Lisboa** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

- **Metro de Lisboa verfolgen**: erstellt das Gerät _Metro de Lisboa_ (standardmäßig aktiviert).
- **CP-Bahnhöfe**: die zu verfolgenden Bahnhöfe, durch Kommas getrennt (höchstens 5), als Namen (`Lisboa-Oriente, Sintra`) oder 7-stellige Bahnhofs-IDs (`9431039`). Unsicher bei der Schreibweise? Die Schaltfläche **CP-Bahnhof suchen** listet die passenden Bahnhöfe mit ihrer ID auf.
- **Abfahrtsfenster**: wie weit die Tafeln vorausschauen (standardmäßig 120 Minuten).
- **Verspätungsalarm ab**: Ein Zug mit mindestens so vielen Minuten Verspätung löst den Szenen-Auslöser _Zug verspätet_ aus (standardmäßig 5 Minuten).
- **Aktualisierungsintervall**: wie oft die Daten gelesen werden, in Sekunden (standardmäßig 120, mindestens 60).

Speichern Sie und nutzen Sie dann **Verbindung testen**: Es zeigt für die Metro und jeden Bahnhof, ob der Dienst antwortet. Die Geräte erscheinen anschließend im Reiter **Erkennung**: Fügen Sie sie hinzu.

## Geräte

- **Metro de Lisboa**: pro Linie (gelb, blau, grün, rot) ein Wert _disruption_ (0 = Normalbetrieb, 1 = gestört) und ein Text _status_ (die Meldung des Betreibers, auf Portugiesisch), z. B. _Blue line – disruption_.
- **CP _Bahnhof_** (einer pro Bahnhof): _Next train in_ (Minuten bis zur Abfahrt des nächsten Zuges, Verspätung inbegriffen), _Next train delay_ (Verspätung in Minuten) und _Next train_ (z. B. `16:53 IC 512 → Lisboa-Apolónia (+11 min)`). Ein ausgefallener Zug ist nie der „nächste Zug“; ohne Zug im Zeitfenster zeigt der Text `—`.

## Szenen und Dashboards

**Szenen-Auslöser**

- **Metrolinie gestört** / **Metrolinie wieder normal**: Filter nach Linien; Variablen: Linie, Linienname, Meldung des Betreibers.
- **Zug verspätet**: Ein Zug an einem verfolgten Bahnhof hat mindestens die eingestellte Verspätung (einmal pro Zug); Filter nach Bahnhof; Variablen: Bahnhof, Zugnummer, Zugart, Ziel, planmäßige Zeit, Verspätung.
- **Zug ausgefallen**: Ein an einem verfolgten Bahnhof erwarteter Zug fällt aus (einmal pro Zug); gleicher Filter und gleiche Variablen, ohne Verspätung.

**Szenen-Aktionen**

- **Status einer Metrolinie abrufen**: Ausgaben _gestört_ (ja/nein) und Meldung des Betreibers — z. B. sich vor dem Losgehen eine Nachricht schicken, wenn die blaue Linie gestört ist.
- **Nächsten CP-Zug abrufen**: für einen Bahnhof, optional Richtung eines Ziels (`Sintra`); Ausgaben Zug gefunden, Nummer, Zugart, Ziel, planmäßige Zeit, Minuten bis zur Abfahrt, Verspätung, Anzahl ausgefallener Züge und eine versandfertige Zusammenfassung.

**Dashboard-Widget**

**Verkehr in Lissabon** zeigt die nächsten Züge eines Bahnhofs (in den Widget-Einstellungen gewählt, sonst der erste) mit ihren Verspätungen, den Status der vier Metrolinien und eine Schaltfläche **Aktualisieren**.

## Gut zu wissen

- Die Daten stammen von den öffentlichen Websites der Betreiber, ohne Gewähr: Eine unangekündigte Änderung auf ihrer Seite kann sie bis zu einem Update der Integration unterbrechen.
- Die IP-Website kann Anfragen aus manchen Netzen ablehnen: Der Verbindungstest zeigt dann `HTTP 403` für die Bahnhöfe. Die Metro funktioniert weiter.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-cp-metro-de-lisboa/issues).
