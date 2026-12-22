# Anleitung

Chrome-Erweiterung, die im Videocall Business-Memes über dein Bild legt. Auslöser sind Gesten, Gesichtsausdrücke und gesprochene Sätze.

## Einrichten (einmal, etwa zwei Minuten)

1. In Chrome `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** anklicken und diesen Ordner wählen: `~/Projects/itsgiving-business/extension/dist`
3. Es öffnet sich eine Startseite. Dort Kamera erlauben und einmal **Learn my face** machen: ein paar Sekunden neutral schauen, danach misst die Erweiterung deine Mimik an deinem eigenen Ruhegesicht.
4. Über das Puzzle-Symbol in der Leiste „it's giving business“ anpinnen.
5. Tabs mit Meet, die schon offen waren, einmal neu laden.

Üben geht ohne Call: Im Popup auf **Open studio**, dann **Stage**. Dort siehst du dich im Kamerabild, bekommst die Liste der Gesten, kannst jedes Meme einzeln anzeigen (**Show a meme**) und einen Clip aufnehmen, auch in 9:16.

Wenn Claude etwas geändert und neu gebaut hat: in `chrome://extensions` bei der Erweiterung auf das Neu-laden-Symbol klicken und offene Meet-Tabs neu laden.

## Schalter

Alles steht im Popup, das sich beim Klick auf das Symbol öffnet.

| Schalter | Was er tut | Anfangs |
|---|---|---|
| Hauptschalter | alles an oder aus. Aus heißt: Dein Bild geht unverändert durch, niemand hört zu | an |
| Gestures and faces | Memes durch Gesten und Mimik | an |
| Speech | Zitate und Memes durch gesprochene Sätze | aus |
| Sounds | Geräusche für alle im Call, mit Lautstärkeregler. Vor dem Beitreten einschalten, sonst den Tab neu laden und neu beitreten | aus |
| Buzzword bingo | Karte in der Ecke, die Phrasen abhakt. Braucht Speech | aus |

Unter den Schaltern liegen alle Memes als Kacheln. Ein Klick zeigt das Meme sofort, ganz ohne Geste. Dafür muss die Kamera im Call an sein und der Call-Tab vorne liegen.

Tasten am Mac: `Option+Shift+M` alles an oder aus, `Option+Shift+V` Sprache, `Option+Shift+R` zufälliges Meme, `Option+Shift+X` wegräumen, was gerade zu sehen ist. Am Symbol steht „off“, wenn alles aus ist, und „mic“, solange Speech an ist.

## Gesten

Eine Geste muss kurz gehalten werden, meistens eine gute halbe Sekunde. Bevor dieselbe noch einmal zündet, musst du sie lösen.

| Geste | Meme |
|---|---|
| Daumen hoch | Stonks |
| Daumen runter | Not Stonks |
| Beide Hände auf den Kopf | Panik |
| Hand über die Augen | Picard Facepalm |
| Fingerpistole zur Seite | Always Has Been |
| Merkel-Raute | Merkel |
| Zeigefinger an die Schläfe | Roll Safe |
| Daumen und kleiner Finger am Ohr | He bought? Dump it |
| Unterarme zum X | SpongeBob „imma head out“ oder Stempel „I'm out“ |
| Schulterzucken, Handflächen offen | Travolta |
| Kinn zwischen Daumen und Zeigefinger | Math Lady |
| Daumen an den Fingerspitzen reiben | Money Printer oder Geldregen |
| Flache Hand zur Kamera | Drake |
| Zeigefinger hoch neben dem Kopf | Leo zeigt auf den Fernseher |
| Handflächen aneinander | Epic Handshake |
| Victory-Zeichen | The Office „same picture“ |
| Erhobene Faust | Shut up and take my money |
| Zweimal auf die Brust klopfen | Wolf of Wall Street |
| Hände hinter den Kopf, zurücklehnen | Lumbergh |
| Hand vor den Mund | Michael Scott „No God please no“ |
| Beide Hände offen neben dem Kopf | Absolute Cinema |
| T aus zwei Händen | Was dieses Meeting kostet |
| Mund weit auf | Pikachu |
| Augen zusammenkneifen, Kopf leicht gedreht | Futurama Fry |
| Zur Seite schielen | Monkey Puppet |
| Eingefrorenes Lächeln | Hide the Pain Harold |
| Augen drei Sekunden zu | This Is Fine |
| Aus dem Bild gehen | Homer im Busch |

Herz, Zeigefinger auf den Lippen, Nase zuhalten und Naserümpfen werden auch erkannt. Sie sind frei für deine eigenen Memes.

## Sprache

Sag einen englischen Satz und mach eine Pause. Erst dann erscheint das Zitat.

- „What would Christian Lindner say right now?“
- „As Angela Merkel once said“
- „Give me a Warren Buffett quote“

Sag am besten Vor- und Nachnamen. Der Nachname allein klappt oft, aber „Lindner“ versteht Chrome gern als „Linda“, dann kommt nichts. Bei Helmut Schmidt ist der Vorname Pflicht, weil so viele Leute Schmidt heißen.

Hinterlegt sind 26 Personen mit 43 Zitaten, jedes mit geprüfter Quelle. Übersetzte Zitate sind im Bild als Übersetzung gekennzeichnet. Die Liste steht im Studio unter **Quotes**.

Diese Sätze lösen etwas anderes aus:

| Du sagst | Es passiert |
|---|---|
| „Breaking news“ und dann einen Satz | Dein Satz läuft als Schlagzeile unten durch |
| „What does this meeting cost?“ | Zähler mit den laufenden Kosten. Personen und Stundensatz stellst du unter **Settings** ein, vorgegeben sind 6 Leute zu 85 € |
| „Let me draw you a chart“ | Du malst mit dem Zeigefinger ein Diagramm in die Luft |
| „BCG matrix“ | Matrix, dein Kopf bestimmt das Feld |
| „Make it rain“ | Geldregen |
| „This is fine“, „stonks“, „always has been“ | das jeweilige Meme |

Damit nichts mitten im normalen Gespräch aufpoppt, zählt so eine Phrase nur, wenn sie fast allein steht. „For the budget this is fine as long as we stay below ten percent“ löst nichts aus.

Die Erkennung läuft auf deinem Rechner. Beim ersten Mal lädt Chrome dafür ein Sprachpaket (gemessen: rund 220 MB, 26 Sekunden). Chrome erlaubt das nur direkt nach einem Klick auf der Seite, deshalb steht im Popup dann „Click once anywhere in the call“. Diesen einen Klick braucht es je Dienst, also einmal für Meet und einmal für Teams.

Zugehört wird nur, solange der Mikrofon-Knopf der Seite anzeigt, dass du offen bist. Bist du stumm, hört auch die Erweiterung nichts. Diesen Knopf kann sie in Google Meet und Teams lesen. Auf allen anderen Seiten bleibt die Sprache deshalb aus, Gesten und Klicks gehen dort trotzdem.

## Eigene Memes und Sounds

Im Studio unter **Memes** oder **Sounds** die Datei ins Fenster ziehen. Bilder und GIFs gehen, dazu Geste, gesprochene Sätze, Bildtext und Sound. Sounds schneidest du vor dem Speichern auf höchstens zehn Sekunden zu. Alles bleibt in deinem Chrome-Profil und ist weg, wenn du die Erweiterung entfernst. Unter **Settings** sicherst du es mit **Export** als Datei und liest es mit **Import** wieder ein.

## Der erste echte Call

Getestet ist alles gegen eine nachgebaute Meet-Seite. Die Spracherkennung lief mit drei Computerstimmen und der Tonspur eines deiner Reels, die Gesten mit drei deiner Videos und 115 Fotos. Die Sounds sind nur gemessen, angehört hat sie noch niemand. Einen echten Call mit anderen Leuten habe ich nicht führen können. Mach den ersten deshalb mit jemandem, dem ein Fehler nichts ausmacht, und geh das hier durch:

1. Sieht die andere Person das Meme, und ist der Text für sie richtig herum?
2. Verändern sich die Farben deines Bilds in dem Moment, in dem ein Meme erscheint?
3. Hintergrund-Unschärfe an: Bleibt das Meme scharf und vor dir?
4. Speech an, Lindner-Satz sagen. Danach stumm schalten und noch einmal: Jetzt darf nichts kommen.
5. Sounds an, Call neu betreten: Hört die andere Person das Geräusch? Falls nicht, in Meet unter Einstellungen, Audio die Geräuschunterdrückung ausschalten. Sie filtert alles, was keine Stimme ist.
6. Hauptschalter aus: Ist dein Bild wieder ganz normal?

Teams im Browser, Zoom im Browser, Discord, Whereby, Jitsi und Webex sind eingetragen, aber ungetestet.

## Zoom und Teams als App

In Desktop-Apps kommt keine Chrome-Erweiterung hinein. Dafür gibt es `desktop/start.command` (Doppelklick): das Originalprogramm mit unseren Bildern. Es braucht OBS für die virtuelle Kamera, die du dann in Zoom auswählst. Sprache und Sounds gibt es dort nicht.

## Updates vom Original

`scripts/sync-upstream.sh --check` zeigt, was es Neues gibt, ohne `--check` wird es übernommen. Das Skript meldet auch, wenn sich dort die Gestenlogik geändert hat. Die steckt bei uns in einer eigenen Fassung und muss dann von Hand nachgezogen werden, das macht Claude.

## Bildrechte

Fast alle Memes sind Filmbilder, Stockfotos oder Zeichnungen, die jemandem gehören. Sie liegen nur auf diesem Rechner in `local/` und kommen beim Bauen dazu. Im öffentlichen Repo landen sie nicht. `npm run zip` im Ordner `extension` baut eine Fassung zum Weitergeben ohne diese Bilder.
