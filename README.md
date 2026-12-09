# AS Trener – symulator astorino

Symulator robota Kawasaki **astorino** do nauki programowania w języku AS. Po lewej jest
odtworzony program astorino, po prawej robot 3D i teach pendant.

## Uruchomienie

- **Aplikacja**: rozpakuj `release/AS-Trener-darwin-arm64.zip` (Mac z Apple M), `-darwin-x64.zip` (starszy Mac
  z Intelem) albo `-win32-x64.zip` (Windows) i uruchom `AS Trener`. Aplikacja nie ma podpisu cyfrowego:
  na Macu za pierwszym razem kliknij prawym przyciskiem → Otwórz; na Windows „Więcej informacji” → „Uruchom mimo to”.
- **Jeden plik**: `release/AS-Trener.html` (albo `dist/index.html`) – otwórz w Chrome/Edge/Safari. Działa bez internetu.

## Praca nad kodem

```
python3 build.py          # skleja src/ w dist/index.html
node tests/test_core.js   # testy
cd app && npm install && npm run pack   # buduje aplikacje Mac + Windows do release/
```

Opis dla agentów (Claude Code, Codex): `AGENTS.md` i `CLAUDE.md`.

## Szybki start w programie

Control → **Zeroing** → **MOTOR ON** → JOG (TEACH) i uczenie punktów → Programs → **Upload** →
tryb **REPEAT** → **Cycle Start**.
