// ===================== Zadania egzaminacyjne CKE ELM.08 (110, 111, 112) =====================
// Stanowisko odwzorowuje rysunek 1 z arkuszy CKE: płyta 500×800 mm, robot na osi płyty 568 mm od przedniej krawędzi,
// po prawej kolumna S1 S2 H1 H2 H3 + listwy X3/X4/X1/X2, po lewej X5/X6, przekaźniki K1–K3, PLC, zasilacz 24 V.
// Zad. 111/112 (rysunek w skali): kartka A4 poziomo na osi robota, środek 350 mm przed osią JT1.
// Zad. 110: rozmieszczenie jak na rysunku CKE (paleta z lewej, plansza w środku, magazyn narzędzi i opadowy z prawej);
// odległości „do przodu” skrócone o 20 %, bo rysunek 110 nie jest w skali i przednie elementy byłyby poza zasięgiem.
// Sygnały wg schematu CKE (rysunek 2): listwa X3 = wejścia cyfrowe robota 1–8 → 1001…1008,
// listwa X4 = wyjścia cyfrowe robota 1–8 → 1…8 (astorino ma 8 wejść i 8 wyjść).
const TASK_IO = {
  in: [
    ['S1', 1001, 'X3:1 · przycisk sterowniczy NO (zielony)'],
    ['S2', 1002, 'X3:2 · przycisk sterowniczy NC (czerwony) – normalnie ON'],
    ['B1', 1003, 'X3:3 · czujnik pojemnościowy (magazyn detalu obrabianego)'],
    ['B2', 1004, 'X3:4 · czujnik pojemnościowy'],
    ['B3', 1005, 'X3:5 · czujnik optyczny'],
    ['B4', 1006, 'X3:6 · czujnik optyczny'],
    ['B5', 1007, 'X3:7 · czujnik indukcyjny'],
    ['K3', 1008, 'X3:8 · przekaźnik K3'],
  ],
  out: [
    ['H1', 1, 'X4:1 · lampka zielona'],
    ['H2', 2, 'X4:2 · lampka czerwona'],
    ['H3', 3, 'X4:3 · lampka zielona'],
    ['Y+', 4, 'X4:4 · chwytak ON – zamknij (gniazdo M8 chwytaka)'],
    ['Y−', 5, 'X4:5 · chwytak OFF – otwórz'],
    ['K1', 6, 'X4:6 · przenośnik START/STOP'],
    ['K2', 7, 'X4:7 · przenośnik PRAWO/LEWO'],
    ['—', 8, 'X4:8 · rezerwa'],
  ],
};
// Kartka: wymiary U×V (u w prawo, v do przodu robota, tak jak patrzy robot), środek (x, y) w układzie robota.
const SHEETS = {
  a4: { U: 297, V: 210, x: 350, y: 0 },
  p110: { U: 240, V: 155, x: 380, y: -15 },
};
const PAPER = { x: 350, y: 0, top: 3 };
const sheetOf = pat => (PATTERNS[pat] && PATTERNS[pat].sheet) || SHEETS.a4;
const paper2w = (u, v, sh = SHEETS.a4) => [sh.x - sh.V / 2 + v, sh.y + sh.U / 2 - u];
const r1 = v => Math.round(v * 10) / 10;
// Plansza nr 2 z zadania 110 (punkty P1..P12 w mm, P12 = (0,0))
const P110 = [[0, 61], [41.4, 146.7], [73.2, 99.8], [87.7, 128], [114.2, 86.8], [128, 116.3], [166.3, 60.7], [196.6, 30.4], [135.5, 30.4], [114.2, 51.6], [93, 30.4], [0, 0]];
const P110_ORG = [21, 4]; // położenie P12 na planszy
const PEN_TOOL = 'TRANS(0,0,95)'; // pisak trzymany w połowie: koniec pisaka 40 mm pod TCP chwytaka (55 mm)
// stałe elementy stanowiska wspólne dla 110/111/112 (panel z przyciskami i lampkami)
const PANEL = ['panel', 70, -191, 0, 0, { name: 'S1 S2 H1 H2 H3' }];

const TASKS = {
  '110': {
    title: 'Zadanie 110 – paleta, magazyny, czujnik B1 i tor na planszy',
    days: ['16.01 (dzień 1)', '19.01 (dzień 4)'],
    summary: `<p>Robot zaczyna w <b>HOME</b>, przenosi <b>2 detale</b> z palety do <b>magazynu opadowego</b>, a <b>trzeci</b> do <b>magazynu detalu obrabianego</b> z czujnikiem <b>B1</b>. Po wykryciu detalu (instrukcja warunkowa <code>IF SIG(1003)</code>) zapalają się <b>H1 i H3</b>.</p>
<p>Potem robot pobiera <b>narzędzie</b> z magazynu, przenosi je nad <b>planszę</b> (koniec narzędzia max 1 cm nad planszą) i jedzie po punktach <b>P1→P7</b>. W <b>P7</b> zapala <b>H2</b> i czeka na <b>S1</b>; po S1 gasną <b>H1 i H3</b>. Dalej <b>P7→P12</b> (łuki P7-P8-P9 i P9-P10-P11), odkłada narzędzie i wraca do <b>HOME</b>.</p>
<p>Wymagane: ruch złączowy (JMOVE), liniowy (LMOVE) i kołowy (C1MOVE/C2MOVE), programowe otwieranie/zamykanie chwytaka. Test w CHECK przy 10 %, automat min. <b>20 %</b>.</p>`,
    grip: { close: 4, open: 5 },
    lamps: { H1: 1, H2: 2, H3: 3 },
    board: 'p110',
    scene: [
      ['pallet', 385, 185, 0, 0, { name: 'Paleta' }],
      ['cube', 404, 209, 2, 0, { name: 'Detal 1' }],
      ['cube', 366, 209, 2, 0, { name: 'Detal 2' }],
      ['cube', 366, 161, 2, 0, { name: 'Detal 3' }],
      ['wmag', 318, 160, 0, 0, { name: 'Magazyn detalu obrabianego + B1', sig: 1003 }],
      ['drop', 287, -199, 0, 0, { name: 'Magazyn opadowy' }],
      ['toolmag', 392, -200, 0, 0, { name: 'Magazyn narzędzi' }],
      ['pen', 371, -200, 3, 0, { name: 'Narzędzie', color: '#e0393e' }],
      ['board', SHEETS.p110.x, SHEETS.p110.y, 0, 0, { name: 'Plansza nr 2', pattern: 'p110' }],
      PANEL,
    ],
    table: [
      ['Robot użyty w zadaniu posiada tylko trzy stopnie swobody.', 'NIE', 'astorino ma 6 osi (6 stopni swobody).'],
      ['Środek układu odniesienia narzędzia znajduje się w podstawie robota.', 'NIE', 'Układ narzędzia (TOOL) ma początek w TCP – na końcu narzędzia/chwytaka, nie w podstawie.'],
      ['Przeniesienie narzędzia od magazynu narzędzi nad planszę jest zrealizowane ruchem point to point (w interpolacji złączowej).', 'TAK', 'W rozwiązaniu: JAPPRO p1 (ruch złączowy).'],
      ['Ruch od punktu P4 do P5 jest ruchem wykonywanym w interpolacji liniowej.', 'TAK', 'P4→P5 to odcinek prosty – LMOVE.'],
      ['Ruch od punktu P7 do P8 jest ruchem wykonywanym w interpolacji liniowej.', 'NIE', 'P7→P8 to łuk – C1MOVE/C2MOVE (interpolacja kołowa).'],
    ],
  },
  '111': {
    title: 'Zadanie 111 – rysowanie: kwadrat 80×80 i okrąg Ø50',
    days: ['17.01 (dzień 2)'],
    summary: `<p>Program <b>EGZAMIN</b> z komentarzami. Start i koniec w <b>HOME</b>. Cykl rusza przyciskiem <b>S1</b> i działa w pętli.</p>
<p>Robot rysuje w <b>układzie użytkownika nr 1</b>: <b>kwadrat 80×80</b> (narożnik w (10,10)) i <b>okrąg Ø50</b> w środku kwadratu (środek (50,50)). Podczas kwadratu świeci <b>H1</b>, podczas okręgu <b>H2</b>. Między figurami pisak w górę o <b>20 mm</b>. Każda figura bez odrywania pisaka.</p>
<p>Rysowanie <b>30 mm/s</b>, ruchy PTP <b>15 %</b>. Użyj funkcji odsunięcia (SHIFT / APPRO / DEPART). Najpierw test <b>5 mm nad kartką</b> (w rozwiązaniu zmienna <code>h = 5</code>), potem rysowanie (<code>h = 0</code>).</p>
<p class="warn">Uwaga: w tym zadaniu na stanowisku <b>zamieniono podłączenie lampek H1 i H2</b> (H1 na X4:2 = OUT 2, H2 na X4:1 = OUT 1) – to celowa usterka do wykrycia. W symulatorze możesz ją „naprawić” przyciskiem poniżej.</p>`,
    grip: { close: 4, open: 5 },
    lamps: { H1: 2, H2: 1, H3: 3 }, lampsFixed: { H1: 1, H2: 2, H3: 3 },
    board: 'p111', penInGripper: true,
    scene: [
      ['board', SHEETS.a4.x, SHEETS.a4.y, 0, 0, { name: 'Kartka – wzór 111', pattern: 'p111' }],
      PANEL,
    ],
    table: [
      ['Czy robot na stanowisku egzaminacyjnym jest robotem o kinematyce SCARA?', 'NIE', 'astorino to robot przegubowy (antropomorficzny) 6-osiowy.'],
      ['Czy robot korzystał z czujnika położenia detali?', 'NIE', 'W tym zadaniu używany jest tylko przycisk S1.'],
      ['Czy przy realizacji programu robot wykonywał ruch z interpolacją po łuku?', 'TAK', 'Okrąg – C1MOVE/C2MOVE.'],
      ['Czy przy realizacji programu robot wykonywał ruch z interpolacją liniową?', 'TAK', 'Boki kwadratu – LMOVE.'],
      ['Czy podczas ruchów jałowych od punktu do punktu (w interpolacji złączowej) robot poruszał się z prędkością 20 % prędkości maksymalnej?', 'NIE', 'Wytyczne zadania 111: ruchy PTP z prędkością 15 %.'],
      ['Czy po zakończeniu zadania robot powrócił do pozycji początkowej?', 'TAK', 'Każdy cykl kończy się instrukcją HOME.'],
      ['Czy użyto podciśnienia do sterowania chwytaka?', 'NIE', 'Chwytak szczękowy pneumatyczny (nadciśnienie, zawór 5/2), nie przyssawka.'],
    ],
  },
  '112': {
    title: 'Zadanie 112 – trójkąt w okręgu w dwóch układach użytkownika',
    days: ['18.01 (dzień 3)'],
    summary: `<p>Program <b>EGZAMIN</b> z komentarzami. Start i koniec w <b>HOME</b>, cykl uruchamia <b>S1</b>, praca w pętli.</p>
<p>Robot rysuje <b>trójkąt równoboczny (bok 50) wpisany w okrąg Ø70</b> (środek (50,50)) najpierw w <b>układzie użytkownika nr 1</b>, wraca do HOME, czeka <b>2 s</b> i rysuje to samo w <b>układzie użytkownika nr 2</b> (początek w prawym górnym rogu kartki, oś X w lewo, oś Y w dół). Przy rysunku w układzie 1 świeci <b>H1</b>, w układzie 2 – <b>H2</b>.</p>
<p>Między figurami pisak w górę o <b>20 mm</b>, rysowanie <b>30 mm/s</b>, PTP <b>20 %</b>, co najmniej jedna funkcja odsunięcia (SHIFT…). Test 5 mm nad kartką (<code>h = 5</code>), potem <code>h = 0</code>. Dokładność ±2 mm.</p>`,
    grip: { close: 4, open: 5 },
    lamps: { H1: 1, H2: 2, H3: 3 },
    board: 'p112', penInGripper: true,
    scene: [
      ['board', SHEETS.a4.x, SHEETS.a4.y, 0, 0, { name: 'Kartka – wzór 112', pattern: 'p112' }],
      PANEL,
    ],
    table: [
      ['Czy robot na stanowisku egzaminacyjnym jest robotem o kinematyce DELTA?', 'NIE', 'astorino to robot przegubowy 6-osiowy.'],
      ['Czy robot korzystał z czujnika położenia detali?', 'NIE', 'Używany jest tylko przycisk S1.'],
      ['Czy przy realizacji programu robot wykonywał ruch z interpolacją po łuku?', 'TAK', 'Okrąg – C1MOVE/C2MOVE.'],
      ['Czy przy realizacji programu robot wykonywał ruch z interpolacją liniową?', 'TAK', 'Boki trójkąta – LMOVE.'],
      ['Czy podczas ruchów jałowych od punktu do punktu (w interpolacji złączowej) robot poruszał się z prędkością 20 % prędkości maksymalnej?', 'TAK', 'Wytyczne zadania 112: PTP 20 %.'],
      ['Czy po zakończeniu zadania robot powrócił do pozycji początkowej?', 'TAK', 'Każdy rysunek kończy się HOME.'],
      ['Czy użyto podciśnienia do sterowania chwytaka?', 'NIE', 'Chwytak szczękowy pneumatyczny, nie przyssawka.'],
    ],
  },
};

// ---------- wzory na kartkach (u, v w mm na kartce A4 poziomo, 297×210) ----------
const PATTERNS = {
  p110: { sheet: SHEETS.p110, label: 'PLANSZA NR 2', points: P110.map(([x, y], i) => ['P' + (i + 1), P110_ORG[0] + x, P110_ORG[1] + y]),
    path: [['L', 1, 2, 3, 4, 5, 6, 7], ['C', 7, 8, 9], ['C', 9, 10, 11], ['L', 11, 12, 1]] },
  p111: { frames: [{ o: [30, 25], s: 1, name: 'UKŁAD UŻYTKOWNIKA NR 1' }], figs: [{ f: 0, square: [10, 10, 80] }, { f: 0, circle: [50, 50, 25] }] },
  p112: { frames: [{ o: [25, 20], s: 1, name: 'UKŁAD UŻYTKOWNIKA NR 1' }, { o: [272, 190], s: -1, name: 'UKŁAD UŻYTKOWNIKA NR 2' }],
    figs: [0, 1].flatMap(f => [{ f, circle: [50, 50, 35] }, { f, poly: [[50, 50 + 50 / Math.sqrt(3)], [25, 50 - 25 / Math.sqrt(3)], [75, 50 - 25 / Math.sqrt(3)]] }]) },
};
// układ użytkownika (u, v na kartce) → TRANS w układzie robota
function frameTrans(fr) { const [x, y] = paper2w(fr.o[0], fr.o[1]); return [r1(x), r1(y), PAPER.top, fr.s > 0 ? -90 : 90, 0, 0]; }

// ---------- wzorcowe rozwiązania ----------
function solution(id) {
  const P = (x, y, z) => [r1(x), r1(y), r1(z), 0, 180, 0];
  if (id === '110') {
    const pts = { d1: P(404, 209, 14.5), d2: P(366, 209, 14.5), d3: P(366, 161, 14.5), opad: P(287, -199, 110), mag: P(318, 160, 16), nrz: P(371, -200, 43) };
    PATTERNS.p110.points.forEach(([n, u, v]) => { const [x, y] = paper2w(u, v, SHEETS.p110); pts[n.toLowerCase()] = P(x, y, PAPER.top + 5); });
    return { prime: 'zad110', points: pts, programs: {
      zad110: `; ELM.08 110 – przykładowe rozwiązanie (symulator AS Trener)
; Wejścia: S1 = 1001 (X3:1), B1 = 1003 (X3:3)   Wyjścia: H1 = 1, H2 = 2, H3 = 3 (X4:1-3)
; Chwytak: 4 = chwytak ON – zamknij (X4:4), 5 = chwytak OFF – otwórz (X4:5)
; Punkty: d1..d3 detale na palecie, opad = nad magazynem opadowym,
;         mag = magazyn detalu z B1, nrz = narzędzie w magazynie, p1..p12 = plansza
SPEED 20 ALWAYS           ; automat: min. 20 % prędkości maksymalnej
SIGNAL -1, -2, -3
TOOL 1
CALL otworz
HOME
; ---------- etap 1: detale z palety ----------
FOR i = 1 TO 3
  CASE i OF
   VALUE 1:
    POINT det = d1
   VALUE 2:
    POINT det = d2
   VALUE 3:
    POINT det = d3
  END
  JAPPRO det, 60          ; nad detal – ruch złączowy (PTP)
  LMOVE det               ; zjazd liniowy
  CALL zamknij
  LDEPART 60
  IF i < 3 THEN
    JAPPRO opad, 40       ; detale 1 i 2 → magazyn opadowy
    LMOVE opad
    CALL otworz
    LDEPART 40
  ELSE
    JAPPRO mag, 50        ; detal 3 → magazyn detalu obrabianego (B1)
    LMOVE mag
    CALL otworz
    LDEPART 50
  END
END
; czujnik B1 sprawdzany instrukcją warunkową
TWAIT 0.5
IF SIG(1003) THEN
  SIGNAL 1, 3             ; H1 i H3 ON
ELSE
  PRINT "B1 nie wykryl detalu!"
  HALT
END
; ---------- etap 2: narzędzie i tor na planszy ----------
JAPPRO nrz, 60
LMOVE nrz
CALL zamknij
LDEPART 60
TOOL ${PEN_TOOL}       ; TCP = koniec narzędzia
JAPPRO p1, 10             ; PTP nad planszę (koniec narzędzia 1 cm nad P1)
LMOVE p1
LMOVE p2
LMOVE p3
LMOVE p4
LMOVE p5
LMOVE p6
LMOVE p7
SIGNAL 2                  ; H2 ON w P7
SWAIT 1001                ; czekaj na S1
SIGNAL -1, -3             ; H1 i H3 OFF
C1MOVE p8                 ; łuk P7-P8-P9
C2MOVE p9
C1MOVE p10                ; łuk P9-P10-P11
C2MOVE p11
LMOVE p12
LMOVE p1
LDEPART 30
TOOL 1
JAPPRO nrz, 60            ; odłożenie narzędzia
LMOVE nrz
CALL otworz
LDEPART 60
SIGNAL -2
HOME
`,
      otworz: `; chwytak OFF – otwórz (X4:5)\nSIGNAL -4, 5\nTWAIT 0.4\n`,
      zamknij: `; chwytak ON – zamknij (X4:4)\nSIGNAL -5, 4\nTWAIT 0.4\n`,
    } };
  }
  if (id === '111') {
    // punkty uczone na kartce: P0 = początek układu, P1 = na osi X, P2 = na osi Y (pół milimetra nad kartką),
    // P3 = wysoko nad środkiem kartki (niżej niż HOME)
    const [o, ax, ay] = [[30, 25], [130, 25], [30, 125]].map(([u, v]) => paper2w(u, v));
    const z = PAPER.top + 0.5;
    return { prime: 'egzamin', points: { p0: P(o[0], o[1], z), p1: P(ax[0], ax[1], z), p2: P(ay[0], ay[1], z), p3: P(PAPER.x, PAPER.y, 150) }, programs: {
      egzamin: `; ==========================================================
; ELM.08 zadanie 111 - program EGZAMIN
; Kwadrat 80x80 i okrag fi 50 w ukladzie uzytkownika nr 1
; ----------------------------------------------------------
; Punkty uczone:
;   P0 - poczatek ukladu na kartce (0,0), tuz nad kartka
;   P1 - punkt na osi X ukladu (dalej od P0)
;   P2 - punkt na osi Y ukladu (na wprost)
;   P3 - nad srodkiem kartki, nizej niz HOME
; Sygnaly (schemat CKE): S1 = 1001 (X3:1)
;   H1 = 1 (X4:1), H2 = 2 (X4:2)  [3 i 4 to H3 i chwytak]
; ==========================================================

; ---------- ustawienia ----------
TOOL ${PEN_TOOL}       ; TCP = koniec pisaka
PODNIESIENIE = 0                 ; 0 = rysowanie, 5 = test 5 mm nad kartka
S1 = 1001                        ; przycisk start
H1 = 1                           ; lampka - kwadrat
H2 = 2                           ; lampka - okrag

; ---------- uklad uzytkownika nr 1 ----------
POINT poczatek = FRAME(p0, p1, p2, p0)

; ---------- punkty kwadratu 80x80 ----------
POINT kw1 = poczatek + TRANS(10, 10, PODNIESIENIE, 0, 0, 0)
POINT kw2 = poczatek + TRANS(10, 90, PODNIESIENIE, 0, 0, 0)
POINT kw3 = poczatek + TRANS(90, 90, PODNIESIENIE, 0, 0, 0)
POINT kw4 = poczatek + TRANS(90, 10, PODNIESIENIE, 0, 0, 0)

; ---------- punkty okregu (srodek 50,50, r = 25) ----------
POINT okrag1 = poczatek + TRANS(25, 50, PODNIESIENIE, 0, 0, 0)
POINT okrag2 = poczatek + TRANS(50, 75, PODNIESIENIE, 0, 0, 0)
POINT okrag3 = poczatek + TRANS(75, 50, PODNIESIENIE, 0, 0, 0)
POINT okrag4 = poczatek + TRANS(50, 25, PODNIESIENIE, 0, 0, 0)

; ---------- orientacja pisaka jak w P1 ----------
POINT/OAT kw1 = p1
POINT/OAT kw2 = p1
POINT/OAT kw3 = p1
POINT/OAT kw4 = p1
POINT/OAT okrag1 = p1
POINT/OAT okrag2 = p1
POINT/OAT okrag3 = p1
POINT/OAT okrag4 = p1

; ---------- start ----------
SIGNAL -H1, -H2                  ; lampki zgaszone
SPEED 30 MM/S ALWAYS             ; rysowanie 30 mm/s
SPEED 15                         ; PTP 15 %
HOME

WHILE TRUE DO                    ; petla bez konca
  SWAIT S1                       ; czekaj na przycisk S1

  SPEED 15
  JMOVE p3                       ; nad srodek kartki

  ; ---------- kwadrat (H1) ----------
  SPEED 15
  LMOVE SHIFT(kw1 BY 0, 0, 20)   ; 20 mm nad pierwszym rogiem
  SIGNAL H1
  LMOVE kw1
  LMOVE kw2
  LMOVE kw3
  LMOVE kw4
  LMOVE kw1
  SIGNAL -H1
  LMOVE SHIFT(kw1 BY 0, 0, 20)   ; pisak 20 mm w gore

  ; ---------- okrag (H2) ----------
  SPEED 15
  LMOVE SHIFT(okrag1 BY 0, 0, 20)
  SIGNAL H2
  LMOVE okrag1
  C1MOVE okrag2
  C2MOVE okrag3
  C1MOVE okrag4
  C2MOVE okrag1
  SIGNAL -H2
  LMOVE SHIFT(okrag1 BY 0, 0, 20)

  SPEED 15
  HOME                           ; koniec cyklu w HOME, potem znowu SWAIT S1
END
`,
    } };
  }
  if (id === '112') {
    const [a, b] = PATTERNS.p112.frames.map(frameTrans); const s3 = 25 / Math.sqrt(3);
    return { prime: 'egzamin', points: {}, programs: {
      egzamin: `; ELM.08 112 – program EGZAMIN (przykładowe rozwiązanie, symulator AS Trener)
; Trójkąt w okręgu Ø70 w układzie użytkownika nr 1 (H1), potem nr 2 (H2).
; S1 = 1001 (X3:1), H1 = 1 (X4:1), H2 = 2 (X4:2)
h = 5                       ; 5 = test 5 mm nad kartką, 0 = rysowanie
POINT uk1 = SHIFT(TRANS(${a.join(',')}) BY 0, 0, h)   ; układ użytkownika nr 1
POINT uk2 = SHIFT(TRANS(${b.join(',')}) BY 0, 0, h)    ; układ użytkownika nr 2 (X w lewo, Y w dół)
TOOL ${PEN_TOOL}         ; TCP = koniec pisaka
SPEED 20 ALWAYS             ; PTP 20 %
SIGNAL -1, -2
HOME
WHILE TRUE DO
  SWAIT 1001                ; start cyklu przyciskiem S1
  SIGNAL 1                  ; H1 – rysunek w układzie 1
  POINT uf = uk1
  CALL figury
  SIGNAL -1
  HOME
  TWAIT 2                   ; odczekaj 2 s
  SIGNAL 2                  ; H2 – rysunek w układzie 2
  POINT uf = uk2
  CALL figury
  SIGNAL -2
  HOME
END
`,
      figury: `; trójkąt równoboczny (bok 50) wpisany w okrąg Ø70, środek (50,50) w układzie uf
POINT dol = TRANS(0,0,0,0,180,0)
SPEED 20 ALWAYS
JAPPRO uf + TRANS(50,${r1(50 + 2 * s3)},0) + dol, 20
SPEED 30 MM/S ALWAYS
LMOVE uf + TRANS(50,${r1(50 + 2 * s3)},0) + dol
LMOVE uf + TRANS(25,${r1(50 - s3)},0) + dol
LMOVE uf + TRANS(75,${r1(50 - s3)},0) + dol
LMOVE uf + TRANS(50,${r1(50 + 2 * s3)},0) + dol
LDEPART 20                  ; pisak 20 mm w górę
SPEED 20 ALWAYS
JAPPRO uf + TRANS(15,50,0) + dol, 20
SPEED 30 MM/S ALWAYS
LMOVE uf + TRANS(15,50,0) + dol
C1MOVE uf + TRANS(50,85,0) + dol
C2MOVE uf + TRANS(85,50,0) + dol
C1MOVE uf + TRANS(50,15,0) + dol
C2MOVE uf + TRANS(15,50,0) + dol
LDEPART 20
SPEED 20 ALWAYS
RETURN
`,
    } };
  }
  return null;
}
if (typeof module !== 'undefined') module.exports = { TASKS, TASK_IO, PATTERNS, PAPER, SHEETS, sheetOf, paper2w, solution, frameTrans };
