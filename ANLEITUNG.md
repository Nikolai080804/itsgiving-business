# This could've been a meme

Chrome-Erweiterung, die im Videocall Business-Memes über dein Bild legt. Auslöser sind Gesten und gesprochene Sätze.

## Neu laden (nach jeder Änderung von Claude)

In `chrome://extensions` bei der Erweiterung auf das Neu-laden-Symbol klicken und offene Meet-Tabs neu laden. Deine Einstellungen und eigenen Memes bleiben.

## Einrichten auf einem neuen Rechner

1. In Chrome `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** anklicken und diesen Ordner wählen: `~/Projects/itsgiving-business/extension/dist`
3. Es öffnet sich eine Startseite. Dort Kamera erlauben und einmal **Learn my face** machen: sieben Sekunden neutral schauen.
4. Über das Puzzle-Symbol in der Leiste „This could've been a meme“ anpinnen.

## Gesten

Halte die Geste etwa eine halbe Sekunde. Bevor dieselbe noch einmal zündet, musst du sie lösen.

| Geste | Es erscheint | So klappt sie am besten |
|---|---|---|
| Daumen hoch | Mr. Bean | Faust schließen, Daumen klar nach oben |
| Beide Daumen hoch | Stonks | |
| Daumen runter | Not Stonks | |
| Fingerpistolen mit beiden Händen | Michael Scott | Daumen abspreizen, in die Kamera oder zur Seite zielen. Eine Hand allein zählt nicht |
| Klatschen | Leo klatscht | Vor der Brust, drei- bis viermal |
| Glas oder Tasse neben dem Gesicht, dabei lachen | Leo lacht | Das Glas neben die Wange, nicht an den Mund |
| Mit einem Finger auf den Bildschirm oder zur Seite zeigen | Leo zeigt auf den Fernseher | Hand auf Brusthöhe oder höher, vom Körper weg |
| Faust auf die Brust | Wolf of Wall Street, „rookie numbers“ | Aufs Brustbein, nicht vor den Bauch. Halten reicht, trommeln geht auch |
| Zur Seite schielen | Monkey Puppet | Kopf stillhalten, nur die Augen bewegen, eine Sekunde |
| Beide Hände auf den Kopf | This Is Fine | |
| T aus zwei Händen | Was dieses Meeting kostet | |
| Beide Arme hoch | Party: Disco, Bulle und Bär tanzen neben dir | |

Herz, Unterarme zum X, Handflächen aneinander, Facepalm, Schulterzucken, Zeigefinger hoch, flache Hand, Victory-Zeichen und offener Mund werden auch erkannt. Sie sind frei für deine eigenen Memes.

### Gesten-Check

Im Studio unter **Stage** auf **Check my gestures**. Er fragt jede Geste einmal ab und sagt dir, welche deine Kamera erwischt. Am Ende kannst du mit **Save report** eine Datei speichern. Schick sie Claude, wenn eine Geste hakt: Darin stehen die Positionen von Händen, Körper und Gesicht als Zahlen, kein Bild und kein Ton.

## Sprache

Sag einen englischen Satz und mach eine Pause. Erst dann passiert etwas.

| Du sagst | Es passiert |
|---|---|
| „Buy high, sell low“ | Regenbogen um deinen Kopf |
| „What would Gordon Gekko say?“ | Dein Bild wird zum Filmbild, das Zitat steht als Untertitel darunter |
| „Give me a movie quote“ | dasselbe mit einer zufälligen Figur |
| „What does this meeting cost?“ | Kostenanzeige. Personen und Stundensatz stellst du unter **Settings** ein, vorgegeben sind 6 Leute zu 85 € |
| „Let's celebrate“ | Party |
| „Stonks“, „this is fine“, „rookie numbers“ | das jeweilige Meme |

Die anderen Sätze stehen im Studio unter **Memes** bei jedem Meme. Hinterlegt sind 22 Figuren mit 26 Zitaten, darunter Michael Scott, Jordan Belfort, Jerry Maguire, der Pate, der Joker und Darth Vader. Die Liste steht unter **Quotes**, dort schaltest du Figuren auch einzeln ab.

Damit nichts mitten im normalen Gespräch aufpoppt, zählt ein kurzer Satz wie „this is fine“ nur, wenn er fast allein steht. „For the budget this is fine as long as we stay below ten percent“ löst nichts aus. Ab vier Wörtern darf davor beliebig viel kommen: „My strategy is simple: buy high, sell low“ klappt. Danach muss immer eine Pause sein.

Vornamen und Filmtitel zählen nur in genau dieser Frage: „What would Harvey say?“ oder „What do they say in Wall Street?“. Sprichst du über eine Kollegin („What did Hannah say about the contract?“), bleibt alles ruhig. Mit vollem Namen geht es auch in anderen Sätzen, etwa „Let's ask Gordon Gekko“.

Die Erkennung läuft auf deinem Rechner. Beim ersten Mal lädt Chrome dafür ein Sprachpaket. Chrome erlaubt das nur direkt nach einem Klick auf der Seite, deshalb steht im Popup dann „Click once anywhere in the call“.

Zugehört wird nur, solange der Mikrofon-Knopf der Seite anzeigt, dass du offen bist. Bist du stumm, hört auch die Erweiterung nichts. Diesen Knopf kann sie in Google Meet und Teams lesen. Auf allen anderen Seiten bleibt die Sprache deshalb aus, Gesten und Klicks gehen dort trotzdem.

## Schalter

Alles steht im Popup, das sich beim Klick auf das Symbol öffnet.

| Schalter | Was er tut | Anfangs |
|---|---|---|
| Hauptschalter | alles an oder aus. Aus heißt: Dein Bild geht unverändert durch, niemand hört zu | an |
| Gestures and faces | Memes durch Gesten und Mimik | an |
| Speech | Filmzitate und Memes durch gesprochene Sätze | aus |
| Sounds | Geräusche für alle im Call, mit Lautstärkeregler. Vor dem Beitreten einschalten, sonst den Tab neu laden und neu beitreten | aus |

Darunter liegen alle Memes als Kacheln, mit ihrer Geste dabei. Ein Klick zeigt das Meme sofort. Dafür muss die Kamera im Call an sein und der Call-Tab vorne liegen.

Tasten am Mac: `Option+Shift+M` alles an oder aus, `Option+Shift+V` Sprache, `Option+Shift+R` zufälliges Meme, `Option+Shift+X` wegräumen, was gerade zu sehen ist.

## Eigene Memes und Sounds

Im Studio unter **Memes** oder **Sounds** die Datei ins Fenster ziehen. Bilder und GIFs gehen, dazu Geste, gesprochene Sätze, Bildtext und Sound. Sounds schneidest du vor dem Speichern auf höchstens zehn Sekunden zu. Alles bleibt in deinem Chrome-Profil und ist weg, wenn du die Erweiterung entfernst. Unter **Settings** sicherst du es mit **Export** als Datei und liest es mit **Import** wieder ein.

## Was getestet ist und was nicht

Einen echten Call habe ich nicht geführt. Geprüft ist die Erweiterung in einem nachgebauten Meet mit zwei Teilnehmern: Meme beim Gegenüber, Spiegelbild, Stummschalten, Sounds, Kamera aus und an, Hintergrund-Effekt.

Die Gesten habe ich mit fremden Fotos und Videos gemessen, bei normaler Empfindlichkeit:

| Geste | Erkannt |
|---|---|
| Daumen hoch | 9 von 9 |
| Beide Daumen hoch | 5 von 6 |
| Daumen runter | 7 von 8 |
| Fingerpistolen | 4 von 6 |
| Beide Arme hoch | 5 von 5 Fotos, 3 von 3 Videos |
| Hände auf den Kopf | 6 von 9 |
| Klatschen | 2 von 3 Videos |
| Lachen mit Glas | 8 von 10, die Hand mit dem Glas dafür am Rechner neben ein lachendes Gesicht gesetzt |
| Zeigen, Faust auf die Brust, T-Zeichen, Schielen | keine oder kaum passende Aufnahmen, nur mit berechneten Händen und Gesichtern geprüft |

Deine vier Bilder (Michael Scott, Mr. Bean, zweimal Leo) habe ich auch als Testpose genommen: Fingerpistolen, Daumen und Glas zünden schon als Standbild. Klatschen braucht Bewegung.

Fehlauslöser: keiner in rund 6 Minuten aus deinen eigenen Reels. In 13,5 Minuten Webcam-Aufnahmen von fremden Leuten kam ein Meme, und da zeigte der Mann wirklich zur Seite. Drei falsche Auslöser aus dem ersten Durchgang sind behoben, gemessen an denselben Aufnahmen. Mit der Empfindlichkeit **lively** kommt eher mal eins zu viel.

Sprache: drei Computerstimmen, 210 Bitten und Sätze, 209 verstanden. Nicht verstanden wurde „What would Tuld say?“. 30 normale Meeting-Sätze lösten nichts aus. Mit deiner eigenen Stimme ist es ungetestet.

Der erste echte Call sollte deshalb mit jemandem sein, dem ein Fehler nichts ausmacht. Frag dabei nach:

1. Sieht die andere Person das Meme, und ist der Text für sie richtig herum?
2. Hintergrund-Unschärfe an: Bleibt das Meme scharf und vor dir?
3. Speech an, Gekko-Satz sagen. Danach stumm schalten und noch einmal: Jetzt darf nichts kommen.
4. Sounds an, Call neu betreten: Hört die andere Person das Geräusch? Falls nicht, in Meet unter Einstellungen, Audio die Geräuschunterdrückung ausschalten. Sie filtert alles, was keine Stimme ist.

Teams im Browser, Zoom im Browser, Discord, Whereby, Jitsi und Webex sind eingetragen, aber ungetestet.

## Zoom und Teams als App

In Desktop-Apps kommt keine Chrome-Erweiterung hinein. Dafür gibt es `desktop/start.command` (Doppelklick): das Originalprogramm mit unseren Bildern. Es braucht OBS für die virtuelle Kamera, die du dann in Zoom auswählst. Dort gelten die Gesten des Originals, Sprache und Sounds gibt es nicht.

## Updates vom Original

`scripts/sync-upstream.sh --check` zeigt, was es Neues gibt, ohne `--check` wird es übernommen. Das Skript meldet auch, wenn sich dort die Gestenlogik geändert hat. Die steckt bei uns in einer eigenen Fassung und muss dann von Hand nachgezogen werden, das macht Claude.

## Bildrechte

Die Meme-Bilder sind Filmbilder, Stockfotos und Zeichnungen, die jemandem gehören. Sie liegen nur auf diesem Rechner in `local/` und kommen beim Bauen dazu. Im öffentlichen Repo landen sie nicht. `npm run zip` im Ordner `extension` baut eine Fassung zum Weitergeben ohne diese Bilder.
