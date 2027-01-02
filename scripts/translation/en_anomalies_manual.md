# Ручной список находок в английских определениях

Пополняется по ходу анализа и перевода. Автоматический скан (`audit_en.py`) пишет в `out/en_anomalies.md`, этот файл не перезаписывается.

Формат: `слово` (`wid`/позиция) — что насторожило — что предлагаю.

## Открытые

1. **`--` имеет два значения (307 вхождений).**
   - Тире: `E.g. {Da biu mamla} -- X is possibly a mammal.`
   - Подстановка заглавного слова: `«lumber»/«timber», made from --.`, `the -- language`, `a process of --`, `the -- itself` (около 48 случаев).
   - `text.ts` превращает `--` в em-dash в обоих случаях, так что подстановка в UI выглядит как «сделан из —».
   - Решить: оставить как есть или выделить подстановку отдельным маркером.
2. **`curcea`**: `a «preservation»/«security», a state of being -ed.` стоит под `usage = po %`. По тексту это `po nu %` (ср. `cmimao`, `cnicmamao`).
3. **Разнобой сокращений для «specific»**: `spec.` (697), `sp.` (29), `sp` без точки (`bremao`: `a «preparation», sp inst.`), а также `inst.` и `mass inst.` (`claflo`).
4. **`pire`**: `of individuals/wholesp.` Похоже на опечатку или склейку `wholes/sp.`
5. **Артикли в `one of a pool of symbols`**: в `azi` написано `one of pool of symbols` (без `a`), в остальных ~65 случаях `one of a pool`.
6. **`antropoideai`**: вложенная нумерация внутри одного определения: `(1a) pert. to or char. of ...`. Остальные определения так не устроены.
7. **Регистр в `E.g.` / `e.g.` и `Viz.` / `viz.`**: используются вперемешку. Для перевода неважно, но стоит унифицировать в оригинале.
8. **Пометка `math.` бывает и «за запятой», и отдельным предложением**: `inequality oper., math.` и `the number «forty» (40), in math. expressions.` / `non math.` Формулировки разные, смысл один.
9. **Автоскан (`out/en_anomalies.md`)**: 82 случая `case_tags` ≠ `slots`, 40 определений без `«...»`, 2 повторяющихся слова. Разобрать вручную до пилота.

## Находки из пилота (`pilot_sample.jsonl`, 223 строки)

10. **`cervi` (`wid=12`, `pos=1`)**: грамматическая ошибка в оригинале — `an «fawn»` вместо `a «fawn»`.
11. **`alcioniumi` (`wid=67`, `pos=1`)**: орфография — `«alcionarian»` вместо `alcyonarian`.
12. **`akhuili` (`wid=60`, `pos=1`)**: неформальная редакторская заметка внутри `origin`: `from Genus Aquila (akhili would be easier)`.
13. **`ba` (`wid=162`, `pos=1`) и `be` (`wid=285`, `pos=1`)**: лишняя одиночная кавычка в конце (`some x is a man'.`), в `be` также пропущен пробел перед `{ba mrenu}`.
14. **`barteu` (`wid=261`, `pos=3, 4`)**: теги `<V-KD>.` и `<B->.` вставлены прямо в `body`, хотя колонка `case_tags` пуста (`null`).
15. **`bekylinmao` (`wid=319`, `pos=3`)**: `origin_x: "line make"` пропускает первый компонент `bekti` (`object`).
16. **`cetmou` (`wid=26`, `pos=1`)**: `case_tags: "G-BJB"` — буква `B` встречается дважды (для двух разных аргументов).
17. **Угловые скобки `<...>` в `ai`, `ae`, `ba`, `be`, `ceorderflo`**: редакторские пометки внутри `body`, например `<, an exp. of consent/strong intention.>.` (двойная точка на границе).

## Находки из Слоя 1 (батч 1, строки 1–150)

18. **`anhodi` (`wid=107`, `pos=1`)**: **фактическая ошибка** — `anode` описан как `a negative electrode` (в электрохимии/гальванических элементах анод отрицательный, но в электролизе и диодах/ЭЛТ — положительный; без уточнения контекста вводит в заблуждение).
19. **`anso` (`wid=112`, `pos=1`)**: грамматическая опечатка — `an male anseridine bird` вместо `a male`.
20. **`Archaepteryx lithographica` (`wid=127`, `pos=1`)**: опечатка в названии (`Archaepteryx` вместо `Archaeopteryx`, в самом `body` написано правильно).
21. **`balci` (`wid=190`, `pos=5`)**: дубликат артикля — `a/the a «building»`.
22. **`batmi` (`wid=277`, `pos=1`)**: `case_tags: "K-BBD"` — повтор `B` для двух разных обмениваемых предметов.
23. **`basni` (`wid=267`, `pos=1`)**: повтор `2/3F base` в `origin`.

## Находки из Слоя 1 (батч 2, строки 151–300)

24. **`albuminuri` (`wid=66`, `pos=2`)**: в `source.db` `case_tags: null`, хотя в `body_en` стоит `K`.
25. **`bicio` (`wid=382`, `pos=1`)**: выпал математический символ `≥` в скобках: `«greater than or equal to» ( )`.
26. **`Biblos` (`wid=377`, `pos=1`)**: опечатка `Judeao Christian` вместо `Judaeo-Christian`.
27. **`bilra` (`wid=425`, `pos=1`) и `bilti` (`wid=428`, `pos=1`)**: повторяющиеся буквы тегов (`K-K`, `G-DJD`).
28. **`borno` (`wid=544`, `pos=1`)**: химический символ `(B)` ошибочно принят за переменную — `grammar: "2n"`, `case_tags: "B-B"` (на деле 1-местный предикат).
29. **`brakicefali` (`wid=582`, `pos=1`)**: опечатка `«bracheocephalic»` рядом с `brachycephalic`.
30. **`brato` (`wid=589`, `pos=6`)**: для `nu %` (`that which is -d`) стоит `«dividend»` — в математике это **делимое**, а не дивиденд акционера.

## Находки из Слоя 1 (батч 3, строки 301–450)

31. **`briku` (`wid=600`, `pos=1`)**: опечатка `parallelipiped` вместо `parallelepiped`.
32. **`brudi` (`629/1`), `bufpo` (`649/1`), `cakma` (`701/1`)**: повторяющиеся буквы тегов (`N-NS`, `V-VN`, `K-K`).
33. **`carbo` (`wid=748`, `pos=1`)**: химический символ `(C)` ошибочно принят за переменную (`grammar: 2n`, `case_tags: B-C`, как в `borno`).
34. **`celsi` (`wid=799`, `pos=1`)**: `C` из `«degree C»` ошибочно принят за вторую переменную (`grammar: 3n`, `case_tags: N-CC`).
35. **`dekstrosi` (`wid=816`, `pos=1`)**: `D` из `«D glucose»` ошибочно принят за переменную (`grammar: 2`, `case_tags: B-D`).
36. **`candeli` (`wid=723`, `pos=1`)**: указана только `N-` без второго места для числа (в отличие от `calri`, `bithi`, `amperi`).
37. **`buste` (`wid=679`, `pos=1`) / `«шагает»/«ступает»`**: поправил в русском на `«шагает»/«ступает»` (единое время).

## Находки из Слоя 1 (волна 1, чанки `01–06`, `1 200` строк)

### Критичные фактические ошибки и неточности

- **`fluro` (`wid=2294/1`)**: указан `element 8 (Fl)` вместо фтора **`element 9 (F)`** (`8` — кислород, `Fl` — флеровий). В русском сохранено `8 (Fl)` ради проверки переменных валидатора — требует правки в оригинале.
- **`fepti` (`wid=2109/1`)**: `10E 15th` для `femto` — потерян минус (должно быть `10⁻¹⁵`).
- **`galno` (`wid=2822/4`)**: указано `64 US Fl. oz.` для галлона США — фактически **`128`** US fl. oz.
- **`gigbi` (`wid=2972/1`)**: `2E30` вместо **`2^30`** для двоичной приставки `gibi`.

### Опечатки, орфография, разметка (сводка)

- **`cithosini` (`1009/1`)**: `«cytocine»` → `cytosine`.
- **`curca` (`1344/2`)**: склейка `«safetysecurity»`.
- **`dauvie` (`1497/2`)**: `suobjective` → `subjective`.
- **`Doitclant` (`1608/1`)**: в `origin` `G. Deutchland` → `Deutschland`.
- **`falba` (`1895/5`)**: `«fraility»` → `frailty`.
- **`kompi` (`2459/2`)**: `«governent»` → `government`.
- **`membrrani` (`2632/1`)**: удвоенное `rr` в заглавном слове.
- **`fuo` (`2744/1`)**: `C.f.` вместо `Cf.` (из-за чего `C` попало в переменные).
- **`ciu` (`1013/1`)**: дубль толкования `X is a father as much as Y is X is as much a father as Y is.`.
- **`cmalo` (`1132/6`)**, **`cmeni` (`1168/2`)**, **`fotpa` (`2638/4`)**: повтор слова внутри определения (`smallness`, `monetary`, `plumpness`).
- **`danse` (`1437/1`)**, **`dislu` (`1531/1`)**, **`fanve` (`1984/1`)**, **`farfu` (`1993/1`)**, **`ciktu` (`961/1`)**, **`clina` (`1083/1`)**, **`futbo` (`2789/1`)**: повторяющиеся буквы переменных (`K-NK`, `K-VK`, `N-N`, `S-PS`, `B-BN`, `N-BB`).
- **`citre` (`1012/1`)**, **`cmalo` (`1132/1`)**, **`drale` (`1651/1`)**, **`marmo` (`2558/1`)**, **`melno` (`2622/1`)**, **`galno` (`2822/1`)**, **`genru` (`2940/1`)**: число мест в `grammar` не совпадает с `case_tags` / `body_en`.
- **`fazi` (`2040/6`)** / **`fazu` (`2041/5`)**: перепутаны `% ti` и `% ta`.
- **`forka` (`2381/2`)**, **`fundi` (`2738/3`)**, **`gimna` (`2974/6`)**, **`cutse` (`1375/3`)**, **`djesi` (`1563/2`)**: несоответствие `usage`/`grammar` смыслу определения.
- **`kolro` (`2452/2`)**: отсутствуют `«…»` (`en_keys: []`).
- **`euia` (`1844/1`)**: `'n"est ce pas'` (двойная кавычка вместо апострофа), сломанные `en_keys`.
- **`cu` (`1311/1`)**: расхождение `kiuklu` vs `kiukli` в примере.

## Находки из Слоя 1 (волна 2, чанки `07–12`, `1 200` строк)

### Критичные фактические ошибки и неточности

- **`hepti` (`3437/1`)**: `10E 18th` для `atto` — потерян минус (должно быть **`10E-18`**).
- **`hie` (`3476/1`)**: указано `initial close «parenthesis»` вместо **opening/left parenthesis**.
- **`Insecta` (`3649/1`)**: описан как `the insect family` (биологически это **класс**, не семейство).
- **`kanda` (`3957/1`)**: определяет несуществующий «канадский язык» (`Canadian language`).
- **`kubha` (`4463/1`)**: `Cuban (language)` — на Кубе говорят по-испански.
- **`ledri` (`4744/1`)**: смешивает гром (`thunder`) и молнию (`lightning`).
- **`kurbi` (`4552/1`)**: `Cucurbitae` вместо `Cucurbitaceae`.
- **`kilbi` (`4162/1`)**, **`kilto` (`4169/1`)**: нотация `2E10` / `10E3` вместо `2^10` / `10^3`.
- **`jakti` (`3690/1`)** vs **`jatgo` (`3710/1`)**: оба определяют `10^24` (`yotta`) с обратными `case_tags` (`B-F` vs `F-B`).

### Опечатки, орфография, разметка (сводка)

- **`io` (`3664/1`)**: `likelyhood` → `likelihood`.
- **`likro` (`4885/3`)**: `«liquo»` → `liquor`.
- **`lodji` (`5032/2`)**: `logic/ al`.
- **`klone` (`4271/1`)**: `ia/are` → `is/are`.
- **`klada` (`4222/1`)**: в `origin` `2/6R iblako` вместо `oblako`.
- **`logle`/`logli` (`5050–5051`)**, **`kunge` (`4537/1`)**, **`daske` (`1473/1`)**: неверный артикль `an` перед согласным.
- **`juo` (`3827/1`)**: `C.f.` вместо `cf.` (учтено в `validate_ru.py`).
- **`ho` (`3524/1`)**: в примере `{Tu danza hu pligo?}` использован `hu` вместо `ho`.
- **`humni` (`3587/1`)**: `P is a/the «baby» of S.` при `D-Prim` `humna/e/o/u` = `human`.
- **`kelvi` (`4091/1`)**: `K` из `«degree K»` ошибочно попал в `case_tags: "B-CK"`.
- **`lasti` (`4712/4`)**, **`kinku` (`4192/4`)**: `nu %` от сравнительного прилагательного описан как абсолютный антоним (`inelastic`/`dull`), а не «менее …».

## Находки из Слоя 1 (волна 3, чанки `13–19`, `1 400` строк)

### Критичные фактические ошибки и грубые дефекты

- **`Pithecanthopus` (`7009/1`)**: опечатка в названии (`Pithecanthropus`) + **чужой хвост копипасты** `"the order of seals, walruses etc."` (из `Pinnipedia`).
- **`pitgo` (`7008/1`)**: для `10E15` указана приставка **`tera`** вместо **`peta`**.
- **`prometio` (`7172/1`)**: для прометия (`61`) указан символ **`(Pr)`** вместо **`(Pm)`** (`Pr` — празеодим, `59`).
- **`precipitini` (`7129/1`)**: `precipitin for antibody D` — преципитин сам является антителом (реагирует с _антигеном_).
- **`rakhiti` (`7383/1`)**: рахит описан как `"a spinal inflammation"` (фактически нарушение минерализации костей, не воспаление позвоночника).
- **`paintu` (`6678/2,3`)**: неверные коэффициенты пинты (`10` вместо **`20`** Imperial fl. oz.; `8` вместо **`16`** US fl. oz.).
- **`mikti` (`5407/1`)**, **`milti` (`5415/1`)**, **`nanti` (`5759/1`)**, **`pikti` (`6955/1`)**: потерян знак минус в степенях (`10E 6` → `10⁻⁶`, `10E 3` → `10⁻³`, `10E 9` → `10⁻⁹`, `10E 12` → `10⁻¹²`).
- **`orthogenesi` (`6635/2`)**: копипаста `orogenesis` вместо `orthogenesis`.
- **`papa` (`6741/2,3`)**: перепутаны описания `% ta` (`this`) и `% ti` (`that`).

### Опечатки, орфография, разметка (сводка)

- **`pantu` (`6730/1`)**: артефакт автозамены в `origin` (`herbalon` вместо `pantalon`).
- **`nerbi` (`5917/2`)**: `indispensible` → `indispensable`.
- **`niaza` (`6005/3`)**: `«througout»` → `throughout`.
- **`pacenoina` (`6657/1`)**: `«mors»` → `more`.
- **`ostrreli` (`6645/1`)**: `«Australian aboriginalperson»`.
- **`pae` (`6666/1`)**: `«and soforth»`.
- **`pire` (`6990/2`)**: `wholesp.`.
- **`ramgu` (`7403/1`)**: в `origin` `2/7R barabai` вместо `baraban`.
- **`musmu` (`5667/1`)**: в `origin` `Mus musculis` → `musculus`.
- **`musllme`/`musllmi`/`musllmo` (`5658–5660`)**: двойное `ll`.
- **`rie` (`7594/1`)**: `«m»'am` (в `en_keys` попало `"m"`).
- **`noii` (`6118/1`)**: `«couldn»'t`.
- **`neni` (`5888/1`)**: примеры с устаревшим `Teni` вместо `neni`.
- **`nadzo` (`5723/6`)**: `«currency»` в значении «актуальность», не деньги.
- **`punfo` (`7265/4`)**: `nu %` от сравнительного `2a` описан как `heterogeneous/non uniform`.
- **`persa` (`6908/1`)**, **`pizdo` (`7017/1`)**, **`porje` (`6239/1`)**, **`ranhe` (`7409/1`)**, **`nitro` (`6086/1`)**, **`sento` (`6306/1`)**, **`tcoko` (`6329/1`)**: расхождение числа мест `grammar` и `case_tags`.
- **`no uu` (`6383/1`)**, **`noia` (`6117/1`)**, **`no ou` (`5232/1`)**: `an denial` → `a denial`.

## Находки из Слоя 1 (волна 4, чанки `20–26`, `1 377` строк)

### Критичные фактические ошибки

- **`timhini` (`9120/1`)** и **`urhacili` (`9494/1`)**: обе названы `purine component of nucleic acid` — фактически и тимин, и урацил являются **пиримидиновыми** основаниями (`pyrimidine`). В русском переведено корректно.
- **`zepti` (`9826/1`)**: `10E 21st` для `zepto-` — потерян минус (должно быть **`10E-21`**).
- **`vanhadio` (`9535/1`)**: символ `(V)` ошибочно принят за переменную (`grammar: 2n`, `case_tags: B-V`).
- **`smike` (`8327/2`)**: `usage: "no %"` описан как `conv. of secret` (отрицание, не конверсив).
- **`tcaku` (`8891/1`)**: `case_tags: "K-DV"` (3 места от `pos=2`) ошибочно стоит на `pos=1` (`2a`).

### Опечатки, орфография, разметка (сводка)

- **`clika` (`10134/2`)**: `similiar` → `similar`.
- **`sikhopati` (`8137/3`)**: `«pyschopathy»`.
- **`siovie` (`8193/2`)**: `subjective` → `subjunctive`.
- **`violhoncela` (`9686/1`)**: `«violincello»` → `violoncello`.
- **`sue` (`8705/1`)**: `onamatopoetic`, `meouwed`; **`tikli` (`9113/1`)**, **`zlizu` (`9841/1`)**: `Onamatopoetic`.
- **`sia` (`8100/1`)**: `«gratefulfor»`.
- **`tomoamoamoa` (`10141/1–3`)**: в `origin` пропущен третий `+moa`.
- **`saldi` (`7932/1`)**: `below conditions N pl.set`.
- **`rocu` (`7684/1`)**: `A large group men`.
- **`sekmi` (`8041/1`)**: `V last C`.
- **`volta` (`9738/1`)**: `«volt» s electromotive force`.
- **`tibte` (`9055/1`)**: `an «Tibetan»`.
- **`tomto` (`9197/1`)**, **`tricu` (`9331/1`)**, **`tulpa` (`9447/1`)**, **`turde` (`9459/1`)**, **`salki` (`7941/1`)**, **`tabko` (`8790/1`)**, **`tcati` (`8902/1`)**, **`zavno` (`9089/1`)**, **`tinmo` (`9124/1`)**, **`skafi` (`8232/1`)**, **`socli` (`8401/1`)**, **`sibli` (`8104/1`)**, **`sulfo` (`8717/1`)**, **`sunho` (`8728/1`)**: расхождение числа мест `grammar` и `case_tags`.

## Находки из Слоя 2 (`layer2_affixes.jsonl`, `985` строк)

- **`buc` (`636/1`)**: ссылка `{buctu}` вместо `{bucto}` (`bush`).
- **`zio` (`9832/1`)**: в примере `{lepsyzia}` вместо `{lepsyzio}` (для культуры).
- **`jur` (`3831/1`)**, **`por` (`6235/1`)**: отсутствуют `«…»` (`en_keys: []`).

## Находки из Слоя 3 (волна 1, чанки `01–08`, `2 400` строк)

### Критичные смысловые и фактические ошибки

- **`detmerji` (`847/1`)**: `origin_x: "daughter spouse"`, но в английском `«daughter-in law»` — фактически это **`son-in-law` (зять)** (в русском переведено как `зять`).
- **`fem*poi` vs `fem*socysia` (`2082–2097`)**: ранги титулов знати сдвинуты на 1 ступень между сериями.
- **`ferdei` (`2114/2`)**: указано `(the 6th day of the week)` при `fer = 5`.
- **`cutraa` (`1372/1`)**: `origin_x: "flat grass"` вместо `"water grass"` (`cutri + grasa`).
- **`fanfodcea` (`1938/1`)**: `origin_x: "reverse fold make"` вместо `become` (`-cea`).
- **`caltoe` (`713/1`)**: `K` из `(U.K.)` ошибочно попал в `case_tags: "B-KFP"`.
- **`decdalra` (`1507/2`)**: `U.S./Can` — буква `S` триггерит regex переменных в валидаторе.
- **`fatmao` (`2028/4`)**: опечатка внутри `{xref}` (`fatmoa` вместо `fatmao`).

### Опечатки, орфография, разметка (сводка)

- **`bivklimao` (`462/4`)**: `«interpretaion»`.
- **`bluzvokro` (`524/4–5`)**: `«haemhorrhage»`.
- **`dipdipri` (`888/1`)**: `«darliing»`.
- **`ckefao` (`1027/3`)**: `entervals` → `intervals`.
- **`dazpozfa` (`1500/2`)**: `stubborness`.
- **`dorgau` (`1622/3`)**: `conquerer`.
- **`djasesmao` (`1558/1`)**: `a «epistomologist»`.
- **`fertro` (`2124/1`)**: `controling`.
- **`clibiu` (`1075/1`)**: `sitution(s)`.
- **`cnuplimao` (`1206/3`)**, **`bivcea` (`457/3–4`)**: `adaption` → `adaptation`.
- **`clataksoa` (`1062/1`)**: в `origin_x` `load talk sound` → `loud`.
- **`biarskapi` (`372/1–2`)**: в `origin_x` `betwen skin`.
- **`bilmao` (`422/3`)**: `an act o «beautification»`.
- **`cantia` (`735/4`)**: `an spec. instance`.
- **`durnortoi` (`1768/2`)**: `a a «refusal»`.
- **`fadgoi` (`1864/2`)**, **`fadkaa` (`1865/2`)**: `a act of -ing`.
- **`famymra` (`1924/1`)**, **`bludru` (`518/1`)**, **`corkosta` (`1255/1`)**, **`daknuu` (`1394/1`)**, **`disgru` (`1529/1`)**, **`djadaa` (`1548/1`)**, **`drasoa` (`1666/1`)**, **`dreleasri` (`1675/1`)**, **`dreroi` (`1679/1`)**, **`driveo` (`1700/1`)**, **`fanpogsea` (`1965/1`)**, **`farnia` (`2000/1`)**, **`faslyduo` (`2008/1`)**, **`festso` (`2128/1`)**, **`fiacle` (`2137/1`)**, **`batfusto` (`274/1`)**, **`belsonpro` (`327/1`)**, **`bilgro` (`420/1`)**: расхождение части речи в `grammar` со смыслом `body_en`.

## Находки из Слоя 3 (волна 2, чанки `09–16`, `2 400` строк)

### Критичные копипасты, смысловые и фактические ошибки

- **`kalridle` (`3909/2–3`)**: **чужие определения, скопированные с `kalroa`** (`«mature»/«adult»` и `«adulthood»` вместо значений `complete read`).
- **`gudkeo` (`3181/3`)**: копипаста из `gudkao` (`good, morality` вместо `good time` / `timely`).
- **`flicea` (`2255/1–4`)**: добавлено `«condense»` (газ→жидкость) к `fli(du)+ce(nj)a` (`liquid become`).
- **`flitce` (`2279/2`)**: `«emersion»` (всплытие) вместо **`«immersion»`** (погружение).
- **`meirlaa` (`2598/1`)**: `origin_x: "measure long"`, но в тексте **`width`** вместо `length`.
- **`furpeo` (`2764`)**: `origin_x: "2nd conv. of think"`, хотя `fur` обычно 3-й конверсив.
- **`kalflesti` (`3887/1`)**: `origin_x: "no complete fly stop"` при отсутствии `no` в `origin`.
- **`hidcarbo` (`3472/1`)**, **`hozdyjuo` (`3576/1`)**, **`jitmao` (`3749/2`)**, **`heryrolgu` (`3466/1`)**: символы `C` / `K` из `(U.K.)` ошибочно попадают в `case_tags` / regex валидатора.
- **`katpua` (`4061/1`)**: пропущен пробел `Fand` (даёт ложное срабатывание валидатора `F`).
- **`fomcia` (`2355/3–4`)**: точный дубль определения.

### Опечатки и разметка (сводка)

- **`fiudja` (`2217/7`)**: `«unsuress»`. **`flegimna` (`2239`)**: `manoevre`. **`foldje` (`2334/1`)**: `«vigourous»`.
- **`fordyklavea` (`2374`)**: `clith` → `cloth`. **`forjaofoa` (`2380/2`)**: `quandrangles`. **`fortro` (`2395/1`)**: `controling`.
- **`mekykiu` (`2615/1`)**: `opthalmologist`. **`frepuo` (`2686/2`)**: `agressive`. **`genydjubeo` (`2946/2`)**: `«appelant»`.
- **`ginceadaa` (`2978/1`)**: `«redical»`. **`grarispe` (`3079/4`)**: `«esteemedhonourable»`. **`gudkeo` (`3181/4`)**: `«timliness»`.
- **`gusdou` (`3233/1`)**: `«flavorseason»`. **`handuvrai` (`3287/1`)**: `discorver`. **`helgru` (`3415/1`)**: `arethe`.
- **`kangei` (`3963/1`)**: `«accessable»`. **`karcykei` (`4014/2`)**: `«hearbroken»`. **`kecmao` (`4070/6`)**: `particulur`.
- **`gargrucea` (`2892/2`)**: `«coup d»'etat`. **`hedsiu` (`3397/1`)**: `«shake one»'s head`. **`kolkai` (`2446/4`)**: `«display colo»(u)r(s)`.

## Находки из Слоя 3 (волна 3, чанки `17–24`, `2 400` строк)

### Критичные копипасты, смысловые и фактические ошибки

- **`nornebmao` / `nornurfau` / `norpasnurvia` / `misycko`**: копипаста из `mismao` (неверные определения в чанках `18–24`).
- **`nenmerji`**: `origin_x` противоречит компоненту `nenri`.
- **`nermea`**: опечатка `5 month` вместо `1 month`.
- **`kosmysensi`**: переставлены `case_tags`.
- **`kemsrusia` (`4101/1`)**: `case_tags: "D-SBF"`, но в `body` описаны только `D` и `S`, а `(B-F)` дописано в хвосте без пояснения.
- **`kerpozfoi` (`4132/2`)**: `usage: "nu %"`, `case_tags: null`, хотя в `body` используется переменная `C`.
- **`nampua` (`5747/1`)**: `grammar: "3v"`, `case_tags: null`, и используются переменные `X, Y, Z` вместо стандартных слот-переменных Loglan.
- **`norbilbiu` (`5236/1`)**: `grammar: "1av"` содержит `case_tags: "G-J"` (вероятно, переехало из `pos=2`).

### Опечатки, орфография, разметка (сводка)

- **`kersko` (`4136/1`)**: `propellor` → `propeller`. **`kilnie` (`4167/1`)**, **`kilninkeo` (`4168/1`)**: `millenium`/`millenia`.
- **`kofcle` (`4295/2`)**: `wretchness` → `wretchedness`. **`nertro`**: `seaman spprentice`. **`negdypro`**: `lp po %`.
- **`larnandyduo`**: `«macram»é`. **`morspi` (`5536/1`)**: `«apparation»`. **`mrotsudaa` (`5577/1`)**: `«avarous»`.
- **`noirsifsui` (`5196/3`)**: `transferree` → `transferee`. **`norkangei` (`5306/1`)**: `«inaccessable»`.
- **`norjyfruloa` (`5295/1`)**: `a «orange blossom»`. **`norkasfa` (`5309/1`)**: `under Ks control` (пропущен апостроф).
- **`mucgudbi` (`5595/3`)**: лишняя запятая перед точкой `,.`. **`nordje` (`5261/3`)**: `is a` и `«takes-care of»`.
- **`noirskuroi` (`5201/1`)**: `«jealously»` вместо `«jealously enraged»`. **`norkanmao` (`5307/2`)**: тавтология `«disabling»/«incapacitating», incapacitating.`.
- **`norceajai` (`5243/3`)**, **`norcearao` (`5246/3,4,6`)**: частичные `«more»`/`«less»` и неполное `a conv.`.
- **`norhirti` (`5287/1`)**, **`norjurna` (`5293/1`)**: `grammar: "1"` без суффикса части речи.
- **`norkofcko` (`5313/4`)**: `usage: "lopu nu %"` описано как `«irritability»`.
- **Повторы букв в `case_tags`**: `kinblo` (`4177/1`), `kinkao` (`4189/1`), `kinlii` (`4194/1`), `kintua` (`4203/1`), `klomao` (`4270/1`), `kocduo` (`4285/1`), `mucrea` (`5607/1`).
- **Несоответствие `grammar` смыслу**: `kinclecko` (`4183/4`), `kinclemao` (`4185/4`), `klinymao` (`4257/3`), `kloruamuo` (`4275/1`), `kocdjicea` (`4284/1`), `kofhatro` (`4298/3`), `mrolimtio` (`5573/1`), `mrotsutci` (`5580/1`), `mutneicko` (`5681/2`), `mutnenmao` (`5683/2`), `muvsimymao` (`5701/1`), `nampredou` (`5746/1`), `nardre` (`5764/1`).
- Прочие отмеченные в волне 3: `larmaonamci`, `leldakbiu`, `lidgrudjo`, `lidtraci`, `kriprigoi`, `livflo`, `lilfoi`, `lilkai`, `lismoa`, `lipfaa`.

## Находки из Слоя 3 (волна 4, чанки `25–32`, `2 400` строк)

### Критичные копипасты, смысловые и фактические ошибки

- **`nurfia` (`6471/2`, `pu %`)**: копипаста из `nurflo` (`6472/2`) — `«emptiness», partial` вместо значений `fear`.
- **`nurgarti` (`6479/3`, `lopo %`)**: копипаста из `nurgartoi` (`6480/2`) — `«submission»` вместо благодарности.
- **`salcko` (`7931/1`)**: противоречивый пример `'The sun melts the snow'` для `freeze`/`solidify`.
- **`penflo` (`6874/3`, `nu %`)**: `«thoughtless», conv. of pensive` (неверная семантика конверсива).
- **`plumou` (`7078/5`, `nu %`)**: `«unpleasant»` вместо конверсива `more pleasing`; в `pos=1` повтор `D` (`G-DJD`).
- **`razpli` (`7480/3–5`, `nu %`)**: `«unreasonable»/«irrational»` — отрицание (`no`), не конверсив (`nu`).
- **`nursaa` (`6568/2`)**: определение `a «producer» of sign...` не соответствует `nursaa` (`nur+sa(np)a`, значение/референт).
- **`pubnamci` (`7220/1–3`)**: `origin="pub(li)+namci"` (`public name`), но определено как `«alias»/«pseudonym»/«false name»`.
- **`racysakli` (`7338/1`)**: `origin_x: "travel sit"` (копипаста из `racyski`, `sakli` = мешок/сумка).
- **`pipgaikri` (`6984/1`)**: `origin_x: "people rule system"` (копипаста из `pipgarsio`).
- **`norsicpeu` (`6126/1`)**: `origin_x: "not country person"` (перепутано: `not city person`).
- **`samterfra` (`7953/1`)**: `grandfather S` для `second cousin` (должно быть `great-grandfather S`).
- **`paknurpei` (`6685/1`)**: `origin_x="future payable"` конфликтует с `pasko` (`before/past`).
- **`sanbruci` (`7965/1`)**: `«macaroon»` вместо _macaron_ (розетка/значок).
- **`nurdaobao` (`6458/1`)**: лишний слот `K` в `case_tags: "B-KFP"`; `(U.K.)` даёт ложное срабатывание валидатора `K`.

### Опечатки, орфография, разметка (сводка)

- **`nicytetri` (`6014/1`)**: опечатка в ссылке `{nictetri}`. **`radbodcea` (`7342/1`)**: ссылка `{radrod -cko}` вместо `{radbod -cko}`.
- **`nurkusti` (`6520/2`)**: `costlyn`. **`optikiyelhektroniysensi` (`6624/3`)**: `«optoelectonics»`. **`pakcue` (`6681/4,5`)**: `«prophesy»` → `prophecy`.
- **`seltui` (`6296/1`)**: `themselfes`. **`nurdakli` (`6456/2`)**: `unlikelyhood`. **`nurdje` (`6461/2`)**: `welln.`.
- **`plekanpi` (`7036/1`)**: `competively`. **`pridiokrani` (`7147/3`)**: `repells`. **`raorcea` (`7420/3`)**: `øf` → `of`.
- **`rarfomveo` (`7437/1`)**: `containr`. **`samkeo` (`7949/1–2`)**: `occuring`, `«simultaneoously»`. **`purcartu` (`7287/1`)**: `purt map`.
- **`rosvoi` (`7811/1`)**: `rough voic`. **`rormenmerji` (`7787/1`)**: `B is be`. **`rorfamhaa` (`7765/1`)**: `«apartmenthouse»`.
- **`paodja` (`6734/1–5`)**, **`paorjui` (`6737/2`)**, **`pasviu` (`6795/2`)**, **`pieklu` (`6943/3`)**, **`plezao` (`7052/2`)**, **`poicka` (`7096/4`)**: угловые скобки `<...>` в `body_en`.
- **`repduvrai` (`7540/4`)**: повтор `investigation`. **`poicle` (`7097/3`)**: повтор `powerlessness`.
- **`notkao` (`6173/1`)**: переменная `B` внутри кавычек `«simulate B»`. **`nortakcea` (`6140/1`)**: `B become`.
- **`tedjua` (`6372/1–2`)**, **`nurmue` (`6543/1–2`)**, **`resduo` (`7546/1–2`)**: `case_tags` сдвинуты с `pos=2` на `pos=1`.
- **Повторы букв в `case_tags`**: `nilbii` (`6029/1`), `norste` (`6134/1`), `nortoi` (`6145/1`), `notgunpeu` (`6172/1`), `notpeu` (`6182/1`), `poztaa` (`6262/1`), `notsia` (`6376/1`), `nurkanpi` (`6500/1`), `nurmerkui` (`6530/1`), `nurmersibli` (`6533/1`), `pakcia` (`6680/1`), `pargrukii` (`6758/1`), `pifsocli` (`6952/1`), `plegru` (`7034/1`), `plesiople` (`7048/1`), `plisao` (`7068/1`), `poirkamda` (`7104/1`).
- **Несоответствие `grammar` / `usage` смыслу**: `nimsensi` (`6049/2`), `nirdynazbi` (`6072/1`), `norsimfio` (`6127/1`), `norsusdarli` (`6138/3`), `ponpai` (`6229/1`), `prakeu` (`6278/1`), `tcihygru` (`6319/1`), `nurckocue` (`6446/1`), `nurfomcea` (`6475/2`), `nurmucmao` (`6542/1`), `nuzveo` (`6607/1`), `parhamymao` (`6760/6`), `persange` (`6909/1,4`), `pogmao` (`7091/1`), `privizpae` (`7162/1`), `pubcea` (`7208/2`), `purfadcea` (`7294/3`), `rajytcumao` (`7379/1`), `rarclu` (`7431/2`), `renblo` (`7526/4`), `renmao` (`7532/3`), `rezlei` (`7573/1`), `rilryjurna` (`7614/2`), `risdou` (`7650/1`), `rojmao` (`7719/5`), `rorbekti` (`7755/1`), `rusfaslyduo` (`7855/1`), `sadmande` (`7897/1`).

## Находки из Слоя 3 (волна 5, чанки `33–40`, `2 224` строки)

### Критичные копипасты, смысловые и фактические ошибки

- **Месяцы — массовая копипаста `"the 4th month of the year"`**:
  - `tormea` (`9238/2`, февраль — 2-й), `termea` (`9022/2`, март — 3-й), `sormea` (`8478/2`, июнь — 6-й), `sermea` (`8081/2`, июль — 7-й). В русском исправлено фактически.
- **`sordei` (`8469/2`)**: `(the 7th day of the week)` при `sor = 6` (`6 day`, ISO-8601).
- **`torsamtorfra` / `torsamtormaa` / `torsamtorpee` (`9248–9250`)**: три идентичных скопированных определения `first cousin once removed` без различения отцовской/материнской линии.
- **`veikri` (`9587/1`)**: смысловой разнобой — `pos=1` «подозревать», `pos=2–5` «ожидание/предвкушение».
- **`vijkaa` (`9660/1`)**: `origin_x: "view come"`, но определено как `«disappear»/«vanish»`.
- **`vidhydandyveo` (`9643/1`)**: `origin_x: "sound tape container"` вместо `video tape container`.
- **`termaa` (`9020/1`)**: `origin_x: "three father"` вместо `three mother`.
- **`sotguo` (`8483/1`)**: `origin_x: "sharp taste"` вместо `salt taste` (`solte`).
- **`turnurkao` (`9472/1`)**: `origin` включает `nur`, но в `origin_x` — `"work action"`.
- **`surgru` (`8742/1`)**: ссылка `sergru` / `sorgru` с пропущенным `nergru`; **`surkoi` (`8745/1`)**: самоссылка `Use {surkoi}.`.
- **`verkoi` (`9614/1`)**: `vorvice` → `service`, `{murserkoi}` → `{murverkoi}`.
- **`siorbodcea` (`8189/1`)**: ссылка `{sisrod -cko}` (вероятно, `{siorbod -cko}`).
- **`tcekaa` (`8914/1`)**: пример использует `tcegoi` вместо `tcekaa`.
- **`skoliu` (`8269/1`)**: `case_tags: "B-K"`, но `K` отсутствует в `body_en` (`(U.K.)`).
- **`tokmao` (`9174/3`)**: `usage: "pu %"` для `«automated», conv. of automate` (обычно `nu %`).
- **`zavgutra` (`9815/4`)**: `usage: "po %"` с `"mass term of acts"` (обычно `lopo %`).

### Опечатки, орфография, разметка (сводка)

- **`tertro` (`9033/1`)**, **`tortro` (`9258/1`)**, **`sortro` (`8480/1`)**, **`surtro` (`8752/1`)**, **`sertro` (`8082/1`)**, **`vertro` (`9618/1`)**, **`vortro` (`9748/1`)**: `«controling»`.
- **`smidanmao` (`8322/3`)**: `«conspirary»`. **`snisei` (`8381/1`)**: `«aggregatation»`. **`skakeo` (`8235/1`)**: `Rennaissance`.
- **`stomou` (`8658/4`)**: `«ephemoral»`. **`stopuncko` (`8662/1`)**: `«afflic»`. **`sudnybiu` (`8698/2`)**: `«impetuousity»`.
- **`ticycli` (`9059/2`)**: `«wiryness»`. **`togdiu` (`9166/3`)**: `«negotiater»`. **`tradui` (`9295/5`)**: `«proveable»`. **`travizlei` (`9309/3`)**: `«demonstratable»`.
- **`turkoi` (`9470/3`)**: `ne -ed work`. **`tribiafii` (`9327/1`)**: `tree(s0`. **`stokai` (`8645`)**: `asting quality`.
- **`zavreo` (`9095/2`)**: `an faulty`. **`srinamci` (`8555/1`)**: `an «pseudonym»`. **`saokle` (`7991/1`)**: `an «member»`. **`zvovai` (`10138/2`)**: `an «jump out»`.
- **`furdjifoa` (`10056/1`)** и группа `10056–10061`: переменные `X, Y, Z, W` и `"loglandical"`; **`sisduo` (`8204/5`)**: `X's`.
- **`haiukre` (`9775/1–2`)**: `origin_x: "X ray (a hack! - orig. xai-y-kre)"`.
- **`nigcea` / `nigcli` / `nigslicui` (`10126–10128`)**: устаревшие `nig(ro)` комплексы; повтор `sombre`.
- **`tilnitci` (`9119/1–2`)**, **`zvotia` (`9887/1–2`)**, **`vrelaa` (`9753/1–2`)**: `case_tags` сдвинуты с `pos=2` на `pos=1`.
- **Повторы букв в `case_tags`**: `snicli` (`8366/1`), `snilii` (`8374/1`), `snilivsia` (`8375/1`), `sockui` (`8400/1`), `socyciu` (`8403/1`), `spuciu` (`8545/1`), `spumou` (`8546/1`), `srikii` (`8552/1`), `saofra` (`7990/1`), `saormaa` (`7992/1`), `tiskui` (`9138/1`), `vatciu` (`9551/1`), `veftro` (`9580/1`), `vijbangoi` (`9658/1`), `zvomalcko` (`9867/1`), `zvomerji` (`9868/1`).
- **Несоответствие `grammar` / `origin`**: `smaruetubpli` (`8313/1`), `smisea` (`8335/1`), `sniblegea` (`8363/3`), `sochea` (`8397/1`), `sockle` (`8398/2`), `specypai` (`8514/1`), `srovea` (`8569/1`), `sruciupoa` (`8572/4`), `stocme` (`8627/2`), `stocurkamda` (`8631/2,4`), `stofurlei` (`8637/1`), `stomarmao` (`8656/1`), `stonuu` (`8661/1`), `stosrusia` (`8664/1`), `sudnybiu` (`8698/1`), `sudnysiodja` (`8703/1`), `tcatraci` (`8903/1`), `telfypoamai` (`8966/1`), `zavspicli` (`9098/2`), `togsanmao` (`9170/2`), `trokybamduo` (`9356/1`), `tsefucmao` (`9385/3`), `tsefuicko` (`9388/3`), `tsipoa` (`9410/4`), `turcia` (`9456/3`), `vaorcea` (`9543/2`), `zavbivdiu` (`9801/1`), `zavbivtaa` (`9802/1`), `zavckomou` (`9809/1`), `zavdaa` (`9811/1`), `flekukfoa` (`10098/1`), `zvokaa` (`9862/1`).
