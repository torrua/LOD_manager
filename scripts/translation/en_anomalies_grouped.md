# Сгруппированный реестр аномалий в английских определениях LOD

Сводка составлена по итогам полного перевода `18 624` активных английских определений (`source.db`) на основе [en_anomalies_manual.md](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/scripts/translation/en_anomalies_manual.md).

> **Статус коммитов в локальном клоне `C:\Users\User\Dropbox\Python\LOGLA\LOD` (25 коммитов поверх `8320296`):**
>
> - ✅ `d810ab5` — физика, приставки СИ и единицы измерения (`14` строк)
> - ✅ `1983e96` — биология, химия и таксономия (`9` строк)
> - ✅ `22b6cc1` — календарные месяцы, родство, скобка, примеры (`11` строк)
> - ✅ `52051cd` — копипасты, дубль `fomcia`, `origin_x` (`20` строк)
> - ✅ `bb58ed6` — орфографические опечатки, артикли, пробелы (`101` строка)
> - ✅ `ca67dd3` — битые `{xref}`, химсимволы и `(U.K.)` в `case_tags` (`14` строк)
> - ✅ `837ca86` — перестановка `@1 ↔ @2` для 10 слов (вкл. `tcaku` `«shocking»/«appalling»`)
> - ✅ `6d26ef5` — опечатки в `Words.txt` (`origin`/`origin_x`, вкл. `Onomatopoetic`, `discover`)
> - ✅ `fb51608` — оставшиеся однозначные `{xref}` (`surkoi`, `surgru`, `siorbodcea`, `ho`, `neni`)
> - ✅ `23ec685` — `% ti`/`% ta` (`fazi`, `fazu`, `papa`) и сломанные кавычки (`rie`, `noii`, `gargrucea`, `hedsiu`, `larnandyduo`, `euia`, `kolro`)
> - ✅ `9b12e13` — несоответствие части речи `v`/`n`/`a` (`66` строк)
> - ✅ `d68b18c` — валентность `grammar` по `case_tags` (`63` строки)
> - ✅ `8b5ab2c` — пропущенная буква части речи в голой цифре `grammar` (`73` строки)
> - ✅ `172e9f8` — перестановка `@1 ↔ @2` для 10 отфильтрованных слов (`melpao`, `jipmou`, `lidtraci`, `lilcme`, `miatci`, `nurfrese`, `poirtoa`, `pudmao`, `puldou`, `rorbloklu`) + `fiacko` (`2v/K-BV` → `3v/N-BV`) + `melpao` (`3n` → `3v`)
> - ✅ `00bd6fb` — дни недели по ISO-8601 (`Monday = 1st day` … `Sunday = 7th day`)
> - ✅ `2c73057` — `kilbi`, `gigbi`, `kilto` (степени `^` + цифры в скобках)
> - ✅ `20258f5` — `rakhiti`, `nornurfau`, `norpasnurvia`, `jakti` (`10^-24` + `ISV yocto`)
> - ✅ `a715804` — уточнение линии родства в `torsamtorfra`/`torsamtormaa`/`torsamtorpee`
> - ✅ `e9ee3aa` — угловые скобки `<...>` (`barteu`/`paodja` → `[...]`, `pieklu`/`stokei` → `(...)`, `ai`)
> - ✅ `0bc1b9b` — `«…»` в `jur` и `por`
> - ✅ `a2268df` — примеры в `cu` (`kiuklu`) и `tcekaa` (`tcekaa`)
> - ✅ `89d34e8` — дубль `nursudna` и объединение `socdre`
> - ✅ `9ecf6a7` — 13 оставшихся опечаток/пропусков в `Words.txt` (`origin`/`origin_x`)
> - ✅ `498941f` — все 42 оставшиеся голые цифры `grammar` (`n`/`a`/`v`) + `klone` (`ia/are` → `is/are`)
> - ✅ `b87c663` — 75 однозначных номинализаций `po/lopo/lopu/pu %` (`→ n`; 26 спорных оставлено)
> - ⏸️ Повторяющиеся буквы в `case_tags` — решено оставить как есть.

---

## 1. Критичные фактические ошибки (однозначные — можно исправлять сразу)

### 1.1. Физика, единицы измерения, приставки СИ

- **`fluro` (`2294/1`)**: указан `element 8 (Fl)` → фтор — **`element 9 (F)`** (`8` = кислород, `Fl` = флеровий).
- **`prometio` (`7172/1`)**: указан символ `(Pr)` → прометий (`61`) — **`(Pm)`** (`Pr` = празеодим, `59`).
- **`pitgo` (`7008/1`)**: `10E15` назван `tera` → должно быть **`peta`**.
- **Потерян знак минус в степенях СИ**:
  - `milti` (`5415/1`): `10E 3` → `10⁻³`
  - `mikti` (`5407/1`): `10E 6` → `10⁻⁶`
  - `nanti` (`5759/1`): `10E 9` → `10⁻⁹`
  - `pikti` (`6955/1`): `10E 12` → `10⁻¹²`
  - `fepti` (`2109/1`): `10E 15th` → `10⁻¹⁵`
  - `hepti` (`3437/1`): `10E 18th` → `10⁻¹⁸`
  - `zepti` (`9826/1`): `10E 21st` → `10⁻²¹`
- **`kilbi` (`4162/1`)**, **`gigbi` (`2972/1`)**, **`kilto` (`4169/1`)**: запись `2E10` / `2E30` / `10E3` вместо `2^10` / `2^30` / `10^3` (`E` здесь означает основание степени, а не научную нотацию).
- **`galno` (`2822/4`)**: `64 US Fl. oz.` → **`128 US fl. oz.`** (завышено/занижено вдвое).
- **`paintu` (`6678/2,3`)**: `10` Imperial fl. oz. → **`20`**; `8` US fl. oz. → **`16`** (занижено вдвое).
- **`bicio` (`382/1`)**: выпал математический символ **`≥`** в скобках: `«greater than or equal to» ( )`.

### 1.2. Биология, медицина, химия

- **`timhini` (`9120/1`)**, **`urhacili` (`9494/1`)**: оба названы `purine` → фактически **пиримидиновые** основания (`pyrimidine`).
- **`precipitini` (`7129/1`)**: `precipitin for antibody D` → преципитин сам является антителом и реагирует с **антигеном**.
- **`rakhiti` (`7383/1`)**: описан как `a spinal inflammation` → рахит — нарушение минерализации костей, не воспаление позвоночника.
- **`Insecta` (`3649/1`)**: `the insect family` → биологически это **класс** (`class`), не семейство.
- **`kurbi` (`4552/1`)**: `Cucurbitae` → **`Cucurbitaceae`**.
- **`Archaepteryx lithographica` (`127/1`)**: опечатка в названии (`Archaeopteryx`).
- **`Pithecanthopus` (`7009/1`)**: опечатка в названии (`Pithecanthropus`) + **чужой хвост копипасты** `"the order of seals, walruses etc."` (из `Pinnipedia`).

### 1.3. Календарь, направления, скобки, антонимы

- **Массовая копипаста `"the 4th month of the year"`** у месяцев:
  - `nermea` (`5 month` → `1st month`)
  - `tormea` (`9238/2`, февраль: `4th` → `2nd`)
  - `termea` (`9022/2`, март: `4th` → `3rd`)
  - `sormea` (`8478/2`, июнь: `4th` → `6th`)
  - `sermea` (`8081/2`, июль: `4th` → `7th`)
- **`ferdei` (`2114/2`)** / **`sordei` (`8469/2`)**: указаны `6th day` / `7th day` (при счёте с воскресенья vs ISO-8601 с понедельника — ср. с `fer=5`, `sor=6`).
- **`hie` (`3476/1`)**: `initial close «parenthesis»` → **`opening` / `left parenthesis`**.
- **`detmerji` (`847/1`)**: `origin_x: "daughter spouse"`, но в тексте `«daughter-in law»` → фактически **`son-in-law` (зять)**.
- **`samterfra` (`7953/1`)**: `grandfather S` для `second cousin` → **`great-grandfather S`**.
- **`flitce` (`2279/2`)**: `«emersion»` (всплытие) → **`«immersion»`** (погружение).
- **`salcko` (`7931/1`)**: противоречивый пример `'The sun melts the snow'` для `freeze`/`solidify`.
- **`ciu` (`1013/1`)**: дубль текста `X is a father as much as Y is X is as much a father as Y is.`.

---

## 2. Грубые копипасты и чужие определения

- **`kalridle` (`3909/2–3`)**: скопировано из `kalroa` (`«mature»/«adult»` и `«adulthood»` вместо значений `complete read`).
- **`gudkeo` (`3181/3`)**: скопировано из `gudkao` (`good, morality` вместо `good time` / `timely`).
- **`nurfia` (`6471/2`, `pu %`)**: скопировано из `nurflo` (`«emptiness», partial` вместо значений `fear`).
- **`nurgarti` (`6479/3`, `lopo %`)**: скопировано из `nurgartoi` (`«submission»` вместо благодарности).
- **`orthogenesi` (`6635/2`)**: скопировано из `orogenesis`.
- **`nornebmao` / `nornurfau` / `norpasnurvia` / `misycko`**: копипаста из `mismao`.
- **`torsamtorfra` / `torsamtormaa` / `torsamtorpee` (`9248–9250`)**: три идентичных определения без различения отцовской/материнской линии.
- **`racysakli` (`7338/1`)**: `origin_x: "travel sit"` (из `racyski`, хотя `sakli` = мешок/сумка).
- **`pipgaikri` (`6984/1`)**: `origin_x: "people rule system"` (из `pipgarsio`).
- **Перепутаны `% ta` и `% ti`**: `fazi` (`2040/6`) / `fazu` (`2041/5`), `papa` (`6741/2,3`).
- **Точные дубли позиций**: `fomcia` (`2355/3–4`), `nursudna` (`6580/2–3`), `poirtoa` (`7106/6–7`), `raordui` (`7422/1–2`), `socdre` (`8390/2–3`).

---

## 3. Системные ошибки разметки и парсинга (можно чинить скриптом)

### 3.1. Химические символы и сокращения `(U.K.)`, ошибочно попавшие в `case_tags` / `grammar`

- **Элементы и единицы**: `borno` (`B-B`), `carbo` (`B-C`), `celsi` (`N-CC`), `dekstrosi` (`B-D`), `kelvi` (`B-CK`), `vanhadio` (`B-V`).
- **`(U.K.)` / `(U.S.)` / `C.f.`**: `caltoe` (`B-KFP`), `hidcarbo`, `hozdyjuo`, `jitmao`, `heryrolgu`, `nurdaobao` (`B-KFP`), `skoliu` (`B-K`), `decdalra` (`U.S.`), `fuo` / `juo` / `vrelaa` (`C.f.`).
- **Склейки в оригинале**: `katpua` (`4061/1`, `Fand` → `F and`).

### 3.2. `case_tags` сдвинуты с `pos=2` на `pos=1`

- `tcaku` (`8891/1`), `norbilbiu` (`5236/1`), `tedjua` (`6372/1–2`), `nurmue` (`6543/1–2`), `resduo` (`7546/1–2`), `tilnitci` (`9119/1–2`), `zvotia` (`9887/1–2`), `vrelaa` (`9753/1–2`).

### 3.3. Повторяющиеся буквы слот-переменных в `case_tags` (~55+ случаев)

Нарушают уникальность переменных в предикате (обычно требуется `(1)` / `(2)` или разные буквы):

- Слой 1: `cetmou`, `batmi`, `bilra`, `bilti`, `brudi`, `bufpo`, `cakma`, `danse`, `dislu`, `fanve`, `farfu`, `ciktu`, `clina`, `futbo`.
- Слой 3: `kinblo`, `kinkao`, `kinlii`, `kintua`, `klomao`, `kocduo`, `mucrea`, `nilbii`, `norste`, `nortoi`, `notgunpeu`, `notpeu`, `poztaa`, `notsia`, `nurkanpi`, `nurmerkui`, `nurmersibli`, `pakcia`, `pargrukii`, `pifsocli`, `plegru`, `plesiople`, `plisao`, `poirkamda`, `plumou`, `snicli`, `snilii`, `snilivsia`, `sockui`, `socyciu`, `spuciu`, `spumou`, `srikii`, `saofra`, `saormaa`, `tiskui`, `vatciu`, `veftro`, `vijbangoi`, `zvomalcko`, `zvomerji`.

### 3.4. Несоответствие `grammar` (части речи или валентности) смыслу определения

Десятки случаев (например, `2n`/`3n` у глаголов, `a` у существительных `po %`, `1` без буквы части речи, `2v` при 3 слотах в `case_tags`). Полный список сохранён в [en_anomalies_manual.md](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/scripts/translation/en_anomalies_manual.md).

### 3.5. Служебные пометки, нестандартные переменные и битые `{xref}`

- **Нестандартные переменные `X, Y, Z, W`**: `nampua` (`5747/1`), `furdjifoa`–`purtcu` (`10056–10061`), `sisduo` (`8204/5`).
- **Угловые скобки `<...>` прямо в `body_en`**: `ai`, `ae`, `ba`, `be`, `barteu`, `ceorderflo`, `paodja`, `paorjui`, `pasviu`, `pieklu`, `plezao`, `poicka`, `stokei`.
- **Битые/неточные ссылки `{xref}` и примеры**: `buc` (`{buctu}` → `{bucto}`), `zio` (`{lepsyzia}` → `{lepsyzio}`), `fatmao` (`{fatmoa}`), `nicytetri` (`{nictetri}`), `radbodcea` (`{radrod -cko}`), `siorbodcea` (`{sisrod -cko}`), `verkoi` (`{murserkoi}` → `{murverkoi}`), `surkoi` (самоссылка), `surgru` (пропущен `nergru`), `ho` (`hu` в примере), `cu` (`kiuklu` vs `kiukli`), `tcekaa` (`tcegoi` в примере), `neni` (устаревшее `Teni`).
- **Пропущены `«…»` (пустые `en_keys`)**: `kolro` (`2452/2`), `jur` (`3831/1`), `por` (`6235/1`).
- **Сломанные кавычки/апострофы (портят `en_keys`)**: `rie` (`«m»'am`), `noii` (`«couldn»'t`), `gargrucea` (`«coup d»'etat`), `hedsiu` (`«shake one»'s head`), `larnandyduo` (`«macram»é`), `euia` (`'n"est ce pas'`).

---

## 4. Орфография, опечатки и мелкие стилевые расхождения

- **Повторяющиеся опечатки**: `«controling»` (минимум 9 слов: `fertro`, `fortro`, `tertro`, `tortro`, `sortro`, `surtro`, `sertro`, `vertro`, `vortro`), `Onamatopoetic` (`sue`, `tikli`, `zlizu`), `adaption` (`bivcea`, `cnuplimao`), `likelyhood`/`unlikelyhood` (`io`, `nurdakli`), `an` перед согласным (`cervi`, `anso`, `logle`/`logli`, `kunge`, `daske`, `no uu`, `noia`, `no ou`, `tibte`, `zavreo`, `srinamci`, `saokle`, `zvovai`).
- **Единичные опечатки**: `alcioniumi`, `brakicefali`, `briku`, `cithosini`, `curca`, `dauvie`, `Doitclant`, `falba`, `kompi`, `membrrani`, `nerbi`, `niaza`, `pacenoina`, `ostrreli`, `pae`, `pire`, `clika`, `sikhopati`, `siovie`, `violhoncela`, `bivklimao`, `bluzvokro`, `dipdipri`, `ckefao`, `dazpozfa`, `dorgau`, `djasesmao`, `clibiu`, `fiudja`, `flegimna`, `foldje`, `fordyklavea`, `forjaofoa`, `mekykiu`, `frepuo`, `genydjubeo`, `ginceadaa`, `grarispe`, `gudkeo`, `gusdou`, `handuvrai`, `helgru`, `kangei`, `karcykei`, `kecmao`, `kersko`, `kilnie`, `kilninkeo`, `kofcle`, `nertro`, `morspi`, `mrotsudaa`, `noirsifsui`, `norkangei`, `nurkusti`, `optikiyelhektroniysensi`, `pakcue`, `seltui`, `plekanpi`, `pridiokrani`, `raorcea`, `rarfomveo`, `samkeo`, `purcartu`, `rosvoi`, `smidanmao`, `snisei`, `skakeo`, `stomou`, `stopuncko`, `sudnybiu`, `ticycli`, `togdiu`, `tradui`, `travizlei`.
- **Опечатки и неточности в `origin` / `origin_x`** (не всегда влияют на сам текст определения): `bekylinmao`, `basni`, `klada`, `pantu` (`herbalon`), `ramgu`, `musmu`, `tomoamoamoa`, `clataksoa`, `biarskapi`, `cutraa`, `fanfodcea`, `meirlaa`, `kalflesti`, `nenmerji`, `norsicpeu`, `paknurpei`, `selspevei`, `selsua`, `termaa`, `sotguo`, `turnurkao`, `vidhydandyveo`, `vijkaa`, `viksaskai`, `sesymajblifikco`.
- **Разнобой стиля**: `spec.` (697) / `sp.` (29) / `sp`; `E.g.` / `e.g.`; `Viz.` / `viz.`; `math.` за запятой vs отдельным предложением.

---

## 5. Сомнительные и спорные случаи (требуют решения редактора / лингвиста)

Ниже вынесены записи, где **нельзя уверенно чинить «вслепую»** — нужно решение команды Loglan / носителей стандарта.

### 5.1. Смысл определения vs `usage` (`nu %` / `no %` / `po %` / `pu %`)

- **`lasti` (`4712/4`)**, **`kinku` (`4192/4`)**, **`punfo` (`7265/4`)**, **`plumou` (`7078/5`)**, **`smike` (`8327/2`)**, **`razpli` (`7480/3–5`)**:
  - Для `nu %` от сравнительных предикатов или `no %` часто даны **абсолютные антонимы** (`inelastic`, `dull`, `unpleasant`, `unreasonable`), а не строгие конверсивы («менее …») или отрицания.
  - _Сомнение_: это осознанное упрощение словаря для удобства пользователей или ошибка, которую нужно переписать строго логически?
- **`penflo` (`6874/3`, `nu %`)**: `«thoughtless», conv. of pensive` — семантически спорно (конверсив от «задумчивый о V» должен описывать сам объект размышлений `V`, а не «бездумный»).
- **`curcea` (`po %`)**: `a «preservation»/«security», a state of being -ed.` — по смыслу ближе к `po nu %`, но исторически записано в `po %`.
- **`tokmao` (`9174/3`, `pu %`)**: `«automated», conv. of automate` — обычно `nu %`, а не `pu %`.
- **`zavgutra` (`9815/4`, `po %`)**: `mass term of acts` — обычно `lopo %`.

### 5.2. Неоднозначные научные / энциклопедические формулировки

- **`anhodi` (`107/1`)**: `anode` описан как `a negative electrode`.
  - _Сомнение_: в гальваническом элементе (батарее) анод действительно отрицательный, но в электролизе и диодах/ЭЛТ — положительный. Непонятно, нужно ли уточнять контекст или оставить упрощённую формулировку.
- **`ledri` (`4744/1`)**: смешивает гром (`thunder`) и молнию (`lightning`) — нужно решить, какой из смыслов основной (или разделить на две позиции).
- **`kanda` (`3957/1`)** и **`kubha` (`4463/1`)**: описывают «канадский язык» (`Canadian language`) и «кубинский язык» (`Cuban (language)`).
  - _Сомнение_: возможно, в оригинальной схеме LOD это был побочный эффект шаблонного описания этнонима/языка (канадский вариант английского/французского, кубинский испанский), а не буквальный «отдельный язык».
- **`sanbruci` (`7965/1`)**: `«macaroon»` — по корням/смыслу вероятнее _macaron_ (розетка/значок), но требует проверки по исходной карточке Loglan.
- **`nadzo` (`5723/6`)**: `«currency»` (вероятно, «актуальность», а не «валюта»).
- **`brato` (`589/6`)**: `«dividend»` под `nu %` — в математике это «делимое», но формально слово двусмысленно.

### 5.3. Противоречия между `origin` и `body_en` (неясно, что верно)

- **`humni` (`3587/1`)**: `D-Prim` со значением `human`, но в `body_en` — `P is a/the «baby» of S.`.
- **`pubnamci` (`7220/1–3`)**: `origin="pub(li)+namci"` (`public name`), но определено как `«alias»/«pseudonym»/«false name»` (псевдоним).
  - _Сомнение_: «публичное имя» как псевдоним (логически возможно) или перепутали с «не настоящим»?
- **`nursaa` (`6568/2`)**: определение `a «producer» of sign...` противоречит `nur+sa(np)a` (референт/значение знака).
- **`veikri` (`9587/1`)**: `pos=1` «подозревать», а `pos=2–5` «ожидание/предвкушение» — не ясно, какой смысл первичен для `veikri`.
- **`vijkaa` (`9660/1`)**: `origin_x: "view come"`, но определено как `«disappear»/«vanish»`.
- **`flicea` (`2255/1–4`)**: к `liquid become` добавлено `«condense»` (газ→жидкость).
- **`jakti` (`3690/1`)** vs **`jatgo` (`3710/1`)**: оба слова определяют `10^24` (`yotta`) с обратными `case_tags` (`B-F` vs `F-B`) — дубль или осознанные конверсивы?
- **`fem*poi` vs `fem*socysia` (`2082–2097`)**: ранги титулов знати сдвинуты на 1 ступень между сериями — неясно, какая серия эталонная.
- **`furpeo` (`2764`)**: `origin_x: "2nd conv. of think"` (обычно `fur` = 3-й конверсив).

### 5.4. Конструкции с `--` и спецразметкой (нужно продуктовое решение)

- **`--` (307 вхождений)**: совмещает два разных значения — тире (примеры) и подстановку заглавного слова (`~48` случаев, например `made from --`). В UI сейчас оба превращаются в длинное тире `—`.
  - _Сомнение_: менять ли в исходной базе маркер подстановки или оставить для совместимости с `loglan_core`?
- **`nigcea` / `nigcli` / `nigslicui` (`10126–10128`)**: устаревшие `nig(ro)` комплексы (уже есть замены `heircea`, `heicli`, `heirslicui`) — удалять/помечать deprecated или хранить для истории?
- **`haiukre` (`9775/1–2`)**: авторский комментарий `"X ray (a hack! - orig. xai-y-kre)"` в `origin_x`.
- **`akhuili` (`60/1`)**: авторская заметка `"from Genus Aquila (akhili would be easier)"` в `origin`.
- **`antropoideai`**: вложенная нумерация `(1a) ...` внутри одного определения.
- **`furdjifoa`–`purtcu` (`10056–10061`)**: логические предикаты с `X, Y, Z, W` и `"loglandical"` — сознательный стиль старых записей или стоит перевести на стандартные `B, C, D, F`?
