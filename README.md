# AS Trener – symulator astorino

Symulator robota Kawasaki **astorino** do nauki programowania w języku AS. Po lewej jest
odtworzony program astorino, po prawej robot 3D i teach pendant.

**Pobierz (Windows / Mac) albo uruchom w przeglądarce: https://aleksander-nalamp.github.io/as-trener/**

Nieoficjalny projekt do nauki – nie jest produktem firmy Kawasaki Robotics ani astorino.

## Uruchomienie

- **Aplikacja**: rozpakuj `release/AS-Trener-Mac-Apple-Silicon.zip` (Mac z Apple M1–M4), `AS-Trener-Mac-Intel.zip`
  (starszy Mac z Intelem) albo `AS-Trener-Windows.zip` (Windows 10/11) i uruchom `AS Trener`. W każdym zipie jest
  plik „JAK URUCHOMIĆ.txt”. Aplikacja nie ma płatnego podpisu: na Macu za pierwszym razem Ustawienia systemowe →
  Prywatność i ochrona → „Otwórz mimo to”; na Windows „Więcej informacji” → „Uruchom mimo to”.
- **Jeden plik**: `release/AS-Trener.html` (albo `dist/index.html`) – otwórz w Chrome/Edge/Safari. Działa bez internetu.

## Praca nad kodem

```
python3 build.py          # skleja src/ w dist/index.html
node tests/test_core.js   # testy
cd app && npm install && npm run pack   # buduje aplikacje Mac + Windows do release/
```

Opis dla agentów (Claude Code, Codex): `AGENTS.md` i `CLAUDE.md`.

## Szybki start w programie

Po uruchomieniu robot stoi w HOME, ale nie jest wyzerowany. Zerowanie: na teach pendancie **A + ZERO**
(albo Control → **Zeroing**, albo `ZZERO` w terminalu) – samo włącza napędy i zjeżdża do pozycji złożonej.
Potem TEACH + **ENABLE**, jog i uczenie punktów (REC / POS MOD albo Points) → Programs → **Upload** →
tryb **REPEAT** → **A + CycleStart** na pendancie albo **Cycle Start**. Przełącznik **PC / Teach pendant**
w górnym pasku zamienia lewą stronę okna na pendant (wygląd i klawisze jak w prawdziwym astorino).

Zakładka **Egzamin**: zadania CKE ELM.08 **110, 111, 112** – stanowisko z rysunków CKE (paleta, magazyny,
czujnik B1, przyciski S1/S2, lampki H1–H3, kartki z wzorami), przypisanie sygnałów, kolejność pracy,
tabela TAK/NIE do sprawdzenia i przykładowe rozwiązania (przetestowane w symulatorze).
