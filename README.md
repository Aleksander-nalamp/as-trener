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

Zerowanie: na teach pendancie **A + HOME** (albo Control → **Zeroing**, albo `ZZERO` w terminalu) –
samo włącza MOTOR ON i ustawia osie na 0°. Potem TEACH + **ENABLE**, jog i uczenie punktów (REC / POS MOD
albo Points) → Programs → **Upload** → tryb **REPEAT** → **A + CONT** na pendancie albo **Cycle Start**.

Zakładka **Egzamin**: zadania CKE ELM.08 **110, 111, 112** – stanowisko z rysunków CKE (paleta, magazyny,
czujnik B1, przyciski S1/S2, lampki H1–H3, kartki z wzorami), przypisanie sygnałów, kolejność pracy,
tabela TAK/NIE do sprawdzenia i przykładowe rozwiązania (przetestowane w symulatorze).
