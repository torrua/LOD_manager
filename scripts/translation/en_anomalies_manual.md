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
