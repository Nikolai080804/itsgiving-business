# Version 2: weniger Memes, dafür sitzen sie

Rückmeldung von Nikolai am 22.12.2026 nach eigenem Test. Sein Urteil: zu viele Memes, Politiker-Zitate zu deutsch und unbekannt, Gesten nur teilweise erkannt. Gut fand er die Kostenanzeige per T-Zeichen.

## Was bleibt, was kommt, was geht

| Auslöser | Es erscheint | Herkunft |
|---|---|---|
| Daumen hoch | Mr. Bean | Bild von Nikolai |
| Beide Daumen hoch | Stonks | bleibt, neue Geste |
| Daumen runter | Not Stonks | bleibt |
| Doppelte Fingerpistole | Michael Scott | Bild von Nikolai |
| Klatschen | Leo klatscht (Wolf of Wall Street) | Bild von Nikolai |
| Glas oder Tasse neben dem Gesicht, lachen | Leo lacht (Django) | Bild von Nikolai |
| Zur Seite schielen | Monkey Puppet | bleibt |
| Faust auf die Brust | McConaughey, rookie numbers | bleibt, auch ohne Trommeln |
| Beide Hände auf den Kopf | This Is Fine | bleibt, neue Geste |
| Mit dem Finger auf den Bildschirm zeigen | Leo zeigt auf den Fernseher | bleibt, neue Geste |
| T-Zeichen | Was dieser Call kostet | bleibt |
| Beide Arme hoch oder „let's celebrate“ | Party: Disco, Bulle und Bär tanzen, Geldscheine | neu |
| „Buy high, sell low“ oder ein Klick, keine Geste | Regenbogen um den Kopf mit BUY HIGH, SELL LOW | neu |
| „What would Gordon Gekko say?“ oder „movie quote“ | Dein Bild wird zum Filmbild mit Untertitel | neu, ersetzt die Zitatkarte |

Es gehen: 22 Memes, Geldregen als eigener Effekt, I'm out, Breaking News, Luft-Diagramm, BCG-Matrix, Bingo, alle Politiker und Unternehmer mit ihren Porträts. Der Code dazu wird gelöscht, nicht abgeschaltet. Im Git-Verlauf bleibt er.

## Warum Gesten hakten

1. Der Leser gab in jedem Bild die erste passende von 32 Gesten zurück, auch wenn kein Meme daran hing. Ein Zeigefinger, der kurz wie „Stop“ aussah, blockierte alles andere. Neu: Nur Gesten, an denen etwas hängt, treten gegeneinander an.
2. Finger, die zur Kamera zeigen, sehen im flachen Bild eingeklappt aus. Neu: die räumlichen Handpunkte von MediaPipe.
3. Niemand konnte sehen, woran es lag. Neu: „Gesture check“ im Studio. Geht jede Geste einmal durch, zeigt ja oder nein und speichert auf Wunsch einen Testbericht, nur Zahlen, kein Bild. Den kann `test/bench` direkt lesen.

## Name

„This could've been a meme“, nach „this meeting could've been an email“. Ordner und Repo heißen vorerst weiter `itsgiving-business`: Chrome leitet die Kennung der Erweiterung aus dem Ordnerpfad ab, ein Umzug würde Nikolais Einstellungen löschen.

## Grenzen

- Keine Filmbilder im öffentlichen Repo, wie bisher (`local/`).
- Zitate nur mit geöffneter Quelle.
- Tests hören nie auf das echte Mikrofon.
- Party: Die Silhouetten hinter dem Menschen sind einfarbig und klar als Effekt erkennbar, der Mensch selbst wird nicht verändert.
