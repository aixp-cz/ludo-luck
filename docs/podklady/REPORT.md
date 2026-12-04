# REPORT — Člověče, nezlob se: je to opravdu jen o kostce?

Experiment 4. 12. 2026, 12:34–13:34. Stránky: `docs/index.html` (popularizační shrnutí s jednou ukázkou, vzniklo po experimentu) a `docs/hra.html` (hratelná deska, rádce, stůl a podrobný článek; během experimentu se jmenovala `index.html`).

## Co jsem si vybral a proč

První návrh (u které planety by Kepler našel elipsu) zadavatel odmítl jako příliš vědecký a abstraktní. Druhý návrh vyšel z jeho požadavku na něco, co lidi baví: hru, kterou hrál každý a o které se u stolu tvrdí dvě věci — že je to čistá náhoda a že se má vyhazovat. Obojí jde rozhodnout simulací a sonda před návrhem ukázala, že v datech signál je (styly se lišily od 1 % do 42 % výher).

## Co vzniklo

- **`docs/engine.js`** — pravidla hry se sedmi přepínatelnými domácími pravidly a jedenácti „povahami“ hráčů. Tentýž soubor běží v simulacích i na stránce. 15 testů (`node sim/test.js`).
- **`docs/hra.html`** — hratelná deska proti třem botům, rádce, který u každého tahu odhadne šanci na výhru a přizná, když tahy nerozliší, „stůl“, kam si čtenář posadí vlastní čtveřici povah a nechá ji odehrát až 50 000 partií, a článek s výsledky a grafy.
- **`sim/`** — experimenty (`experiments.js`, `rollout.js`, `rollout2.js`, `why.js`, `tune-variants.js`, `no-three-tries.js`, `selfplay.js`) a jejich výstupy v JSON. Texty a grafy stránky skládá `make-page-data.js` přímo z těchto souborů, čísla se ručně nepřepisují.
- Odehráno asi 16,8 milionu partií.

## Co vyšlo

Všechna procenta jsou podíly výher jednoho hráče u stolu se třemi „vůdci“ (táhnou vždy figurkou nejvíc vpředu), pokud není řečeno jinak. Čistá náhoda = 25 %. V závorce 95% interval spolehlivosti.

1. **Hra se dá spolehlivě prohrát.** Kdo táhne vždy nejzadnější figurkou, vyhraje 0,73 % partií (±0,07); kdo drží figurky pohromadě, 1,22 %; kdo tahy losuje, 10,25 %. Opatrný hráč je vyhozen 7,9krát za partii, jeho soupeři 2,9krát.
2. **Chytrostí se skoro nedá vyhrát.** Osm rozumných povah leží mezi 21,4 a 27,2 %. Nejlepší nalezená strategie (vážené hodnocení tahů, váhy vyladěné evolucí) má 27,16 % (±0,16) na 300 000 partiích, které ladění nevidělo. U stolu by se takový rozdíl dal poznat až po zhruba 1 600 partiích.
3. **Vyhazování pomáhá o necelý bod.** Vyhazovač 25,87 % (±0,19), pacifista 23,45 % (±0,34). Vyhodit jde jen v 8,1 % rozhodnutí a vůdce v takové situaci často vyhodí taky.
4. **Kdo začíná, má 25,7 %, čtvrtý na tahu 24,4 %.**
5. **Partie má kolem 380 hodů kostkou** (9 z 10 partií mezi 273 a 520). Čtyři opatrní hráči potřebují průměrně 682 hodů, rekord byl 2 445.
6. **Z domácích pravidel mění hru jen povinné nasazení na šestku:** 474 hodů místo 384 a 38 vyhození místo 16, protože na okruhu stojí průměrně 5,1 figurky místo 3,6. Hra bez tří pokusů je kratší (311 hodů). Ostatní pravidla délku mění nejvýš o jednotky procent.
7. **Hráč, který počítá, prohrává.** Hráč, který před každým tahem dohraje 60 partií na každou možnost a vezme tu nejúspěšnější, vyhrává 20,1 % (±0,6) — méně než vůdce. Chyba to není: stejný program bez dohrávek dává 27,0 % (±0,4). Příčina je šum: tahy se liší méně, než kolik 60 dohrávek rozezná, a hráč pak vybírá naslepo. Když se od stroje odchýlí jen při průkazném rozdílu (200 dohrávek, 2,5 směrodatné chyby), udělá to v 0,7 % rozhodnutí a vyhrává 27,3 % (±1,0), tedy stejně jako stroj.

8. **Bez tří pokusů je to jiná hra.** Stroj jsem nechal vyladit zvlášť pro každé domácí pravidlo (120 000 ověřovacích partií na variantu). Osm variant z devíti dává vyladěnému stroji 26,2–29,9 %. Při hře bez tří pokusů má 41,2 % (±0,3). Ověřil jsem, odkud to je: bez tří pokusů čeká hráč bez figurky na okruhu na šestku jediným hodem za kolo, takže pravidlo „táhni tím vpředu“ je tam špatné. Prostý nasazovač má mezi třemi vůdci 33,0 % (při základních pravidlech 21,4 %), vůdce mezi třemi nasazovači 19,0 %. Číslo 41 % tedy z velké části měří slabost vůdců. Poctivější míra dovednosti je vyladěný stroj mezi třemi nasazovači: 30,3 % (±0,5), stále nejvíc ze všech variant.
9. **Mezi stejně dobrými hráči rozhoduje zase kostka.** Stroj laděný proti třem kopiím sebe sama získal při základních pravidlech 25,23 % (±0,22), tedy nic průkazného, a bez tří pokusů 26,49 % (±0,22), tedy 1,5 bodu (150 000 ověřovacích partií, kontrola startovních vah 24,98 a 25,06 %). Výhoda v bodě 8 je výhoda hráče, který zná správné pravidlo palce, nad hráčem, který ho nezná.

## Co nefungovalo a kde jsem se mýlil

- **Sonda před návrhem byla zavádějící v pointě.** Z 12 000 partií vyšlo vůdce 42,0 % a vyhazovač 42,0 % a já jsem zadavateli nabídl „vyhazovat se nevyplácí“ jako kandidáta na pointu. Na 200 000 partiích vyhazování pomáhá, o 0,9 bodu. Pointa se přesunula jinam.
- **Rádce v první verzi tvrdil víc, než věděl.** Ukazoval procenta z 300 dohrávek a hlásil „shodu se strojem“, přestože rozdíly mezi tahy byly pod šumem. Přišlo se na to až měřením v bodě 7; rádce je přepsaný (společná náhodná čísla pro všechny tahy, párový test, štítek „nelze rozlišit“).
- **Pořadí experimentů.** Turnaj povah a tabulka proti vůdcům běžely dřív než ladění stroje, takže v souboru `results.json` má `machine` v těchto dvou tabulkách ještě nevyladěné váhy (24,99 %). Stránka bere vyladěný stroj z ověření; smíšený turnaj na stránce není.
- **Grafy na mobilu** přetékaly a ořezávaly popisky; opraveno po kontrole na šířce 375 px.
- Subagent stavějící stránku neměl prohlížeč (oprávnění mu nedovolila spustit server). Stránku jsem proto ověřoval sám přes Playwright.

## Co ověřené není

- **Nejlepší možná hra.** Při základních pravidlech vím jen, že nic ze zkoušeného nevyhrává o mnoho častěji než čtvrtinu partií. Test s průkaznými odchylkami má interval ±1,0 bodu, takže zisk do jednoho bodu nevylučuje.
- **Lidé.** Povahy jsou pevná pravidla. Skutečný hráč je střídá, chybuje z nepozornosti a mstí se.
- **Minuty.** Převod hodů na čas stojí na mém odhadu osmi sekund na hod.
- **Novost.** České zdroje, které jsem našel, mají jen slovní rady. Anglickou a německou literaturu o Ludu a Mensch ärgere dich nicht jsem neprohledával; podobné simulace tam nejspíš existují.
- **Stránka:** naživo jsem neklikal verdikt „Trefa“, volbu 3 000 dohrávek, tlačítko „Zastavit“ u stolu ani ovládání klávesnicí. Tmavý režim jsem viděl jen na horní části stránky.
- **Stroj na stránce** má zvláštní váhy jen pro hru bez tří pokusů (doplněno ve 13:10, ověřeno: 41,4 % proti třem vůdcům). U ostatních domácích pravidel hraje s vahami pro základní pravidla. Nové spuštění `experiments.js` by proto u variant bez tří pokusů dalo jiná čísla než uložený `results.json`.
- **Počet partií** uváděný na stránce (16,77 milionu) nezahrnuje ladění podle pravidel; skutečný počet je vyšší.

## Čemu bych se věnoval další hodinu

0. **Hra bez tří pokusů.** Je to jediná varianta, kde se ukázal prostor pro dovednost. Jedno kolo ladění proti sobě samému přidalo 1,5 bodu; opakovat ho, dokud se zisk nezastaví, a zjistit, kde je strop.
1. **Horní mez dovednosti pořádně:** silnější hráč (hlubší prohledávání s průměrováním přes hody místo dohrávek, nebo učení hrou proti sobě) a dost partií na interval ±0,3 bodu. Odpověď „víc než 28 % to nejde“ by byla silnější než „nenašel jsem nic lepšího“.
2. **Dva a tři hráči, spojenectví.** U stolu se lidé domlouvají proti vedoucímu. Kolik získá dvojice, která se navzájem nevyhazuje?
3. **Lidská data:** nechat čtenáře hrát a ukládat (lokálně) jejich tahy; z toho povahu „člověk“ a její umístění v tabulce.
4. **Rešerše** anglické a německé literatury, aby bylo jasné, co z toho je nové.
