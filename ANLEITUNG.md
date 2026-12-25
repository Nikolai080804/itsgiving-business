# Meme Business

Chrome-Erweiterung, die im Videocall Business-Memes in dein Kamerabild legt. Auslöser sind Gesten, oder du klickst ein Meme im Popup an. Bis Version 0.2 hieß sie „This could've been a meme“.

## Neu laden (nach jeder Änderung von Claude)

In `chrome://extensions` bei der Erweiterung auf das Neu-laden-Symbol klicken und offene Meet-Tabs neu laden. Deine Einstellungen und eigenen Memes bleiben.

## Einrichten auf einem neuen Rechner

1. In Chrome `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** anklicken und diesen Ordner wählen: `~/Projects/itsgiving-business/extension/dist`
3. Es öffnet sich eine Startseite. **Start camera** anklicken, Kamera erlauben und den Daumen hochhalten, bis das erste Meme kommt.
4. Wer den Seitenblick (Monkey Puppet) nutzen will, macht dort noch **Learn my face**: sieben Sekunden neutral schauen. Alle anderen Gesten brauchen das nicht.
5. Auf **Next** entscheidest du, ob es Sounds gibt, und pinnst das Symbol an. War schon ein Call-Tab offen, lädst du ihn einmal neu.

## Gesten

Halte die Geste etwa eine halbe Sekunde. Bevor dieselbe noch einmal zündet, musst du sie lösen.

| Geste | Es erscheint | So klappt sie am besten |
|---|---|---|
| Daumen hoch | Mr. Bean | Faust schließen, Daumen klar nach oben |
| Beide Daumen hoch | Stonks | |
| Daumen runter | Not Stonks | |
| Fingerpistolen mit beiden Händen | Michael Scott | Daumen abspreizen, in die Kamera, zur Seite oder nach oben zielen. Eine Hand allein zählt nicht |
| Klatschen | Leo klatscht | Vor der Brust, weiterklatschen, bis es kommt |
| Glas, Tasse oder Flasche neben dem Gesicht, dabei lachen | Leo lacht | Ein echtes Glas oder eine Flasche neben dir hochhalten und lachen, sodass man die Zähne sieht. Ein gespieltes Glas liest er als Zeigen |
| Mit einem Finger auf den Bildschirm oder zur Seite zeigen | Leo zeigt auf den Fernseher | Hand auf Brusthöhe oder höher, vom Körper weg. Schräg nach oben geht auch, solange du nicht redest. Nicht so nah an die Kamera, dass die Hand aus dem Bild ragt |
| Faust auf die Brust | Wolf of Wall Street, „rookie numbers“ | So hoch, dass die Kamera die Finger sieht, das Handgelenk darf abgeschnitten sein. Halten reicht, trommeln geht auch |
| Zur Seite schielen | Monkey Puppet | Kopf fast still, die Augen ganz zur Seite, eine Sekunde |
| Beide Hände auf den Kopf | This Is Fine | Hände auf die Haare legen, Ellenbogen weit raus. Sind die Hände nur in der Nähe des Kopfes, zählt es als „Arme hoch“ |
| T aus zwei Händen | Was dieses Meeting kostet | |
| Beide Arme hoch | Party: Discolicht, echte Dollarscheine, Leo tanzt | Hände in die Luft, weg vom Kopf |
| Herz aus beiden Händen | Regenbogen, „Buy high, sell low“ | Vor der Brust oder neben dem Gesicht |

Unterarme zum X, Handflächen aneinander, Facepalm, Schulterzucken, Zeigefinger hoch, flache Hand, Victory-Zeichen und offener Mund werden auch erkannt. Sie sind frei für deine eigenen Memes.

Kosten-Anzeige und Party laufen sieben bis acht Sekunden. Nach vier Sekunden löst eine andere Geste sie ab.

### Normale und technische Ansicht

Im Studio unter **Stage** schaltest du über dem Bild zwischen **Normal** und **Technical** um. Normal zeigt nur dich und die Memes. Technical zeichnet ein, was die Erkennung sieht (Hände, Arme, Gesicht), und zeigt daneben für jede Geste, wie nah du dran bist. Bei 1.00 löst sie aus. Aufnahmen zeigen die Ansicht, die gerade eingestellt ist.

### Gesten-Check

Im Studio unter **Stage** auf **Check my gestures**. Er fragt jede Geste einmal ab, gibt dabei Tipps und sagt am Ende, woran es bei den verpassten lag. Am Ende kannst du mit **Save report** eine Datei speichern. Schick sie Claude, wenn eine Geste hakt: Darin stehen die Positionen von Händen, Körper und Gesicht als Zahlen, kein Bild und kein Ton.

## Sprache

Pausiert seit dem 25.12.2026: Der Code ist noch da, aber niemand hört zu, und in der Oberfläche steht nichts davon. Der Schalter heißt `SPEECH` und steht in `extension/scripts/build.mjs`, `npm run build -- --speech` baut eine Fassung mit Sprache.

## Schalter

Alles steht im Popup, das sich beim Klick auf das Symbol öffnet. Die Zeile unter dem Namen sagt, was gerade ist oder was noch fehlt: „Join a call with your camera on“, „Reload this tab once to start“ oder „Live in Google Meet“. Hältst du eine Geste, steht sie dort mit einem Balken, der bis zum Auslösen volläuft.

| Schalter | Was er tut | Anfangs |
|---|---|---|
| oben rechts, neben dem Namen | alles an oder aus. Aus heißt: Dein Bild geht unverändert durch | an |
| Gestures | Memes durch Gesten | an |
| Sounds | Geräusche für alle im Call, mit Lautstärkeregler und einem Knopf für die Tröte (**Air horn**). Schaltest du sie erst im Call ein, lade den Tab einmal neu | an |

Darunter liegen alle Memes als kleine Kacheln, deine eigenen zuerst. Fährst du mit der Maus darüber, stehen Name und Geste in der Zeile darunter. Ein Klick zeigt das Meme sofort. Dafür muss die Kamera im Call an sein und der Call-Tab vorne liegen.

Personen und Stundensatz für die Kostenanzeige stellst du im Studio unter **Settings** ein, vorgegeben sind 6 Leute zu 85 €.

Tasten am Mac: `Option+Shift+M` alles an oder aus, `Option+Shift+R` zufälliges Meme, `Option+Shift+X` wegräumen, was gerade zu sehen ist.

## Eigene Memes und Sounds

Im Studio unter **Memes** oder **Sounds** die Datei ins Fenster ziehen. Bilder und GIFs gehen, dazu Geste, Bildtext und Sound. Sounds schneidest du vor dem Speichern auf höchstens zehn Sekunden zu. Alles bleibt in deinem Chrome-Profil und ist weg, wenn du die Erweiterung entfernst. Unter **Settings** sicherst du es mit **Export** als Datei und liest es mit **Import** wieder ein.

## Was getestet ist und was nicht

Einen echten Call habe ich nicht geführt. Geprüft ist die Erweiterung in einem nachgebauten Meet mit zwei Teilnehmern: Meme beim Gegenüber, Spiegelbild, Stummschalten, Sounds, Kamera aus und an, Hintergrund-Effekt.

Dein Video vom 25.12.2026 habe ich der fertigen Erweiterung als Kamera vorgespielt: Alle zwölf Gesten daraus kamen, in zwei Durchläufen hintereinander, meist nach ein bis drei Sekunden. Version 0.2 erkannte in demselben Video 6 bis 8 von 14 Versuchen, jetzt sind es 12. Klatschen braucht manchmal einen Klatscher mehr. Was noch danebengeht: ein Glas, bei dem du nicht lachst.

Dein dritter Test (Version 0.3.0, noch am selben Tag) zeigte, was an einem anderen Platz hakt. Version 0.3.1 behebt das: Party und Hände auf dem Kopf sind klar getrennt (Hände müssen die Haare berühren), das T zählt auch, wenn die Kamera die obere Hand nur von der Kante sieht, und Zeigen schräg nach oben kommt nach gut einer Sekunde statt nach fünf.

Dein vierter Test (Version 0.3.1, abends) kam auf 10 von 13. Version 0.3.2 behebt die drei verpassten und eine Verwechslung: Das T scheiterte, weil das Handmodell die obere Hand doppelt sah und dazu der Rechner 3,5 Sekunden hing. Die Faust zählt jetzt auch mit abgeschnittenem Handgelenk. Beim Lachen mit Glas reicht ein Lächeln mit Zähnen, und die Hand darf weiter weg sein. Fingerpistolen neben dem Kopf lösen nicht mehr die Party aus. Hängt der Rechner, hält der Gesten-Check seine Uhr an.

Tipp für Aufnahmen, die Claude auswerten soll: Ansicht **Normal** einstellen. Die Linien der technischen Ansicht liegen sonst mit im Video und verdecken beim Nachspielen die Hände.

Dazu fremde Fotos und Videos, bei normaler Empfindlichkeit:

| Geste | Erkannt |
|---|---|
| Daumen hoch | 9 von 9 |
| Beide Daumen hoch | 5 von 6 |
| Daumen runter | 7 von 8 |
| Fingerpistolen | 4 von 6 |
| Beide Arme hoch | 5 von 5 Fotos, 3 von 3 Videos |
| Hände auf den Kopf | 6 von 9 |
| Klatschen | 2 von 3 Videos |
| Lachen mit Glas | 9 von 10, die Hand mit dem Glas dafür am Rechner neben ein lachendes Gesicht gesetzt |

Fehlauslöser beim Reden: keiner bei normaler Empfindlichkeit, in rund fünf Minuten aus Videos mit sprechenden Leuten. Mit **lively** kommt eher mal eins zu viel.

Der erste echte Call sollte deshalb mit jemandem sein, dem ein Fehler nichts ausmacht. Frag dabei nach:

1. Sieht die andere Person das Meme, und ist der Text für sie richtig herum?
2. Hintergrund-Unschärfe an: Bleibt das Meme scharf und vor dir?
3. Sounds an, Call neu betreten: Hört die andere Person das Geräusch? Falls nicht, in Meet unter Einstellungen, Audio die Geräuschunterdrückung ausschalten. Sie filtert alles, was keine Stimme ist.

Teams im Browser, Zoom im Browser, Discord, Whereby, Jitsi und Webex sind eingetragen, aber ungetestet.

## Zoom und Teams als App

In Desktop-Apps kommt keine Chrome-Erweiterung hinein. Dafür gibt es `desktop/start.command` (Doppelklick): das Originalprogramm mit unseren Bildern. Es braucht OBS für die virtuelle Kamera, die du dann in Zoom auswählst. Dort gelten die Gesten des Originals, Sprache und Sounds gibt es nicht.

## Updates vom Original

`scripts/sync-upstream.sh --check` zeigt, was es Neues gibt, ohne `--check` wird es übernommen. Unsere `README.md` bleibt dabei stehen, die des Originals liegt als Kopie in `docs/original-readme.md`. Das Skript meldet auch, wenn sich dort die Gestenlogik geändert hat. Die steckt bei uns in einer eigenen Fassung und muss dann von Hand nachgezogen werden, das macht Claude.

## Bildrechte

Die Meme-Bilder sind Filmbilder, Stockfotos und Zeichnungen, die jemandem gehören. Sie liegen nur auf diesem Rechner in `local/` und kommen beim Bauen dazu. Im öffentlichen Repo landen sie nicht. `npm run zip` im Ordner `extension` baut eine Fassung zum Weitergeben ohne diese Bilder. Dort steht der Meme-Text groß über der Person selbst, und jeder kann im Studio unter **Memes** ein eigenes Bild einsetzen (**Add your picture**).

Die `README.md` schickt neue Nutzer auf die Releases-Seite bei GitHub. Dort liegt seit dem 25.12.2026 Version 0.3.0. Kommt eine neue Version, baut `npm run zip` das Paket, und Claude lädt es als neues Release hoch.
