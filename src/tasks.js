// ===================== Zadania egzaminacyjne CKE ELM.08 (110, 111, 112) =====================
// Stanowisko w symulatorze odwzorowuje rysunki z arkuszy CKE (rozmieszczenie elementów na płycie 500×800 mm),
// ale odległości są dopasowane do zasięgu robota w symulatorze. Współrzędne w mm, układ robota: X do przodu, Y w lewo.
// Numeracja sygnałów (założenie): listwa X3:1..8 = wejścia robota IN8..IN15 → sygnały 1009..1016,
// listwa X4:1..8 = wyjścia robota OUT8..OUT15 → sygnały 9..16 (kontroler: IN0..IN7 = 1001..1008, OUT0..OUT7 = 1..8).
const TASK_IO = {
  in: [
    ['S1', 1009, 'X3:1 · przycisk sterowniczy NO (zielony)'],
    ['S2', 1010, 'X3:2 · przycisk sterowniczy NC (czerwony) – normalnie ON'],
    ['B1', 1011, 'X3:3 · czujnik pojemnościowy (magazyn detalu obrabianego)'],
    ['B2', 1012, 'X3:4 · czujnik pojemnościowy'],
    ['B3', 1013, 'X3:5 · czujnik optyczny'],
    ['B4', 1014, 'X3:6 · czujnik optyczny'],
    ['B5', 1015, 'X3:7 · czujnik indukcyjny'],
    ['K3', 1016, 'X3:8 · przekaźnik K3'],
  ],
  out: [
    ['H1', 9, 'X4:1 · lampka zielona'],
    ['H2', 10, 'X4:2 · lampka czerwona'],
    ['H3', 11, 'X4:3 · lampka zielona'],
    ['Y1', 12, 'X4:4 · chwytak ON – otwórz (zawór 5/2 bistabilny)'],
    ['Y2', 13, 'X4:5 · chwytak OFF – zamknij'],
    ['M+', 14, 'X4:6 · przenośnik START/STOP'],
    ['M↔', 15, 'X4:7 · przenośnik PRAWO/LEWO'],
    ['—', 16, 'X4:8 · rezerwa'],
  ],
};
// Kartka A4 leży poziomo przed robotem, środek w (330, 0). Współrzędne „na kartce” (u w prawo, v w górę,
// tak jak patrzy robot) → układ robota: X = 225 + v, Y = 148.5 − u.
const PAPER = { x: 330, y: 0, top: 3 };
const paper2w = (u, v) => [PAPER.x - 105 + v, PAPER.y + 148.5 - u];
const r1 = v => Math.round(v * 10) / 10;
// Plansza nr 2 z zadania 110 (punkty P1..P12 w mm, P12 = (0,0))
const P110 = [[0, 61], [41.4, 146.7], [73.2, 99.8], [87.7, 128], [114.2, 86.8], [128, 116.3], [166.3, 60.7], [196.6, 30.4], [135.5, 30.4], [114.2, 51.6], [93, 30.4], [0, 0]];
const P110_ORG = [50, 30]; // położenie P12 na kartce
const PEN_TOOL = 'TRANS(0,0,95)'; // pisak trzymany w połowie: koniec pisaka 40 mm pod TCP chwytaka (55 mm)

const TASKS = {
  '110': {
    title: 'Zadanie 110 – paleta, magazyny, czujnik B1 i tor na planszy',
    days: ['16.01 (dzień 1)', '19.01 (dzień 4)'],
    summary: `<p>Robot zaczyna w <b>HOME</b>, przenosi <b>2 detale</b> z palety do <b>magazynu opadowego</b>, a <b>trzeci</b> do <b>magazynu detalu obrabianego</b> z czujnikiem <b>B1</b>. Po wykryciu detalu (instrukcja warunkowa <code>IF SIG(1011)</code>) zapalają się <b>H1 i H3</b>.</p>
<p>Potem robot pobiera <b>narzędzie</b> z magazynu, przenosi je nad <b>planszę</b> (koniec narzędzia max 1 cm nad planszą) i jedzie po punktach <b>P1→P7</b>. W <b>P7</b> zapala <b>H2</b> i czeka na <b>S1</b>; po S1 gasną <b>H1 i H3</b>. Dalej <b>P7→P12</b> (łuki P7-P8-P9 i P9-P10-P11), odkłada narzędzie i wraca do <b>HOME</b>.</p>
<p>Wymagane: ruch złączowy (JMOVE), liniowy (LMOVE) i kołowy (C1MOVE/C2MOVE), programowe otwieranie/zamykanie chwytaka. Test w CHECK przy 10 %, automat min. <b>20 %</b>.</p>`,
    grip: { close: 13, open: 12 },
    lamps: { H1: 9, H2: 10, H3: 11 },
    board: 'p110',
    scene: [
      ['pallet', 160, 195, 0, 0, { name: 'Paleta (model 7)' }],
      ['cube', 190, 225, 2, 0, { name: 'Detal 1' }],
      ['cube', 130, 225, 2, 0, { name: 'Detal 2' }],
      ['cube', 130, 165, 2, 0, { name: 'Detal 3' }],
      ['wmag', 55, 200, 0, 0, { name: 'Magazyn detalu + B1 (model 20)', sig: 1011 }],
      ['drop', 60, -200, 0, 0, { name: 'Magazyn opadowy (model 12)' }],
      ['toolmag', 180, -190, 0, 0, { name: 'Magazyn narzędzi (model 19)' }],
      ['pen', 180, -190, 3, 0, { name: 'Narzędzie (model 17)' }],
      ['board', PAPER.x, PAPER.y, 0, 0, { name: 'Plansza nr 2', pattern: 'p110' }],
      ['panel', -120, -205, 0, 0, { name: 'Przyciski S1 S2 · lampki H1 H2 H3' }],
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
<p class="warn">Uwaga: w tym zadaniu na stanowisku <b>zamieniono podłączenie lampek H1 i H2</b> (H1 na X4:2, H2 na X4:1) – to celowa usterka do wykrycia. W symulatorze możesz ją „naprawić” przyciskiem poniżej.</p>`,
    grip: { close: 13, open: 12 },
    lamps: { H1: 10, H2: 9, H3: 11 }, lampsFixed: { H1: 9, H2: 10, H3: 11 },
    board: 'p111', penInGripper: true,
    scene: [
      ['board', PAPER.x, PAPER.y, 0, 0, { name: 'Kartka – wzór 111', pattern: 'p111' }],
      ['panel', -120, -205, 0, 0, { name: 'Przyciski S1 S2 · lampki H1 H2 H3' }],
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
    grip: { close: 13, open: 12 },
    lamps: { H1: 9, H2: 10, H3: 11 },
    board: 'p112', penInGripper: true,
    scene: [
      ['board', PAPER.x, PAPER.y, 0, 0, { name: 'Kartka – wzór 112', pattern: 'p112' }],
      ['panel', -120, -205, 0, 0, { name: 'Przyciski S1 S2 · lampki H1 H2 H3' }],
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
  p110: { label: 'PLANSZA NR 2', points: P110.map(([x, y], i) => ['P' + (i + 1), P110_ORG[0] + x, P110_ORG[1] + y]),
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
    const pts = { d1: P(190, 225, 14.5), d2: P(130, 225, 14.5), d3: P(130, 165, 14.5), opad: P(60, -200, 110), mag: P(55, 200, 16), nrz: P(180, -190, 43) };
    PATTERNS.p110.points.forEach(([n, u, v]) => { const [x, y] = paper2w(u, v); pts[n.toLowerCase()] = P(x, y, PAPER.top + 5); });
    return { prime: 'zad110', points: pts, programs: {
      zad110: `; ELM.08 110 – przykładowe rozwiązanie (symulator AS Trener)
; Wejścia: S1 = 1009, B1 = 1011   Wyjścia: H1 = 9, H2 = 10, H3 = 11
; Chwytak (zawór 5/2): 12 = otwórz (Y1), 13 = zamknij (Y2)
; Punkty: d1..d3 detale na palecie, opad = nad magazynem opadowym,
;         mag = magazyn detalu z B1, nrz = narzędzie w magazynie, p1..p12 = plansza
SPEED 20 ALWAYS           ; automat: min. 20 % prędkości maksymalnej
SIGNAL -9, -10, -11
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
IF SIG(1011) THEN
  SIGNAL 9, 11            ; H1 i H3 ON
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
SIGNAL 10                 ; H2 ON w P7
SWAIT 1009                ; czekaj na S1
SIGNAL -9, -11            ; H1 i H3 OFF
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
SIGNAL -10
HOME
`,
      otworz: `; chwytak: otwórz (Y1 = 12)\nSIGNAL -13, 12\nTWAIT 0.4\n`,
      zamknij: `; chwytak: zamknij (Y2 = 13)\nSIGNAL -12, 13\nTWAIT 0.4\n`,
    } };
  }
  if (id === '111') {
    const u = frameTrans(PATTERNS.p111.frames[0]);
    return { prime: 'egzamin', points: {}, programs: {
      egzamin: `; ELM.08 111 – program EGZAMIN (przykładowe rozwiązanie, symulator AS Trener)
; Kwadrat 80x80 i okrąg Ø50 w układzie użytkownika nr 1.
; S1 = 1009, H1 = 9 (X4:1), H2 = 10 (X4:2)
h = 5                       ; 5 = test 5 mm nad kartką, 0 = rysowanie
POINT uk0 = TRANS(${u.join(',')})   ; układ użytkownika nr 1 (początek na kartce)
POINT uk1 = SHIFT(uk0 BY 0, 0, h)   ; funkcja odsunięcia SHIFT
POINT dol = TRANS(0,0,0,0,180,0)    ; pisak pionowo w dół
TOOL ${PEN_TOOL}         ; TCP = koniec pisaka
SPEED 15 ALWAYS             ; PTP 15 %
SIGNAL -9, -10
HOME
WHILE TRUE DO
  SWAIT 1009                ; start cyklu przyciskiem S1
  ; ---------- kwadrat (H1) ----------
  SPEED 15 ALWAYS
  JAPPRO uk1 + TRANS(10,10,0) + dol, 20
  SIGNAL 9
  SPEED 30 MM/S ALWAYS      ; rysowanie 30 mm/s
  LMOVE uk1 + TRANS(10,10,0) + dol
  LMOVE uk1 + TRANS(90,10,0) + dol
  LMOVE uk1 + TRANS(90,90,0) + dol
  LMOVE uk1 + TRANS(10,90,0) + dol
  LMOVE uk1 + TRANS(10,10,0) + dol
  LDEPART 20                ; pisak 20 mm w górę
  SIGNAL -9
  ; ---------- okrąg Ø50 (H2) ----------
  SPEED 15 ALWAYS
  JAPPRO uk1 + TRANS(25,50,0) + dol, 20
  SIGNAL 10
  SPEED 30 MM/S ALWAYS
  LMOVE uk1 + TRANS(25,50,0) + dol
  C1MOVE uk1 + TRANS(50,75,0) + dol
  C2MOVE uk1 + TRANS(75,50,0) + dol
  C1MOVE uk1 + TRANS(50,25,0) + dol
  C2MOVE uk1 + TRANS(25,50,0) + dol
  LDEPART 20
  SIGNAL -10
  SPEED 15 ALWAYS
  HOME                      ; koniec cyklu w HOME
END
`,
    } };
  }
  if (id === '112') {
    const [a, b] = PATTERNS.p112.frames.map(frameTrans); const s3 = 25 / Math.sqrt(3);
    return { prime: 'egzamin', points: {}, programs: {
      egzamin: `; ELM.08 112 – program EGZAMIN (przykładowe rozwiązanie, symulator AS Trener)
; Trójkąt w okręgu Ø70 w układzie użytkownika nr 1 (H1), potem nr 2 (H2).
; S1 = 1009, H1 = 9, H2 = 10
h = 5                       ; 5 = test 5 mm nad kartką, 0 = rysowanie
POINT uk1 = SHIFT(TRANS(${a.join(',')}) BY 0, 0, h)   ; układ użytkownika nr 1
POINT uk2 = SHIFT(TRANS(${b.join(',')}) BY 0, 0, h)    ; układ użytkownika nr 2 (X w lewo, Y w dół)
TOOL ${PEN_TOOL}         ; TCP = koniec pisaka
SPEED 20 ALWAYS             ; PTP 20 %
SIGNAL -9, -10
HOME
WHILE TRUE DO
  SWAIT 1009                ; start cyklu przyciskiem S1
  SIGNAL 9                  ; H1 – rysunek w układzie 1
  POINT uf = uk1
  CALL figury
  SIGNAL -9
  HOME
  TWAIT 2                   ; odczekaj 2 s
  SIGNAL 10                 ; H2 – rysunek w układzie 2
  POINT uf = uk2
  CALL figury
  SIGNAL -10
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
if (typeof module !== 'undefined') module.exports = { TASKS, TASK_IO, PATTERNS, PAPER, paper2w, solution, frameTrans };
