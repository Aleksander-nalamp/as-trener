# AS Trener – symulator astorino

Symulator robota Kawasaki **astorino** do nauki programowania w języku AS. Po lewej jest
odtworzony program astorino, po prawej robot 3D i teach pendant.

## Uruchomienie

Otwórz `dist/index.html` w przeglądarce (Chrome/Edge). Potrzebny jest internet, bo biblioteka 3D
ładuje się z CDN.

## Praca nad kodem

```
python3 build.py          # skleja src/ w dist/index.html
node tests/test_core.js   # testy
```

Opis dla agentów (Claude Code, Codex): `AGENTS.md` i `CLAUDE.md`.

## Szybki start w programie

Control → **Zeroing** → **MOTOR ON** → JOG (TEACH) i uczenie punktów → Programs → **Upload** →
tryb **REPEAT** → **Cycle Start**.
