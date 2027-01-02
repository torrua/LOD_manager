---
name: translating-lod-ru
description: 'Use when translating Loglan Online Dictionary (LOD) definitions from English to Russian (language="ru"), reviewing Russian definition batches, generating Russian lemma keys, or auditing English LOD source definitions.'
metadata:
  category: workflow
  triggers: WordDefinition, TRANSLATION_RU_SPEC, language=ru, pilot_sample, lod translation, перевод логлана
---

# Translating LOD Definitions to Russian (`language="ru"`)

Authoritative specification: [`TRANSLATION_RU_SPEC.md`](../../../TRANSLATION_RU_SPEC.md).  
Tooling: `scripts/translation/export_layers.py`, `scripts/translation/validate_ru.py`, `scripts/translation/audit_en.py`.  
Manual anomaly log: `scripts/translation/en_anomalies_manual.md`.

## When to Use

- Translating `layer1_primitives.jsonl`, `layer2_affixes.jsonl`, `layer3_complexes.jsonl`, or `pilot_sample.jsonl` into Russian JSONL.
- Reviewing or normalizing translated Russian definitions and `keys` lemmas.
- Validating a Russian batch before importing into `LOD Manager`.
- Logging suspicious English source definitions (`usage` mismatch, typos, `case_tags ≠ slots`).

## Non-Negotiable Rules

1. **NEVER translate or alter immutable fields**: `wid`, `position`, `usage`, `grammar`, `case_tags`.
   - `usage` holds Loglan syntax frames (`po %`, `nu %`, `pu %`, `lopo %`, `lopu %`, `lo %`, `fu %`) — NOT English labels.
2. **Preserve `{xref}` byte-for-byte**: `{cersi}`, `{Bai}`, `{ai mi fazi godzi}` must remain identical with braces.
3. **Preserve Latin predicate slot variables exactly**: `B, C, D, F, G, J, K, N, P, S, V`.
   - Never substitute Cyrillic homoglyphs: `B ≠ В`, `C ≠ С`, `K ≠ К`, `P ≠ Р`.
4. **Separate `body` from `keys`**:
   - `body` = natural Russian phrase with main headword(s) in `«...»`.
   - `keys` = 1–5 Russian **dictionary lemmas** (verbs → infinitive, nouns/adj → nom. sg.), each `≤ 64` chars.
   - Never rely on `BaseDefinition.extract_keys(body)` for Russian.
5. **Do NOT put extra `«...»` around helper verbs in explanations** (e.g. `«оркестровка», действие от глагола оркестровать.`, NOT `«оркестровать»`). Everything inside `«...»` is indexed into `def_kw_fts`.
6. **Keep `--` as-is** when used as a headword placeholder (~48 cases). Do not invent a new marker.
7. **No `@` character** in text or keys (breaks `@`-delimited `.txt` fallback).
8. **Common-sense / anti-calque filter (mandatory)**: read every Russian definition out loud as a native speaker before accepting it. Never produce tautologies or mechanical calques (e.g. `торговля ... торговли`, `событие ведения банка`, `действие от глагола управлять машиной`). Replace English templates with idiomatic Russian equivalents (`банковская операция`, `торговая сделка`, `отклонение просьбы`, `способность впитывать`).
9. **Finite verbs in predicate frames (complete sentences)**: after a subject slot variable (`B, C, D, F, G, J, K, N, P, S, V`), ALWAYS use a finite **3rd-person singular** verb (`K «уравновешивает» D`, `K «уравновешивается»`, `K «снимает» C`, `K «побуждает» D`), NEVER a bare English-calqued infinitive (`K «уравновешивать»`). Keep definitions sounding natural, like complete sentences wherever possible.
10. **Check synonym guillemets**: wrap standalone key synonyms after `/` in `«…»` (e.g. `G более «сфероидальный»/«шарообразный», чем J.`).

## Canonical Russian Templates

| English pattern                              | Russian template                                         |
| -------------------------------------------- | -------------------------------------------------------- |
| `a combining form of {W}, «X».`              | `словообразовательный элемент от {W} «X».`               |
| `«X», mass term.`                            | `«X», собирательное название.`                           |
| `a «X», a spec. property.`                   | `«X», частное свойство.`                                 |
| `an instance of «X».`                        | `случай «X».`                                            |
| `«X», mass property.` / `mass prop.`         | `«X», собирательное свойство.`                           |
| `a «X», an act of -ing.`                     | `«X», действие от глагола ….` (инфинитив без `«…»`)      |
| `«X», mass term of properties.`              | `«X», собирательное название свойств.`                   |
| `«X», mass term of acts.`                    | `«X», собирательное название действий.`                  |
| `«X», mass term of states.`                  | `«X», собирательное название состояний.`                 |
| `«X», a state of being -ed.`                 | `«X», состояние того, кого (что) …` (глагол в прош. вр.) |
| `«X», one who -s.`                           | `«X», тот, кто …` (глагол)                               |
| `«X», can be -ed.` / `capable of being -ed.` | `«X», поддающийся …ю` или `«X», такой, что можно …`      |
| `T is more «X» than T.`                      | `T более «X», чем T.`                                    |
| `«X», the mass of such ….`                   | `«X», совокупность таких ….`                             |
| `B is a «X»` / `is an` / `is the`            | `B — «X»`                                                |

Abbreviations & rules:

- `q.v.` → `см.`, `cf.` → `ср.`, `e.g.` → `напр.`, `i.e.` → `т. е.`, `etc.` → `и т. д.`, `viz.` → `а именно`, `esp.` → `особ.`, `lit.` → `букв.`, `fig.` → `перен.`
- `pert. to` → `относящийся к`, `char. of` → `характерный для`, `math.` → `матем.`, `oper.` → `оператор`, `pl.` → `мн. ч.`
- `conv.` → `конверсив` (`conv. of overtake` → `конверсив от обгонять`, no `«…»`)
- `spec.` / `sp.` (outside template #3) → `частный` (properties/cases) or `конкретный` (objects/actions)
- `(of … by … for …)` → `(кого/чего … кем/чем … для кого/чего …)`
- `-ing` / `-s` / `-ed` (outside templates) → Russian verb from root (no `«…»`); fallback: `действие/свойство, обозначаемое этим словом`
- Keep comma after `«X»`; drop English articles (`a`, `an`, `the`, `some`).

## Workflow (Strict Order)

1. **Export layers from reference DB**:
   ```powershell
   py -3 scripts/translation/export_layers.py --db <source.db> --out scripts/translation/out
   ```
2. **Audit English source** (append any newly spotted issues to `scripts/translation/en_anomalies_manual.md`):
   ```powershell
   py -3 scripts/translation/audit_en.py --db <source.db> --out scripts/translation/out/en_anomalies.md
   ```
3. **Translate strictly bottom-up as JSONL** (`wid`, `position`, `language: "ru"`, `usage`, `grammar`, `case_tags`, `body`, `keys`):
   - `pilot_sample.jsonl` → human review → calibrate.
   - `layer1_primitives.jsonl` (`C-Prim`, `Little`) → lock glossary.
   - `layer2_affixes.jsonl` (with parent translations).
   - `layer3_complexes.jsonl` (with component translations from `origin`).
4. **Validate every batch before import (must exit 0)**:
   ```powershell
   py -3 scripts/translation/validate_ru.py --src <src.jsonl> --ru <ru.jsonl>
   ```
5. **Import into `LOD Manager`** (filename suffix `_ru.jsonl` or `language: "ru"`), then rebuild FTS5 (`def_fts`, `def_kw_fts`).

## Common Mistakes

| Mistake                                              | Fix                                                     |
| ---------------------------------------------------- | ------------------------------------------------------- |
| Translating `po %` / `nu %` in `usage`               | Copy `usage` verbatim                                   |
| `«оркестровка», действие от глагола «оркестровать».` | Remove inner `«»` → `действие от глагола оркестровать.` |
| `В — программа` (Cyrillic `В`)                       | Replace with Latin `B`                                  |
| Putting inflected verb `бежит` in `keys`             | Use lemma `["бежать"]`                                  |
| Dropping `{cersi}` or translating inside `{}`        | Keep `{xref}` byte-for-byte                             |
| Using `обратная форма` for `conv.`                   | Use `конверсив`                                         |
