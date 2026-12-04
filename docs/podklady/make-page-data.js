// Sestaví docs/results.js (texty + grafy pro stránku) z naměřených dat.
// Čísla v textech se berou přímo z results.json / rollout-results.json, nic se nepřepisuje ručně.
const fs = require('fs');
const path = require('path');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8'));
const WHY = JSON.parse(fs.readFileSync(path.join(__dirname, 'why-results.json'), 'utf8').replace(/^\uFEFF/, ''));
let RO = null;
try { RO = JSON.parse(fs.readFileSync(path.join(__dirname, 'rollout-results.json'), 'utf8')); } catch (e) { /* zatím není */ }

const cz = (x, d = 1) => Number(x).toFixed(d).replace('.', ',');
const int = (x) => Math.round(x).toLocaleString('cs-CZ').replace(/ /g, ' ');
const pct = (o, d = 1) => cz(o.winPct, d) + ' %';
const bar = (label, o, extra) => Object.assign({ label, value: o.winPct, ci: [o.winPct - o.ci, o.winPct + o.ci] }, extra || {});
const byId = (arr, id) => arr.find((x) => x.id === id);
const SEC_PER_ROLL = 8; // předpoklad: hod + tah + předání kostky u skutečného stolu
const minutes = (rolls) => Math.round(rolls * SEC_PER_ROLL / 60);

// Experiment vsLeaders běžel ještě s nevyladěným strojem; do grafu patří vyladěný (ověření na čerstvých partiích).
const vs = R.vsLeaders.map((s) => s.id === 'machine'
  ? Object.assign({}, s, { label: 'Stroj (vyladěný)', winPct: R.tuning.overeni.vs3Leader.winPct, ci: R.tuning.overeni.vs3Leader.ci, games: R.tuning.overeni.vs3Leader.games })
  : s);
const cap = R.capture, tun = R.tuning, ver = tun.overeni, mom = R.moments;
const V = (id) => byId(R.variants, id);
const base = V('base');

// kolik partií je potřeba, aby byl rozdíl proti 25 % vidět (95 %, jednostranně zhruba ±1,96 σ)
const gamesToSee = (p) => { const q = p / 100, d = q - 0.25; return Math.round(3.84 * q * (1 - q) / (d * d) / 10) * 10; };

const sections = {};

// ---------- 1. náhoda ----------
const sorted = vs.slice().sort((a, b) => b.winPct - a.winPct);
const sensible = ['leader', 'aggro', 'pacifist', 'deployer', 'coward', 'avenger', 'homer', 'machine'].map((id) => byId(vs, id).winPct);
sections['res-nahoda'] = {
  title: 'Je to jen náhoda? Skoro. Prohrát se ale dá i vlastní vinou',
  blocks: [
    { p: `Posadili jsme každou z jedenácti povah ke stolu se třemi „vůdci“ – hráči, kteří prostě vždy táhnou figurkou nejvíc vpředu. Kdyby rozhodovala jen kostka, vyhrál by každý čtvrtinu partií.` },
    { bars: sorted.map((s) => bar(s.label, s, { highlight: s.id === 'machine', note: s.id === 'last' ? 'táhne figurkou nejvíc vzadu' : s.id === 'swarm' ? 'drží figurky pohromadě' : undefined })),
      opts: { unit: '%', refLine: 25, refLabel: 'čistá náhoda: 25 %', max: 32 },
      caption: `Podíl výher proti třem vůdcům, ${int(vs[0].games)} partií na každou povahu (vyladěný stroj ${int(R.tuning.overeni.vs3Leader.games)}). Úsečky ukazují 95% interval spolehlivosti.` },
    { p: `Výsledek má dvě poloviny. <strong>Zkazit se to dá dokonale:</strong> kdo poctivě posouvá tu nejzadnější figurku, vyhraje ${pct(byId(vs, 'last'))} partií, tedy zhruba jednu ze ${int(100 / byId(vs, 'last').winPct)}. Kdo se snaží držet figurky pohromadě, dopadne skoro stejně (${pct(byId(vs, 'swarm'))}). I losovat, kterou figurkou táhnout, je lepší (${pct(byId(vs, 'random'))}).` },
    { p: `Proč? Opatrný má pořád všechny figurky venku a žádnou v bezpečí. Za partii je vyhozen ${cz(WHY.last.capturedPerGame, 1)}krát, jeho soupeři jen ${cz(WHY.last.leadersCapturedPerGame, 1)}krát.` },
    { p: `<strong>Vylepšit se to skoro nedá:</strong> všech osm rozumných povah se vešlo mezi ${cz(Math.min(...sensible))} a ${cz(Math.max(...sensible))} %. Nejlepší z nich, stroj s vahami vyladěnými právě proti vůdcům, má ${pct(ver.vs3Leader, 2)} – o ${cz(ver.vs3Leader.winPct - 25, 1)} procentního bodu víc než čistá náhoda. Abyste takový rozdíl u stolu vůbec poznali, museli byste spolu odehrát asi ${int(gamesToSee(ver.vs3Leader.winPct))} partií.` },
    { p: `Jediná rada, která při běžných pravidlech opravdu platí: <strong>táhněte figurkou, která je nejdál, a doveďte ji domů, než se začnete starat o další.</strong> Všechno ostatní je kostka. (Jedno domácí pravidlo to mění – viz níže.)` },
  ],
};

// ---------- 2. vyhazování ----------
sections['res-vyhazovani'] = {
  title: 'Vyplatí se vyhazovat? Ano, o jedno procento',
  blocks: [
    { p: `Vyhazovač vyhodí, kdykoli může. Pacifista nevyhodí nikdy, pokud má jiný tah. Jinak hrají oba stejně jako vůdce.` },
    { bars: [
        bar('Vyhazovač mezi třemi vůdci', cap.aggroVs3Leader),
        bar('Pacifista mezi třemi vůdci', byId(vs, 'pacifist')),
        bar('Vyhazovač mezi třemi pacifisty', cap.aggroVs3Pacifist, { highlight: true }),
        bar('Pacifista mezi třemi vyhazovači', cap.pacifistVs3Aggro),
      ],
      opts: { unit: '%', refLine: 25, refLabel: '25 %', max: 32 },
      caption: `Podíl výher, ${int(cap.aggroVs3Leader.games)} partií na řádek (pacifista mezi vůdci ${int(byId(vs, 'pacifist').games)}).` },
    { p: `Vyhazování pomáhá, ale je to drobné: proti běžným hráčům přidá ${cz(cap.aggroVs3Leader.winPct - 25, 1)} procentního bodu. Vzdát se ho úplně stojí ${cz(25 - byId(vs, 'pacifist').winPct, 1)} bodu. Největší výhodu má vyhazovač tam, kde nikdo jiný nevyhazuje (${pct(cap.aggroVs3Pacifist)}).` },
    { p: `Důvod je prostý: <strong>příležitost vyhodit přijde málokdy.</strong> Jen v ${cz(cap.disagree.captureAvailableInDecisionsPct, 1)} % situací, kdy má hráč na výběr, je mezi možnostmi vyhození. A vůdce často vyhodí taky, jen o tom nepřemýšlí – vyhazovač se od něj liší v pouhých ${cz(cap.disagree.aggroDiffersFromLeaderPct, 1)} % rozhodnutí.` },
    { p: `Být vyhozen ovšem bolí. Hráč, který přišel o figurku jako první, vyhrál jen ${pct(mom.firstCaptured)} partií; ten, kdo první vyhodil, ${pct(mom.firstCapturer)}. Vítěz za partii vyhodil v průměru ${cz(mom.avgCapturesWinner, 1)} figurky, poražený ${cz(mom.avgCapturesLoserEach, 1)}.` },
  ],
};

// ---------- 3. kdo začíná ----------
const sm = R.seat.machine;
sections['res-zacina'] = {
  title: 'Kdo začíná, má výhodu. Malou',
  blocks: [
    { bars: sm.map((s) => bar(s.seat + '. na tahu', s, { highlight: s.seat === 1 })),
      opts: { unit: '%', refLine: 25, refLabel: '25 %', max: 28 },
      caption: `Čtyři stejní hráči (stroj), ${int(sm[0].games)} partií.` },
    { p: `První na tahu vyhraje ${pct(sm[0])}, čtvrtý ${pct(sm[3])}. Rozdíl ${cz(sm[0].winPct - sm[3].winPct, 1)} procentního bodu je spolehlivě naměřený, ale u stolu ho nikdo nepozná. Hádat se o to, kdo začne, nemá cenu.` },
    { p: `Zajímavější je, co se stane po cestě: kdo jako první dostane figurku do domečku, vyhraje ${pct(mom.firstHome)} partií. Kdo jako první nasadí, jen ${pct(mom.firstDeploy)}.` },
  ],
};

// ---------- 4. délka ----------
const L = R.length;
sections['res-delka'] = {
  title: `Jedna partie: asi ${int(L.machine.rolls.mean / 10) * 10} hodů kostkou`,
  blocks: [
    { bars: [
        { label: 'Čtyři stroje', value: L.machine.rolls.mean, highlight: true },
        { label: 'Čtyři vůdci', value: L.leader.rolls.mean },
        { label: 'Čtyři náhodní', value: L.random.rolls.mean },
        { label: 'Čtyři opatrní', value: L.last.rolls.mean, note: 'táhnou nejzadnější figurkou' },
      ],
      opts: { unit: ' hodů', decimals: 0 },
      caption: `Průměrný počet hodů kostkou na partii, ${int(L.machine.games)} partií na řádek.` },
    { p: `Při osmi sekundách na hod (náš odhad, ne měření) to dělá kolem ${minutes(L.machine.rolls.mean)} minut. Devět partií z deseti se vejde mezi ${int(L.machine.rolls.p5)} a ${int(L.machine.rolls.p95)} hodů, nejkratší z ${int(L.machine.games)} měla ${int(L.machine.rolls.min)}, nejdelší ${int(L.machine.rolls.max)}.` },
    { p: `Stroj hraje déle než vůdce, nejspíš proto, že se vyhýbá nebezpečným polím (neměřili jsme to). A pokud máte dojem, že se některé partie táhnou donekonečna: čtyři opatrní hráči potřebují v průměru ${int(L.last.rolls.mean)} hodů a jejich rekord je ${int(L.last.rolls.max)} – přes ${Math.floor(minutes(L.last.rolls.max) / 60)} hodin u stolu.` },
  ],
};

// ---------- 5. domácí pravidla ----------
const vOrder = R.variants.slice().sort((a, b) => b.rollsMean - a.rollsMean);
sections['res-pravidla'] = {
  title: 'Domácí pravidla: jedno z nich hru mění, ostatní skoro ne',
  blocks: [
    { p: `U každého stolu se hraje trochu jinak. Vzali jsme základní pravidla a měnili vždy jedno.` },
    { bars: vOrder.map((v) => ({ label: v.label, value: v.rollsMean, highlight: v.id === 'base' })),
      opts: { unit: ' hodů', decimals: 0, refLine: base.rollsMean, refLabel: 'základ' },
      caption: `Průměrná délka partie čtyř strojů, ${int(base.games)} partií na variantu.` },
    { bars: vOrder.map((v) => ({ label: v.label, value: v.capturesPerGame, highlight: v.id === 'base' })),
      opts: { unit: '×', decimals: 1, refLine: base.capturesPerGame, refLabel: 'základ' },
      caption: 'Kolikrát za partii někdo někoho vyhodí.' },
    { p: `<strong>Povinné nasazení</strong> (padne šestka, musíš nasadit) hru natáhne nejvíc. Partie se protáhne z ${int(base.rollsMean)} na ${int(V('mustDeploy').rollsMean)} hodů a počet vyhození vyskočí z ${cz(base.capturesPerGame, 0)} na ${cz(V('mustDeploy').capturesPerGame, 0)}. Na okruhu stojí v průměru ${cz(WHY.onTrack.mustDeploy, 1)} figurky místo ${cz(WHY.onTrack.base, 1)}, takže se častěji potkají. Z toho ${cz(WHY.victimOnOwnStart.mustDeploy, 1)} vyhození za partii schytá figurka, která ještě stála na vlastním startu (při základních pravidlech ${cz(WHY.victimOnOwnStart.base, 1)}). Vyhazovač mezi pacifisty najednou vyhrává ${pct(V('mustDeploy').aggroVs3Pacifist)} místo ${pct(base.aggroVs3Pacifist)}.` },
    { p: `<strong>Tři pokusy na začátku</strong> hru překvapivě prodlužují: bez nich má partie jen ${int(V('threeTries').rollsMean)} hodů. Ušetřené hody jsou hlavně ty naprázdno, na okruhu je méně figurek (${cz(WHY.onTrack.threeTries, 1)} místo ${cz(WHY.onTrack.base, 1)}) a méně se vyhazuje (vyhození ${cz(V('threeTries').capturesPerGame, 0)} místo ${cz(base.capturesPerGame, 0)}).` },
    { p: `<strong>Povinné vyhazování</strong> délku nemění (${int(V('mustCapture').rollsMean)} hodů), jen smaže rozdíl mezi vyhazovačem a pacifistou – oba pak hrají stejně. Povinné uvolnění startu, zákaz přeskakování v domečku a nedotknutelný start se na číslech skoro neprojeví.` },
    { p: `Kdo hraje se všemi přísnými pravidly najednou, sedí u partie o ${Math.round((V('allStrict').rollsMean / base.rollsMean - 1) * 100)} % déle a vidí ${cz(V('allStrict').capturesPerGame, 0)} vyhození. Odtud nejspíš ten název.` },
  ],
};

// ---------- 5b. vyladění stroje pro každé pravidlo ----------
try {
  const VT = JSON.parse(fs.readFileSync(path.join(__dirname, 'variants-tuned.json'), 'utf8'));
  const NT = JSON.parse(fs.readFileSync(path.join(__dirname, 'no-three-tries-results.json'), 'utf8').replace(/^\uFEFF/, ''));
  const vt = VT.variants.slice().sort((a, b) => b.tuned.winPct - a.tuned.winPct);
  const T3 = VT.variants.find((x) => x.id === 'threeTries'), B0 = VT.variants.find((x) => x.id === 'base');
  const rest = vt.filter((x) => x.id !== 'threeTries').map((x) => x.tuned.winPct);
  sections['res-pravidla'].title = 'Domácí pravidla: jedno hru natáhne, jiné z ní dělá hru rozumu';
  sections['res-pravidla'].blocks.push(
    { p: `<strong>A při kterých pravidlech záleží na hlavě?</strong> Nechali jsme stroj vyladit zvlášť pro každé pravidlo a posadili ho mezi tři vůdce.` },
    { bars: vt.map((x) => ({ label: x.label, value: x.tuned.winPct, ci: [x.tuned.winPct - x.tuned.ci, x.tuned.winPct + x.tuned.ci], highlight: x.id === 'threeTries' })),
      opts: { unit: '%', refLine: 25, refLabel: 'čistá náhoda: 25 %' },
      caption: `Stroj vyladěný pro dané pravidlo proti třem vůdcům, ${int(B0.tuned.games)} partií na řádek.` },
    { p: `Osm variant z devíti skončilo mezi ${cz(Math.min(...rest), 1)} a ${cz(Math.max(...rest), 1)} %. Jedna vyčnívá: <strong>když se nehraje na tři pokusy, vyhrává vyladěný stroj ${cz(T3.tuned.winPct, 1)} % partií.</strong>` },
    { p: `Důvod: kdo bez tří pokusů přijde o poslední figurku na okruhu, čeká na šestku jediným hodem za kolo. Rada „táhni tím vpředu“ tu přestává platit – vůdce má ve hře často jedinou figurku a pak dlouho stojí. Prostý nasazovač, který při základních pravidlech prohrával (${pct(byId(vs, 'deployer'))}), tady mezi třemi vůdci vyhrává ${pct(NT.deployerVs3Leader)}. Vůdce mezi třemi nasazovači spadne na ${pct(NT.leaderVs3Deployer)}.` },
    { p: `A není to jen o nasazování: vyladěný stroj vyhrává i mezi třemi nasazovači (${pct(NT.tunedVs3Deployer)}). Nasazení a vyhození si cení víc než postupu vpřed. <strong>Kdo chce Člověče, ve kterém se dá hrát dobře a špatně, ať škrtne tři pokusy.</strong>` },
  );
  try {
    const SP = JSON.parse(fs.readFileSync(path.join(__dirname, 'selfplay-results.json'), 'utf8'));
    sections['res-pravidla'].blocks.push(
      { p: `Jedno upozornění, aby to nevyznělo líp, než to je. Ta výhoda je výhoda toho, kdo ví, jak se při daných pravidlech hraje, nad tím, kdo to neví. Když jsme stroj nechali ladit proti třem stejně dobrým kopiím sebe sama, získal při základních pravidlech ${cz(SP.A.tuned.winPct - 25, 1)} bodu a bez tří pokusů ${cz(SP.B.tuned.winPct - 25, 1)} bodu (${int(SP.A.tuned.games)} partií, ±${cz(SP.A.tuned.ci, 1)}). Jakmile všichni u stolu hrají rozumně, rozhoduje zase kostka.` },
    );
  } catch (e) { console.log('selfplay výsledky nejsou:', e.message); }
} catch (e) { console.log('varianty s laděním nejsou:', e.message); }

// ---------- 6. stroj ----------
const wNames = { progress: 'postup o hod', capture: 'vyhození soupeře', captureValue: 'jak daleko byla vyhozená figurka', deploy: 'nasazení nové figurky', home: 'vstup do domečku', dangerAfter: 'ohrožení na cílovém poli', dangerBefore: 'ohrožení na výchozím poli', lead: 'figurka je vpředu', leaveStart: 'odchod ze startovního pole' };
const wRows = Object.keys(tun.doladeneVahy).map((k) => `<tr><td>${wNames[k] || k}</td><td style="text-align:right">${cz(tun.puvodniVahy[k], 2)}</td><td style="text-align:right"><strong>${cz(tun.doladeneVahy[k], 2)}</strong></td></tr>`).join('');
const strojBlocks = [
  { p: `Stroj, proti kterému hrajete nahoře, každému možnému tahu přidělí body podle devíti kritérií a zahraje ten nejlepší. Váhy jsme nechali vyladit počítač: ${tun.generaci} generací pokusů a omylů, v každé ${int(tun.fitnessPartii)} partií proti třem vůdcům.` },
  { html: `<table class="res-table"><thead><tr><th style="text-align:left">Za co stroj dává body</th><th style="text-align:right">odhad od stolu</th><th style="text-align:right">po vyladění</th></tr></thead><tbody>${wRows}</tbody></table>` },
  { p: `Ladění posílilo dvě věci: táhnout figurkou vpředu a <strong>nestoupat na pole, kde hrozí vyhození</strong> (${cz(tun.puvodniVahy.dangerAfter, 2)} → ${cz(tun.doladeneVahy.dangerAfter, 2)}). Utíkat z ohroženého pole se naopak ukázalo jako zbytečné (váha klesla k nule) a odcházet ze startu jako mírně škodlivé.` },
  { bars: [
      bar('Vyladěný stroj mezi třemi náhodnými', ver.vs3Random),
      bar('Vyladěný stroj mezi třemi vůdci', ver.vs3Leader, { highlight: true }),
      bar('Vyladěný stroj mezi třemi vyhazovači', ver.vs3Aggro),
      bar('Stroj před laděním mezi třemi vůdci', ver.puvodniStrojVs3Leader),
    ],
    opts: { unit: '%', refLine: 25, refLabel: '25 %' },
    caption: `Ověření na ${int(ver.vs3Leader.games)} čerstvých partiích, které ladění nevidělo.` },
  { p: `Náš odhad vah „od stolu“ nebyl lepší než prosté pravidlo vůdce (${pct(ver.puvodniStrojVs3Leader, 2)}). Teprve vyladění přidalo ${cz(ver.vs3Leader.winPct - ver.puvodniStrojVs3Leader.winPct, 1)} bodu.` },
];
let RO2 = null;
try { RO2 = JSON.parse(fs.readFileSync(path.join(__dirname, 'rollout2-results.json'), 'utf8')); } catch (e) { /* zatím není */ }
if (RO && RO.results && RO.results.A) {
  const A = RO.results.A, C = RO.results.C;
  const rb = (label, o, extra) => Object.assign({ label, value: o.winPct, ci: [o.winPct - o.ci95HalfWidthPp, o.winPct + o.ci95HalfWidthPp] }, extra || {});
  const rows = [rb(`Počtář, ${A.N} dohrávek na tah`, A), rb(`Počtář, ${C.N} dohrávek na tah`, C)];
  strojBlocks.push(
    { p: `<strong>A co hráč, který opravdu počítá?</strong> Rádce u desky nahoře každý možný tah vyzkouší: partii mnohokrát dohraje do konce a spočítá, jak často by s ním hráč vyhrál. Nechali jsme takhle odehrát celé partie – před každým rozhodnutím ${A.N} dohrávek na každý tah a pak ten s nejvíc výhrami.` },
    { p: `Čekali jsme nejsilnějšího hráče. Vyšel <strong>nejslabší z rozumných</strong>: ${cz(A.winPct, 1)} % proti třem vůdcům, méně než čtvrtina. Od stroje se přitom lišil ve ${cz(A.disagreeMachinePct, 0)} % rozhodnutí.` },
  );
  if (RO2 && RO2.results && RO2.results.H) {
    const H = RO2.results.H, T = RO2.results.T, K = RO2.results.K;
    rows.push(rb(`Počtář, který věří jen jasným rozdílům (${H.N} dohrávek)`, H, { highlight: true }));
    if (T) rows.push(rb(`Počtář, ${T.N} dohrávek, při nejistotě hraje jako stroj`, T));
    if (K) rows.push(rb('Stroj bez počítání (kontrola)', K));
    const diff = H.winPct - K.winPct, tol = H.ci95HalfWidthPp + K.ci95HalfWidthPp;
    const verdict = diff > tol
      ? `Pomohlo to: ${cz(H.winPct, 1)} % proti ${cz(K.winPct, 1)} % u stroje bez počítání. Počítání tedy něco přidá, ale jen tam, kde je rozdíl mezi tahy opravdu vidět.`
      : diff < -tol
        ? `Ani to nepomohlo: ${cz(H.winPct, 1)} % proti ${cz(K.winPct, 1)} % u stroje bez počítání.`
        : `Výsledek: ${cz(H.winPct, 1)} % proti ${cz(K.winPct, 1)} % u stroje bez počítání – v rámci chyby měření stejně. Počítání nepřidalo nic měřitelného.`;
    strojBlocks.push(
      { bars: rows, opts: { unit: '%', refLine: 25, refLabel: '25 %', max: 32 },
        caption: `Proti třem vůdcům. Partií: ${rows.length >= 5 ? [A, C, H, T, K].map((o) => int(o.games)).join(', ') : ''}.` },
      { p: `Chyba v programu to není: tentýž program s vypnutým počítáním dává ${cz(K.winPct, 1)} %, přesně jako stroj. Příčina je v kostce. <strong>Dva tahy se většinou liší o tak málo, že to ${A.N} dohraných partií nerozezná</strong> – a počtář pak s vážnou tváří vybírá naslepo. Stačí mu říct, ať při malém rozdílu (méně než 4 výhry z ${T.N}) zahraje totéž co stroj, a vrátí se na ${cz(T.winPct, 1)} %.` },
      { p: `Zkusili jsme proto počtáře opatrnějšího: hraje jako stroj a odchýlí se jen tehdy, když je jiný tah lepší průkazně (${H.N} dohrávek, rozdíl aspoň 2,5 směrodatné chyby). To se stalo v ${cz(H.deviatePct, 1)} % rozhodnutí. ${verdict}` },
      { p: `Proto rádce u desky u většiny tahů píše „nelze rozlišit“. Nelže. V téhle hře opravdu většinou není co počítat.` },
    );
  } else {
    strojBlocks.push({ bars: rows, opts: { unit: '%', refLine: 25, refLabel: '25 %', max: 32 }, caption: `Proti třem vůdcům, ${int(A.games)} a ${int(C.games)} partií.` });
  }
}sections['res-stroj'] = { title: 'Jak hraje stroj a kolik se dá přemýšlením získat', blocks: strojBlocks };

// ---------- 7. metodika ----------
const total = R.meta.partiiCelkem + (RO && RO.results ? Object.values(RO.results).reduce((a, o) => a + o.games, 0) : 0) + (RO2 && RO2.results ? Object.values(RO2.results).reduce((a, o) => a + o.games, 0) : 0);
sections['res-metodika'] = {
  title: 'Jak jsme to počítali',
  blocks: [
    { p: `Odehráno bylo přes ${int(total)} partií (ladění stroje pro jednotlivá pravidla v tom není). Pravidla: čtyři hráči po čtyřech figurkách, okruh 40 polí, nasazuje se šestkou, po šestce se hází znovu, kdo nemá figurku na okruhu, má tři pokusy, do domečku je potřeba přesný hod a na pole s vlastní figurkou se nesmí. Místa u stolu se losovala, aby se do výsledků nepletla výhoda začínajícího.` },
    { p: `Každé procento je podíl výher z uvedeného počtu partií a má 95% interval spolehlivosti; u ${int(vs[0].games)} partií je to zhruba ±${cz(byId(vs, 'leader').ci, 1)} procentního bodu. Běh je opakovatelný (pevný seed ${R.meta.seed}).` },
    { p: `<strong>Co čísla neříkají.</strong> Povahy jsou jednoduchá pravidla, ne lidé – skutečný hráč je střídá, dělá chyby z nepozornosti a mstí se. Stroj je vyladěný proti vůdcům při základních pravidlech; při povinném nasazení svou výhodu ztrácí (${pct(V('mustDeploy').machineVs3Leader)}). Délka v minutách stojí na odhadu osmi sekund na hod. A neznáme nejlepší možnou hru: víme jen, že při základních pravidlech nic z toho, co jsme zkusili, nevyhrává o mnoho častěji než čtvrtinu partií. U hry bez tří pokusů jsme stroj ladili jen proti vůdcům; proti silnějším soupeřům bude jeho výhoda menší.` },
    { p: `Engine, na kterém běží simulace, je tentýž soubor <code>engine.js</code>, se kterým hrajete na této stránce.` },
  ],
};

const summary = `${int(total)} partií · nejlepší nalezená strategie vyhrává ${cz(ver.vs3Leader.winPct, 1)} % místo 25 % · vyhazování přidá ${cz(cap.aggroVs3Leader.winPct - 25, 1)} bodu · bez tří pokusů je to jiná hra`;

const out = { summary, sections, raw: R, rollout: RO, rollout2: RO2 };
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'results.js'), 'window.LUDO_RESULTS = ' + JSON.stringify(out) + ';\n');
console.log('docs/results.js zapsán;', summary, RO ? '(s rollouty)' : '(bez rolloutů)');
