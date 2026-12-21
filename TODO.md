# TODO.md — Открытые задачи и бэклог LOD Manager

> Завершённые задачи по аудиту (P0–P3), а также закрытые upstream-пункты `torrua/loglan_core` / `loglan_convert` (`LC-1`–`LC-13`) удалены.

---

## Локализация и мультиязычность

- [ ] **Перевод определений Логлана на русский язык (`language="ru"`)**: подготовить перевод `WordDefinition.txt` с помощью внешней нейросети по спецификации [TRANSLATION_RU_SPEC.md](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/TRANSLATION_RU_SPEC.md) и импортировать в БД с поддержкой мультиязычности (`loglan_convert`, `loglan_bot`, `LOD Manager`).

---

## Архитектура и интеграция с API

- [ ] **Опциональные улучшения синхронизации**:
  - Защита от коллизий ID в `remap_local_id` ([`audit.rs`](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/src-tauri/src/audit.rs)) и переписывание ссылок внутри старых JSON-снапшотов `change_log`.
  - Эндпоинт полной выгрузки `export.db` на стороне `loglan_api` (для сценария восстановления после `410 Gone`, если сервер очистил старые `delete`).

---

## Идеи / Бэклог

- [ ] **Синтез речи для логлана / TTS (идея `loglan_voice`)**:
  - Детерминированный G2P-конвертер `Loglan → IPA` (на базе правил слогоделения из `loglan_core`, с расстановкой ударений `ˈ`).
  - Озвучка по чистому IPA через локальные движки (`Kokoro-82M`, `Piper`, `eSpeak NG` для фонетической проверки) или облачный SSML `<phoneme alphabet="ipa">` (`Azure AI Speech` / `Amazon Polly`), с постобработкой в `ffmpeg` (`.opus` для `loglan_bot`, `.mp3` для веба/Anki).
- [ ] **Полуавтоматический подбор и лемматизация русских ключей (идея `translator`)**:
  - Для русских определений/ключей (`language="ru"`) использовать лемматизацию (`pymorphy3`) и внешние источники/LLM по [TRANSLATION_RU_SPEC.md](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/TRANSLATION_RU_SPEC.md) для нормализации форм слов перед записью в таблицу `keys`.
- [ ] **Расширение HTML-экспорта в `LOD Manager` (идея `loglan_generator`)**:
  - Добавить в [export.rs](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/src-tauri/src/export.rs) генерацию обратного раздела **English → Loglan** (по таблице `keys`), алфавитный индекс (`A, B, C…`), компактный режим (`ultra`) и шапку с метаданными релиза (`Database`, `LexEvent`, дата генерации).
- [ ] **Разобраться с названиями типов слов в исходном словаре (`loglan_core` / `types.type` и `types.type_x`)**:
  - В исходной схеме `type` хранит краткий код (`Acr.`, `Afx`, `C-Prim`), а `type_x` — полное название (`Acronym`, `Affix`, `Little Word`). Проверить согласованность названий в исходном словаре, `loglan_core`, `loglan_convert`, `loglan_api` и докстрингах. (В UI временно выровнено как `Код` / `Расшифровка` и `Code` / `Full name`.)
