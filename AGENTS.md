# AS Trener – instrukcja dla agenta (Codex / Claude Code)

Symulator robota edukacyjnego **Kawasaki astorino** do nauki na egzamin zawodowy (technik robotyk).
Lewa połowa okna naśladuje oprogramowanie astorino (zakładki Control, JOG, Programs, Points,
Home/Tool, IO, Variables + Terminal + pasek statusu). Prawa połowa to robot 3D (three.js r128 wbudowany w plik, działa offline)
i klikalny teach pendant. Działa jako aplikacja na macOS i Windows (Electron, katalog `app/`)
oraz jako pojedynczy plik HTML. Użytkownik pisze programy w języku **Kawasaki AS**.

Właściciel projektu pisze po polsku – odpowiadaj po polsku. Etykiety w UI zostają po angielsku
(tak jak w prawdziwym oprogramowaniu), opisy pomocnicze po polsku.

## Struktura

```
src/core.js   matematyka (macierze 4x4 row-major, kwaterniony), kinematyka FK/IK, błędy ERR,
              tokenizer + parser wyrażeń (Pratt) + parser instrukcji AS, kompilator do płaskiego kodu
              (bloki IF/FOR/WHILE/DO/CASE -> skoki jz/jmp), import/eksport formatu .as
src/sim.js    klasa Sim = wirtualny kontroler: stan (TEACH/REPEAT, MOTOR, ZEROING, E-STOP, błąd),
              ewaluator wyrażeń, planowanie ruchu (JMOVE, LMOVE, C1/C2MOVE, APPRO/DEPART, DRAW, JUMP…),
              jog, VM wykonująca programy krok po kroku (tick(dt)), komendy terminala, zapis/odczyt
src/tasks.js  zadania egzaminacyjne CKE ELM.08 110/111/112: opis, sygnały I/O, układ stanowiska, wzory kartek,
              tabela TAK/NIE, wzorcowe rozwiązania (funkcja solution(id)); testowane w tests/test_core.js
src/ui.js     cały interfejs (DOM) + scena three.js (model robota, stół, obiekty sceny, panel „Obiekty”),
              chwytak; owinięty w blok { }
src/vendor/three.min.js   three.js r128 (wklejany przez build.py, żeby działało bez internetu)
src/page.html HTML + CSS; placeholdery /*THREE*/ /*CORE*/ /*SIM*/ /*TASKS*/ /*UI*/ podmienia build.py
build.py      skleja wszystko w dist/index.html (jeden plik, otwierany w przeglądarce)
app/          aplikacja desktopowa Electron: main.js (okno + menu PL), prepare.js (kopiuje dist → app/web),
              zip.js, assets/ (ikony). Wynik pakowania: release/
tests/test_core.js        testy bez przeglądarki (node)
tests/browser_smoke.py    opcjonalny test w Playwright
```

## Polecenia

- Budowanie: `python3 build.py` → `dist/index.html` (otwórz w przeglądarce).
- Testy: `node tests/test_core.js` (muszą przechodzić po każdej zmianie w core.js/sim.js).
- Po zmianie czegokolwiek w `src/` zawsze przebuduj `dist/index.html`.
- Aplikacja: `cd app && npm install` (raz), `npm start` (podgląd w oknie), `npm run pack` →
  `release/AS-Trener-Mac-Apple-Silicon.zip`, `AS-Trener-Mac-Intel.zip`, `AS-Trener-Windows.zip` + instrukcja
  „JAK URUCHOMIĆ.txt” w każdym (teksty: app/assets/JAK-URUCHOMIC-*.txt). Mac: `sign.js` podpisuje ad-hoc –
  bez tego po pobraniu macOS pisze „aplikacja jest uszkodzona”. Płatnego podpisu Apple/Windows nie ma.

## Publikacja (GitHub)

- Repo: github.com/Aleksander-nalamp/as-trener (publiczne, gałąź `master`). Strona pobierania (GitHub Pages
  z folderu `docs/`): https://aleksander-nalamp.github.io/as-trener/ – `docs/index.html` (przyciski pobierania),
  `docs/app/index.html` = wersja online (kopię robi `build.py`).
- Przyciski prowadzą do `releases/latest/download/<plik>`, więc nowa wersja nie wymaga zmian na stronie.
- Nowa wersja: `python3 build.py` → `cd app && npm run pack` → `cp dist/index.html release/AS-Trener.html` →
  commit + `git push` → `gh release create vX.Y.Z release/AS-Trener-Windows.zip release/AS-Trener-Mac-Apple-Silicon.zip
  release/AS-Trener-Mac-Intel.zip release/AS-Trener.html --title "AS Trener X.Y" --notes "…"`.
  Podnieś też `version` w `app/package.json`. Nazwy plików paczek muszą zostać takie same.
- Instrukcja instalacji: źródło `docs/instrukcja.html` (A4, do druku) → PDF `docs/AS-Trener-instrukcja-instalacji.pdf`
  (Chrome headless `--print-to-pdf --no-pdf-header-footer`), też jako plik w wydaniu na GitHubie. QR: `docs/qr.svg`.

## Kluczowe założenia

- Układ robota: Z w górę, X do przodu. Kinematyka w `KIN` (core.js): D1=200, L2=250, L3=250, L6=78 mm –
  **wartości szacunkowe** (zasięg 578 mm zgodny z kartą). Przy zerach wszystkich osi robot stoi pionowo.
  R = Rz(JT1)·Ry(JT2+JT3)·Rz(JT4)·Ry(JT5)·Rz(JT6). Nadgarstek sferyczny, IK analityczne.
- Zakresy osi `LIM` i prędkości `VMAX` są z oficjalnej karty astorino B002.
- Orientacja w formacie Kawasaki OAT = Rz(O)·Ry(A)·Rz(T). Narzędzie w dół: A=180.
- TOOL 1 = chwytak, TCP 55 mm od kołnierza. Chwytak zamyka się na wyjściu `sim.gripSig` (domyślnie 1).
- TEACH: jog dozwolony, program ograniczony do 60 mm/s i 12°/s. REPEAT: pełna prędkość, `DO` w terminalu.
- Błędy mają format `(KOD) treść`. **Kody i treści są w stylu Kawasaki, ale NIE są oryginalne z astorino** –
  podmieniaj je w `ERR` (core.js), gdy użytkownik dostarczy prawdziwe komunikaty.
- Zmienne: jedna przestrzeń nazw `sim.vars` (małe litery). Punkty transformacyjne `{T:true,m}`,
  złączowe `#nazwa` → `{J:true,j}`, teksty `$nazwa`. TRUE = -1 (jak w AS).
- Start: robot stoi w HOME [0,0,90,0,90,0], NIEwyzerowany. Zerowanie (enkodery inkrementalne): `sim.zero()` włącza
  MOTOR ON i w ~3,5 s zjeżdża do pozycji wyzerowanej = złożonej `POWER_OFF_POS` (tak chce użytkownik). Błąd w trakcie
  przerywa zerowanie (zeroed = false). MOTOR OFF po zerowaniu najpierw jedzie do tej pozycji. MOTOR OFF i E-STOP kasują
  zerowanie. Pendant: **A + ZERO**; Control: Zeroing; terminal: ZZERO, MZH.
- Teach pendant (ui.js „teach pendant astorino”, HTML w page.html `#pend`) odwzorowuje zdjęcia prawdziwego pendanta:
  uszy z kluczykiem TEACH/REPEAT i E-STOP, ekran 7" (pasek statusu, niebieski pasek instrukcji, program, kolumna
  statusów, pozycja + I/O), klawiatura membranowa (tablica `KB` = pozycje klawiszy). Niebieski napis = funkcja z A:
  A+ZERO zerowanie, A+JOG MotorON, JOG układ JOINT/BASE/TOOL, INTERP interpolacja, A+INTERP wybór instrukcji,
  A+SPEED parametr, REC/INS/A+DEL/POS MOD/A+POS MOD edycja, A+CycleStart start od linii, A+1/A+2 ON/OFF.
  Przełącznik PC / Teach pendant w górnym pasku: pendant zastępuje lewą kolumnę (`setLeft`, `fitPendant`).
  Źródło opisu klawiszy: astorino.com.pl/publications/fundamentals-of-robotics-with-astorino/.
- Końcówki robota (przycisk „Końcówka” w 3D, `effKind`): chwytak pneumatyczny / przyssawka / kołnierz.
  Robot i otoczenie matowe z fakturą (tekstury z szumu `noiseTex`), sala z wykładziną i ścianami.
- Chwytak: `sim.gripSig` = zamknij; `sim.gripOpenSig` > 0 = zawór 5/2 bistabilny z osobnym sygnałem „otwórz”
  (zadania CKE: 4 = zamknij, 5 = otwórz). Obiekt w chwytaku liczony od kołnierza + 55 mm (nie od aktywnego TOOL).
- Zadania CKE (zakładka Egzamin), wg schematu CKE (X3 = wejścia robota 1–8, X4 = wyjścia 1–8): S1 = 1001,
  S2 = 1002 (NC), B1 = 1003; H1 = 1, H2 = 2, H3 = 3; chwytak ON (zamknij) = 4, OFF (otwórz) = 5.
  W zad. 111 H1/H2 są celowo zamienione (przycisk „Napraw”). Rozmieszczenie wg rysunku 1 z arkuszy CKE
  (pliki: cke.gov.pl …/Zbor_zadan_jawnych/elm_08_110.pdf, _111, _112): płyta 500×800, oś robota 568 mm od
  przedniej krawędzi, kartka A4 350 mm przed osią; w 110 odległości do przodu ×0,8 (rysunek nie w skali).
  Pisak (obiekt `pen`) rysuje po kartce (`board`), gdy jego koniec dotyka kartki. Czujnik B1 = obiekt `wmag`.
- Programy muszą być „wysłane” (Upload) zanim się je uruchomi – tak jak na prawdziwym robocie.
- Każde zadanie (110/111/112/wolne) ma własny zestaw: programy, punkty, scena, stanowisko (`astrener.ws.v1`,
  przełącznik ZADANIE w górnym pasku, `switchTask(id)` w ui.js).
- Stan projektu zapisuje się w localStorage (klucz `astrener.v1`), scena/obiekty w `astrener.scene.v1`.
- Wygląd: UI ciemne (grafit), akcent czerwony #e0393e; scena 3D jasna biało-szara; perforowana płyta 800×500
  z czerwonymi uchwytami, żółta skrzynka E-STOP; robot czarny (PET-G) z silnikami krokowymi i zielonymi
  sterownikami, skrzynka podstawy z czerwonym kwadratem, napis „astorino”, czerwone szczęki chwytaka. Obiekty sceny: kostka, walec, klocek, pisak (chwytane),
  płyta, plansza A4 (wzory: ogólny, p110, p111, p112), paleta 2×2, pojemnik, magazyn detalu z czujnikiem,
  magazyn opadowy, magazyn narzędzi, panel S1/S2/H1-H3. Stan stanowiska: localStorage `astrener.station.v1`. Klik + przeciągnięcie w 3D przesuwa obiekt.

## Lista życzeń / dalsze kroki

1. Podmienić kody i treści błędów na prawdziwe z astorino (użytkownik zrobi zdjęcia).
2. Upodobnić wygląd do prawdziwego oprogramowania astorino na podstawie zrzutów ekranu.
3. Wpisać prawdziwe wymiary ramion (z plików CAD astorino), ewentualnie model 3D z STL.
4. Przetestować zadania egzaminacyjne użytkownika i dopisać brakujące instrukcje AS.
5. ACCURACY / płynne łączenie ruchów, kolizje z otoczeniem, przenośnik (CV…), oś JT7.
