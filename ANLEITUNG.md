# Meme Business

Chrome-Erweiterung, die im Videocall Business-Memes in dein Kamerabild legt. Auslöser sind Gesten, oder du klickst ein Meme im Popup an. Bis Version 0.2 hieß sie „This could've been a meme“.

## Neu laden (nach jeder Änderung von Claude)

In `chrome://extensions` bei der Erweiterung auf das Neu-laden-Symbol klicken und offene Meet-Tabs neu laden. Deine Einstellungen und eigenen Memes bleiben.

## Einrichten auf einem neuen Rechner

1. In Chrome `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** anklicken und diesen Ordner wählen: `~/Projects/itsgiving-business/extension/dist`
3. Es öffnet sich eine Startseite. **Start camera** anklicken, Kamera erlauben und den Daumen hochhalten, bis das erste Meme kommt.
4. Auf **Next** entscheidest du, ob es Sounds gibt, und pinnst das Symbol an. War schon ein Call-Tab offen, lädst du ihn einmal neu.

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
| Zur Seite schielen | Monkey Puppet | Kopf fast still, die Augen ganz zur Seite, eine Sekunde. Ein Blick zurück vom zweiten Bildschirm zur Kamera zählt nicht |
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

### Eine Geste auf deine Art zeigen

Verpasst der Gesten-Check eine Geste, klick am Ende auf **Teach my way**. Erst drei Sekunden still sitzen, dann hast du fünf Sekunden für die Pose, dann drei Sekunden halten. Danach fragt der Check sie noch einmal ab. Ab da zählt deine Art zusätzlich zur normalen, auch im Call, und Claude muss dafür nichts ändern. Klappt es nicht, steht der Grund da, zum Beispiel dass die Pose einer anderen Geste zu ähnlich sieht.

Gespeichert werden nur Zahlen in deinem Chrome-Profil. **Forget my way** löscht sie wieder.

**Learn my face** gibt es seit Version 0.4.0 nicht mehr. Der einmal gespeicherte Nullpunkt war vermutlich der Grund, warum der Seitenblick in deinem fünften Test nicht kam. Wie du normalerweise schaust, misst die Erweiterung jetzt laufend selbst.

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

Bis Version 0.3.2 bestand die Erkennung nur aus festen Regeln, die ich nach jedem deiner Tests nachgestellt habe. Danach klappte die eine Geste und beim nächsten Mal hakte eine andere: 47 von 63 kamen in deinen fünf Tests zusammen. Seit 0.4.0 kommen vier kleine Netze dazu, die aus allen deinen Aufnahmen, fremden Fotos und Sprechvideos gelernt haben.

Gemessen ist jeweils an einer Sitzung, die beim Lernen gefehlt hat:

| | Nur Regeln | Regeln und Netze |
|---|---|---|
| Gesten-Check, 53 Gesten | 48 | 52 |
| Deine Videos als Kamera in der Erweiterung, 40 Gesten | 30 | 36 |
| Dieselben Gesten mit anderem Abstand, anderer Haltung, langsamerem Rechner | 71 % | 88 % |
| Mittlere Wartezeit | 1,1 s | 0,8 s |
| Fehlauslöser in 13 Minuten Reden | 0 | 0 |
| Fehlauslöser bei zwei fremden, sehr lebhaften Rednern | 0,56 je Minute | 0,53 je Minute |

Zum Schluss liefen drei deiner Videos noch einmal ganz durch die fertige Erweiterung, wieder ohne dass die Netze den Tag kannten: 34 von 37 Gesten kamen, zweimal erschien zwischendurch ein falsches Meme.

Was die Zahlen nicht sagen: Alle fünf Sitzungen sind von dir und vom selben Tag, und die Grenzwerte habe ich mit denselben Aufnahmen gewählt. Bei fremden Leuten auf Fotos bringen die Netze nichts, dort kommen 37 von 50 Gesten, mit den Regeln allein 39. Verliert die Kamera die Hände ganz, etwa im Dunkeln, hilft beides nicht. Am wackligsten sind Lachen mit Glas, beide Daumen hoch und die tief gehaltene Faust.

Tipp für Aufnahmen, die Claude auswerten soll: Ansicht **Normal** einstellen. Die Linien der technischen Ansicht liegen sonst mit im Video und verdecken beim Nachspielen die Hände.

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

Die `README.md` schickt neue Nutzer auf die Releases-Seite bei GitHub. Dort liegt Version 0.4.0 vom 31.12.2026. Kommt eine neue Version, baut `npm run zip` das Paket, und Claude lädt es als neues Release hoch.
