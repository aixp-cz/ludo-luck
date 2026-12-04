# JOURNAL

Experiment: **Člověče, nezlob se — je to opravdu jen o kostce?**
Start realizace: 4. 12. 2026, 12:34. Konec nejpozději 13:34.

## Před schválením

- `KICKOFF2.md` v pracovním adresáři chyběl, zadání a `ABOUT_ME.md` jsem vzal z `..\_mustr\`.
- 1. návrh: „Kdyby Kepler dostal jinou planetu“ (u které planety by elipsa vylezla z Tychonova šumu). Sonda vyšla (Mars 8,96′, Jupiter 2,26′, Saturn 3,05′), ale zadavatel odmítl: „Moc vědecký a abstraktní. Něco, co bude lidi bavit.“
- 2. návrh: Člověče, nezlob se. Sonda v Pythonu (12 000 partií, 4 styly): vůdce 42,0 %, vyhazovač 42,0 %, náhodný 15,1 %, opatrný 0,9 %; výhoda prvního na tahu 25,7 % vs. 24,2 %. Schváleno.
- České zdroje nabízejí jen slovní rady. Anglické/německé (Ludo, Mensch ärgere dich nicht) jsem před návrhem neprohledával.

## 12:34 — plán

Rozhodnutí: jeden engine v JavaScriptu (`docs/engine.js`), který poběží v Node pro simulace i v prohlížeči pro hratelnou stránku. Důvod: čísla na stránce a soupeř, proti kterému čtenář hraje, budou z téhož kódu.

Pořadí: (1) engine + testy — subagent Sonnet; (2) souběžně experimenty (Sonnet) a stránka (Opus); (3) já: kontrola čísel, REPORT.

Podezření ze sondy k ověření: rovnost vůdce = vyhazovač může být artefakt (oba táhnou skoro stejně).
## 12:37 — engine hotov

Subagent (Sonnet) dodal `docs/engine.js`, `sim/test.js`, `sim/bench.js` za necelé 2 minuty. 15 testů prochází (spustil jsem je i sám). Bench: 19 000 partií/s, 4× vůdce = průměr 211 kol, výhry podle pořadí 26,4 / 25,1 / 24,3 / 24,3 %.

Engine jsem přečetl celý. Pravidla odpovídají zadání: nasazení jen na 6, nasazením lze vyhodit, přesný hod do domečku, tři pokusy bez figurky na okruhu, po šestce znovu. Rozhodnutí subagenta, která přijímám: `danger` nepočítá soupeře, který by hodem došel do svého domečku; mstitel vyhodí cizího jen tehdy, když nemá jiný tah.

Souběžně běží: stránka (Opus), experimenty (Sonnet, 8 experimentů, průběžný zápis do `docs/results.js`).

## 12:40 — stránka hotova, ověřena v prohlížeči

Subagent (Opus) dodal `docs/index.html`, `app.js`, `style.css`; prohlížeč sám neměl (file:// zakázáno, server mu oprávnění nepovolila). Pustil jsem `python -m http.server` a ověřil přes Playwright: stránka se načte bez chyb (jen chybějící favicon), odehrál jsem 12 tahů skriptem, log i rádce fungují, na šířce 375 px nic nepřetéká.

Moje zásahy: popisek šance na figurce zvětšen z 10 na 17 jednotek SVG (na mobilu vycházel asi 5 px); perex sjednocen na tykání, protože hra tyká.

## 12:42 — experimenty hotovy (16,64 mil. partií, 147 s)

Subagent (Sonnet): `sim/experiments.js`, `sim/results.json`. Hlavní čísla (95% CI):

- Proti 3 vůdcům: vyhazovač 25,86 ±0,35; zbabělec 25,52; domácí 25,08; vůdce 25,05; mstitel 23,76; pacifista 23,45; nasazovač 21,37; náhodný 10,25; peloton 1,22; opatrný 0,73.
- Vyhazování: vyhazovač vs 3 vůdci 25,87 ±0,19 (200 000 partií); vs 3 pacifisté 28,07; pacifista vs 3 vyhazovači 22,31. Vyhození je v nabídce jen v 8,09 % rozhodnutí, vyhazovač se od vůdce liší ve 3,54 %.
- **Sonda se mýlila:** rovnost 42 : 42 byla šum z 12 000 partií. Vyhazování pomáhá, o necelý bod.
- Ladění stroje ((1+7) evoluce, 66 generací): 25,03 → 27,16 ±0,16 proti 3 vůdcům na čerstvých 300 000 partiích.
- Začínající: 25,70 / 25,17 / 24,72 / 24,42.
- Délka: 384 hodů (stroje), 345 (vůdci), 682 (opatrní, maximum 2445).
- Pravidla: povinné nasazení 474 hodů a 38,3 vyhození (základ 384 a 16,4); bez tří pokusů 311 hodů; všechno přísné 563 hodů a 51,6 vyhození.

Pozor na past v datech: v experimentech 1 a 2 hrál `machine` ještě s původními vahami (ladění je až čtvrté). Do grafu na stránce proto beru vyladěný stroj z ověření, ne z tabulky `vsLeaders`.

**Změna pointy.** Čekal jsem „vyhazovat se nevyplácí“. Skutečný nález je jiný a podle mě lepší: hra se dá spolehlivě prohrát (opatrný 0,7 %), ale skoro nejde vyhrát chytrostí — osm rozumných stylů leží mezi 21 a 27 %.

## 12:44 — dvě rozhodnutí

1. Slabina: „stroj“ je jen vážené pravidlo, 27 % není horní mez dovednosti. Zadal jsem čtvrtému subagentovi (Sonnet) hráče, který každý tah propočítá dohrávkami (`sim/rollout.js`), stejně jako rádce na stránce. Odpoví na otázku, kolik se dá přemýšlením získat, a zároveň na to, zda má cenu rádce poslouchat.
2. Texty stránky generuje `sim/make-page-data.js` přímo z JSON s výsledky, aby se čísla nepřepisovala ručně. Texty jsem psal sám.

## 12:46 — ověření dvou vysvětlení (`sim/why.js`, 20 000 partií na řádek)

- Proč opatrný propadá: je vyhozen 7,86krát za partii, vůdci u stejného stolu 2,95krát.
- Proč povinné nasazení zvedá vyhazování: na okruhu stojí průměrně 5,11 figurky místo 3,60; 6,57 vyhození za partii zasáhne figurku na vlastním startu (základ 0,77). Subagent to jen předpokládal, teď je to změřené.
- Opravil jsem radu v textu („nenechávejte figurky stát na okruhu“ z dat neplynulo).

## 12:48 — sekce „Posaďte ke stolu vlastní čtveřici“

Rozhodnutí: zbylý čas dát tomu, co čtenáře baví, ne dalším tabulkám. Subagent (Sonnet) přidal do stránky stůl, kam si čtenář posadí čtyři povahy, zvolí pravidla a nechá v prohlížeči odehrát 2 až 50 tisíc partií. Ověřil jsem v prohlížeči: výchozí čtveřice dala vůdce 32,1 %, vyhazovač 33,9 %, opatrný 0,6 %, stroj 33,4 %.

Moje opravy po kontrole na 375 px: popisky hodnot v grafech přetékaly přes okraj (scrollWidth 421) a u dlouhých sloupců se ořezávaly („51,6“ → „1,6“). Popisek je teď vždy vpravo od sloupce a má vyhrazené místo; stránka nepřetéká. Jednotka „vyhození“ v grafu zkrácena na „×“.

## 12:52 — překvapení: hráč, který počítá, prohrává

`sim/rollout.js` (Sonnet, 76 000 partií, 511 s): hráč, který před každým tahem dohraje 60 partií na každou možnost a vezme tu nejúspěšnější, vyhrává proti 3 vůdcům **20,09 % ±0,59**; s 15 dohrávkami 18,78 % ±0,35; proti 3 strojům 18,44 % ±0,78. Je horší než vůdce (25 %) i než stroj (27,2 %), jehož pravidlem dohrávky hraje. Od stroje se liší ve 42,9 % rozhodnutí.

Kód jsem přečetl, chybu nevidím (navázání uprostřed tahu, společné seedy pro všechny tahy, počítání výher). Hypotéza: rozdíl mezi dvěma tahy je menší než šum odhadu z 60 dohrávek, takže hráč vybírá skoro naslepo a remízy padají na první tah v seznamu. Neověřeno.

Důsledek, který nejde přejít: rádce na stránce dělá totéž (300 dohrávek) a tváří se, že nejlepší tah zná.

Rozhodnutí:
1. Rozhodující test (`sim/rollout2.js`, Sonnet): H — odchýlit se od stroje jen při průkazném rozdílu (párově, 2,5 SE, N=200); T — remízy ve prospěch stroje; K — kontrola harnessu bez dohrávek, musí vyjít 27,2 %.
2. Rádce na stránce přepsat (Sonnet), aby ukazoval ± a rozlišoval „jasné“ a „nerozhodné“ tahy.

## 12:57 — rádce přepsán

Subagent (Sonnet): společné seedy pro všechny tahy, párový test, štítky „nejlepší“ / „nelze rozlišit“, u procent ±, skóre zvlášť pro jasná a nerozhodná rozhodnutí. Jeho test: z 15 rozhodnutí 12 nerozhodných; při 300 dohrávkách všech 8 nerozhodných, při 1000 dohrávkách 3 jasná ze 7. V prohlížeči jsem ověřil, že se rádce zobrazuje a stránka běží bez chyb. Neověřeno naživo: verdikt „Trefa“, 3000 dohrávek, klávesnice.

## 12:58 — rozhodující test: šum, ne chyba

`sim/rollout2.js` (Sonnet, 301 s):

- K (stejný harness, bez dohrávek): 26,97 % ±0,43 na 40 012 partiích. Odpovídá stroji (27,16 %), harness je v pořádku.
- H (odchýlit se jen při průkazném rozdílu, N=200): 27,32 % ±1,02 na 7 309 partiích; odchýlení v 0,66 % ze 104 697 rozhodnutí.
- T (N=60, při rozdílu pod 4 výhry hrát jako stroj): 25,70 % ±0,91. Většinu propadu na 20 % tedy dělalo slepé rozhodování skoro-remíz.

Závěr: dohrávky v této hře nepřidávají nic měřitelného (do ±1 bodu). Rozdíly mezi tahy jsou většinou pod šumem. To je druhá polovina hlavního nálezu a zároveň důvod, proč rádce na stránce píše „nelze rozlišit“. Do stránky doplněno přes generátor textů.

## 12:59 — čím pokračovat (zbývá 35 min)

Zvažoval jsem: (a) silnější hráč pro horní mez dovednosti — za 30 minut bych nedostal interval pod ±1 bod, nechávám do „další hodiny“; (b) dva až tři hráči — engine je jen pro čtyři; (c) vyladit stroj zvlášť pro každé domácí pravidlo. Volím (c): data k tomu sama vedou (bez tří pokusů měl stroj 31,1 %, při povinném nasazení 25,4 %) a odpověď „při kterých pravidlech záleží na hlavě“ je pro čtenáře použitelná. Zadáno subagentovi (Sonnet, `sim/tune-variants.js`). Mezitím jsem napsal `REPORT.md`.

## 13:07 — ladění podle pravidel: bez tří pokusů je to jiná hra

`sim/tune-variants.js` (Sonnet, 398 s, 120 000 ověřovacích partií na variantu, vždy 1 vs 3 vůdci): vyladěný stroj má bez tří pokusů 41,16 ±0,28; šestka nehází znovu 29,95; bezpečný start 28,75; povinné nasazení 27,49; základ 27,34; uvolnění startu 26,60; povinné vyhození 26,40; zákaz přeskakování 26,36; všechno přísné 26,23. Žádné přeučení (vyladěný nikde není horší než výchozí o víc než šum).

41 % mi přišlo podezřele mnoho. Ověřil jsem sám (`sim/no-three-tries.js`, 40 000 partií na řádek): nasazovač vs 3 vůdci 33,01; vyladěný vs 3 nasazovači 30,29; vůdce vs 3 nasazovači 18,97; vůdce vs 3 vyladění 18,39. Vysvětlení: bez tří pokusů čeká hráč bez figurky na okruhu na šestku jediným hodem za kolo a vůdce má venku často jedinou figurku. Váhy to potvrzují: nasazení 3,25 (základ 1,87), postup −0,18 (základ 1,80).

Výklad: 41 % z velké části měří slabost vůdců při tomto pravidle. Poctivější číslo je 30,3 % mezi nasazovači. I tak je to jediná varianta, kde se prostor pro dovednost ukázal. Doplněno do stránky i do REPORT; texty, které tvrdily, že hru mění jen povinné nasazení, jsem přepsal.

## 13:17 — ladění proti sobě samému a konec

Otázka: nezkresluje číslo 41 % to, že vůdci jsou bez tří pokusů slabí? `sim/selfplay.js` (Sonnet, 228 s): stroj laděný proti třem kopiím sebe sama získal při základních pravidlech 25,23 ±0,22 (kontrola 24,98), bez tří pokusů 26,49 ±0,22 (kontrola 25,06); 150 000 ověřovacích partií. Výklad: výhoda je výhoda hráče, který zná správné pravidlo palce, nad hráčem, který ho nezná. Mezi stejně dobrými hráči rozhoduje zase kostka. Doplněno do stránky jako upozornění a do REPORT jako bod 9.

Závěrečná kontrola: `node sim/test.js` 15 testů, `node --check docs/app.js` bez chyb, stránka načtena, konzole bez chyb a varování, žádná prázdná sekce, na 375 px nepřetéká. Lokální server vypnut, snímky z kontroly (`.playwright-mcp`) smazány.

Co bych příště udělal jinak: sondu před návrhem pustit na víc partiích (12 000 nestačilo na rozdíl jednoho bodu) a u každého nástroje, který něco tvrdí čtenáři (rádce), nejdřív změřit, jestli to umí.

## 13:34–13:45 — po experimentu: popularizační stránka

Na pokyn zadavatele (`/popularizuj`). Hratelná stránka přejmenována na `docs/hra.html`, nový `docs/index.html` je shrnutí pro čtenáře, který u experimentu nebyl (jeden soubor, engine vložený dovnitř, jediná ukázka: stůl se čtyřmi povahami). Postavil subagent (Opus) podle mého zadání. Přidáno `docs/podklady/` (kopie REPORT, JOURNAL a `sim/`), `docs/.nojekyll`, záhlaví s odkazem Domů a měřicí kód na obou stránkách.

Odkazy na českou Wikipedii jsem před použitím načetl: Člověče, nezlob se!, Metoda Monte Carlo, Interval spolehlivosti, Zákon velkých čísel, Genetický algoritmus. Hesla Evoluční algoritmus a Pačísí neexistují (404).

Moje kontrola: všechna čísla na stránce porovnána s REPORT a JSON; v prohlížeči na 1000 i 375 px, ukázka odehrála 10 000 partií (33,7 / 32,8 / 0,6 / 32,9 %), 21 místních odkazů vrací 200, konzole bez chyb. Opravil jsem tři věty (počet vyhození soupeřů 2,95 místo 2,9; dvě formulace silnější než data) a patičku hratelné stránky, která tvrdila „bez sledování“.

## 13:10 — kontrola stránky

Stránka načtena znovu: konzole bez chyb a varování, na 1000 px ani 375 px nepřetéká, žádná sekce výsledků nezůstala prázdná, tmavý režim funguje (viděl jsem horní část). `node sim/test.js`: 15 testů prochází. Popisek „Rolloutů na tah“ přejmenován na „Dohrávek na tah“.

Designový hook hlásí tiny-text u nadpisu v `index.html`: planý poplach (podtitul má .5em z nadpisu, nejméně 17,6 px); ponecháno bez potlačení.

Rozhodnutí na zbylých 20 minut: dát stroji na stránce váhy pro hru bez tří pokusů (subagent Haiku, úprava `engine.js`), aby čtenář, který si pravidlo přepne, hrál proti soupeři, o kterém článek píše. Hotovo ve 13:11 a ověřeno: 15 testů prochází, na čerstvém seedu stroj bez tří pokusů 41,44 %, při základních pravidlech 27,26 % (30 000 partií každé). V prohlížeči jsem pravidlo přepnul a odehrál pár tahů; hráč má jediný hod za kolo, konzole bez chyb. Důsledek pro opakovatelnost: nové spuštění `experiments.js` by u variant bez tří pokusů dalo jiná čísla než uložený `results.json`, protože `machine` tam teď hraje jinak.
