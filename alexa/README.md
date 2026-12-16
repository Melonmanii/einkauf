# Alexa-Skill „Familien Einkauf“

> „Alexa, sag **Familien Einkauf**, wir brauchen zwei Milch, Brot und Tomaten.“
> „Alexa, frag **Familien Einkauf**, was auf der Liste steht.“

Die Artikel landen auf der **ersten Liste** eurer Familie und tauchen sofort in der App auf –
einsortiert, Doppelte zusammengefasst (Tomate = Tomaten).

Kosten: **0 €**. Der Skill bleibt im Entwicklungsmodus und läuft nur auf Geräten mit deinem Amazon-Konto.
Amazon hostet den Code kostenlos („Alexa-hosted“).

## Dateien

| Datei | Wofür |
|---|---|
| `supabase-alexa.sql` | Der „Briefkasten“ in Supabase (einmal ausführen) |
| `interaction-model.json` | Welche Sätze Alexa verstehen soll |
| `lambda/index.js` | Das Programm des Skills |
| `lambda/package.json` | Benötigte Bibliotheken |

## Einrichtung (einmalig, ca. 15 Minuten – am besten am PC)

### 1. Supabase: Briefkasten anlegen
1. Supabase → **SQL Editor** → **New query**
2. Inhalt von [`supabase-alexa.sql`](supabase-alexa.sql) einfügen → **Run** → „Success“

### 2. App: Alexa-Schlüssel holen
In der App oben auf **👨‍👩‍👧** → **🗣️ Alexa verbinden** → **Schlüssel kopieren**.
Der Schlüssel ist geheim: Wer ihn hat, kann Artikel auf eure Liste setzen.

### 3. Skill anlegen
1. <https://developer.amazon.com/alexa/console/ask> öffnen und **mit demselben Amazon-Konto anmelden, mit dem euer Echo eingerichtet ist**
   (beim ersten Mal ein kostenloses Entwicklerprofil anlegen).
2. **Skill erstellen** (Create Skill):
   - Name: `Familien Einkauf`
   - Hauptsprache: **Deutsch (DE)**
   - Art: **Andere / Other → Benutzerdefiniert / Custom**
   - Hosting: **Alexa-hosted (Node.js)**, Region **EU (Irland)**
   - Vorlage: **Von Grund auf neu / Start from Scratch**
   - **Erstellen** – das dauert etwa eine Minute.

### 4. Sprachmodell einfügen
1. Reiter **Build** → links **Interaction Model** → **JSON Editor**
2. Alles darin ersetzen durch den Inhalt von [`interaction-model.json`](interaction-model.json)
3. **Save** → **Build skill** (oben) und warten, bis „Build successful“ erscheint

### 5. Programm einfügen
1. Reiter **Code**
2. `lambda/index.js` öffnen, alles ersetzen durch [`lambda/index.js`](lambda/index.js)
3. Ganz oben `HIER-DEN-ALEXA-SCHLUESSEL-EINFUEGEN` durch deinen Schlüssel aus Schritt 2 ersetzen (die Anführungszeichen bleiben stehen)
4. `lambda/package.json` öffnen, alles ersetzen durch [`lambda/package.json`](lambda/package.json)
5. **Save** → **Deploy**

### 6. Testen
1. Reiter **Test** → oben „Skill testing is enabled in“ auf **Development** stellen
2. Eintippen: `sag familien einkauf wir brauchen milch und brot`
3. Klappt das, geht es auch am Echo – Entwicklungs-Skills sind automatisch auf allen Geräten deines Kontos aktiv.

## Was Alexa versteht

| Gesagt | Ergebnis |
|---|---|
| „…, wir brauchen zwei Milch, Brot und Tomaten“ | 2× Milch · Brot · Tomaten |
| „…, setz ein Kilo Kartoffeln und zwei rote Paprika drauf“ | 1 kg Kartoffeln · 2× rote Paprika |
| „…, schreib Parmesan gehobelt und Kirschen im Glas auf“ | Parmesan gehobelt · Kirschen im Glas |
| „Alexa, frag Familien Einkauf, was auf der Liste steht“ | liest die offenen Artikel vor |
| „Alexa, öffne Familien Einkauf“ | fragt nach, was auf die Liste soll |

Alexa liefert den Text ohne Kommas. Deshalb gilt: **jedes Wort ist ein Artikel**, außer
Zahlen („zwei Milch“), Eigenschaftswörter („rote Paprika“, „Mini Schnitzel“) und
Verbindungswörter („Kirschen im Glas“). Zweiteilige Namen wie „Thymian Tee“ besser
zusammen als „Thymiantee“ sagen.

## Probleme?

- **„Der Alexa-Schlüssel stimmt nicht“** → Schlüssel in `index.js` prüfen, dann **Deploy**.
- **Alexa setzt es auf ihre eigene Einkaufsliste** → „Familien Einkauf“ mit „sag“ davor sagen.
- **Name ändern** → in `interaction-model.json` `invocationName` ändern (mindestens zwei Wörter, klein geschrieben), Save + Build.
- **Schlüssel neu erzeugen** (falls er in falsche Hände kam) → in Supabase SQL Editor:
  `update public.households set voice_token = replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');`
