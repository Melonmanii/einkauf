# Einkaufsliste

Einkaufsliste als installierbare Web-App (PWA): https://melonmanii.github.io/einkauf/

- Mengen werden erkannt („2 Milch“, „500g Hack“, „Eier 10“), doppelte Einträge zusammengezählt
- Automatische Sortierung nach Laufweg im Markt; korrigierte Kategorien werden gemerkt
- Vorschläge aus dem, was oft gekauft wird; mehrere Listen (z. B. Baumarkt)
- Antippen = abhaken, nach links wischen = löschen, mit Rückgängig
- Teilen als Text (WhatsApp) und geteilte Listen wieder einfügen; Bildschirm anlassen beim Einkaufen
- Alles lokal im Browser gespeichert, offline nutzbar, Sicherung als JSON
- Gemeinsam einkaufen: Familie anlegen oder per Code/Link beitreten, Live-Abgleich über Supabase.
  Änderungen ohne Netz werden nachgesendet.

## Aufbau

- `index.html` – die App
- `sync.js` – Familien-Abgleich (offline-first, Supabase Realtime)
- `supabase.sql` – Datenbank-Schema mit Zugriffsregeln (einmal im Supabase SQL Editor ausführen)
- `alexa/` – Alexa-Skill „Familien Einkauf“ mit Anleitung: Artikel per Sprache auf die Liste setzen
- `sw.js`, `manifest.json` – Offline-Betrieb und Installation

Der Supabase *Publishable key* in `sync.js` ist öffentlich gedacht; die Daten schützen die RLS-Regeln.

supabase-js © Supabase – MIT License (siehe `lib/LICENSE-supabase-js.txt`).
