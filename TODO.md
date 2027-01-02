# TODO.md — Открытые задачи и бэклог LOD Manager

> Завершённые задачи по аудиту (P0–P3), а также закрытые upstream-пункты `torrua/loglan_core` / `loglan_convert` (`LC-1`–`LC-13`) удалены.

---

## Локализация и мультиязычность

- [ ] **Перевод определений Логлана на русский язык (`language="ru"`)**: подготовить перевод `WordDefinition.txt` с помощью внешней нейросети по спецификации [TRANSLATION_RU_SPEC.md](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/TRANSLATION_RU_SPEC.md) и импортировать в БД с поддержкой мультиязычности (`loglan_convert`, `loglan_bot`, `LOD Manager`).

---

## Архитектура и интеграция с API

- [x] **Защита от коллизий ID в `remap_local_id` ([`audit.rs`](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/src-tauri/src/audit.rs))**: перед переписыванием ID и дочерних связей проверяется, свободен ли `server_id` (при коллизии возвращается понятная ошибка вместо перемешивания связей). Переписывание JSON-снапшотов `change_log` отложено по YAGNI.

---

## Инфраструктура и деплой (Dokploy / de-ph24)

### Dokploy UI (оставшиеся ручные настройки)

- [ ] **`loglan-db` — автобэкапы в Backblaze B2**: создать 2 расписания в Dokploy UI — для `loglan` (`0 3 * * *`, `keepLatestCount: 14`) и для `lod_users` (`10 3 * * *`, `keepLatestCount: 30`).
- [ ] **`loglan-db` — лимиты, healthcheck, restart policy и логи**: задать в Dokploy UI `memoryLimit: 1024 MiB`, `memoryReservation: 256 MiB`, `cpuLimit: 1.0`, healthcheck (`pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"`), `restartPolicy` (`on-failure`, delay `5s`, max `5`, window `120s`) и `logDriver` (`json-file`, `max-size: 10m`, `max-file: 3`).
- [ ] **`loglan-mirror` — `pullImages: true`**: включить в Dokploy UI, чтобы при редеплоях подтягивались security-обновления `node:22-alpine`.
- [ ] **Мониторинг и uptime**: инициализировать вкладки Monitoring у `loglan-api` и `loglan-bot` в Dokploy UI; опционально подключить внешний HTTP uptime-чек для `https://api.logli.rutma.top/health`, `https://logli.rutma.top/` и `https://site.logli.rutma.top/_mirror/health`.

### Конфиги в репозиториях / GitOps

- [ ] **`torrua/loglan_bot` — выделенный `/health` и `HEALTHCHECK` в `Dockerfile`**: добавить легковесный `GET /health` в `app/main.py` и `HEALTHCHECK` в `Dockerfile` (по аналогии с `loglan_api`), затем переключить `healthCheckSwarm` с `/` на `/health`.
- [ ] **`loglan-mirror` — вынос из `raw` Compose в Git**: вынести `theme.css`, `server.mjs`, `Dockerfile` и `docker-compose.yml` (с `deploy.resources`, `healthcheck`, `restart`, `logging`) из БД Dokploy в отдельный GitHub-репозиторий (`sourceType: github`).
- [ ] **Опционально — перевод `loglan-api` / `loglan-bot` на `Compose` из Git**: рассмотреть перенос лимитов/логов/restart policy в `docker-compose.yml` в репозиториях (учесть необходимость переноса `.env`/доменов и потерю Swarm `start-first` zero-downtime при режиме `docker-compose`).

---

## Идеи / Бэклог

- [ ] **Синтез речи для логлана / TTS (идея `loglan_voice`)**:
  - Детерминированный G2P-конвертер `Loglan → IPA` (на базе правил слогоделения из `loglan_core`, с расстановкой ударений `ˈ`).
  - Озвучка по чистому IPA через локальные движки (`Kokoro-82M`, `Piper`, `eSpeak NG` для фонетической проверки) или облачный SSML `<phoneme alphabet="ipa">` (`Azure AI Speech` / `Amazon Polly`), с постобработкой в `ffmpeg` (`.opus` для `loglan_bot`, `.mp3` для веба/Anki).
- [x] **Полуавтоматический подбор и лемматизация русских ключей (идея `translator`)**:
  - Добавлен скрипт [`scripts/translation/refresh_ru_keys.py`](file:///c:/Users/User/OneDrive/JS/LOD%20Manager/scripts/translation/refresh_ru_keys.py): извлекает `«...»` (или нормализует существующие `keys` с `--from-existing`), лемматизирует одиночные кириллические слова через `pymorphy3` (многословные фразы не ломаются), соблюдает лимит `<= 64` символов и уникальность, пишет отчёт-diff (`--report`) без перезаписи исходного файла.
- [ ] **Расширение HTML-экспорта в `LOD Manager` — обратный словарь E → L (наработки из архивного `torrua/loglan_generator` @ `7e38ec1`)**:
  - Реализовать в обоих экспортёрах — [`src-tauri/src/export.rs`](src-tauri/src/export.rs) (Tauri/desktop) и [`src/lib/api/htmlExport.ts`](src/lib/api/htmlExport.ts) (web) на базе общего [`src/lib/api/export-template.html`](src/lib/api/export-template.html).
  - **Выборка и группировка E → L (и мультиязычно `<Lang> → L`):**
    - Брать ключи из таблицы `keys` с фильтром по `language` (`en`, `ru` и т.д.), сортировать и группировать по первой букве (`A–Z` / `А–Я`) с алфавитной навигацией.
    - Привязывать определения, отфильтрованные по выбранному `Lexical Event` (`event_start <= event_id AND (event_end IS NULL OR event_end > event_id)`), с сортировкой по `word.name`.
  - **Форматирование статьи (перенос логики `compose/english_item.py` + `compose/definition_formatter.py`):**
    - Структура строки: `word_name` (если есть `usage`, подставить `usage.replace("%", word.name)`), `<origin_x>` (только для `Cpx` при наличии `origin_x`), `[case_tags]` (неразрывные дефисы `&zwj;-&zwj;`), `(slots + grammar_code)` и тело определения.
    - **Подсветка только текущего ключа (`highlight_key`):** в теле определения снять `«...»` у посторонних ключей и выделить только текущий ключ (case-insensitive, поддержка `*` → `.*`); сохранить форматирование `{loglan}`, `...` → `…`, `--` → `—`.
  - **Дополнительно:** опциональный компактный режим (`ultra`) и футер/шапка с метаданными релиза (`Database` / `db_release`, `LexEvent`, дата генерации).
- [ ] **Разобраться с названиями типов слов в исходном словаре (`loglan_core` / `types.type` и `types.type_x`)**:
  - В исходной схеме `type` хранит краткий код (`Acr.`, `Afx`, `C-Prim`), а `type_x` — полное название (`Acronym`, `Affix`, `Little Word`). Проверить согласованность названий в исходном словаре, `loglan_core`, `loglan_convert`, `loglan_api` и докстрингах. (В UI временно выровнено как `Код` / `Расшифровка` и `Code` / `Full name`.)
- [ ] **Синхронизировать версии словаря с TDR `4-Apr-2026` (`randall-holmes.github.io/Loglan/Dictionary/`)**:
  - Сверить и синхронизировать `export.db` (`4.5.8`, `2020-10-07`) с `E-to-L-TDR.html` и `L-to-E-TDR.html` (`Torrua Repair`, `4-Apr-2026`):
    - **30 новых статей в TDR**, отсутствующих в БД: `Cuaits` (замена `lao Cvaitz`), `calni`, `ciha`, `critu`, `ctaru`, `due`, `dukse`, `fomcea`, `futnurvia` (перенос _deja vu_ из `paknurvia`), `gio`, `giuo`, `guea`, `guoza, guozi, guozu`, `guua`, `jarco`, `licne`, `loo`, `mekca`, `mekcypli`, `mekcysea`, `murse`, `nubi`, `paksaa`, `pakviacue`, `poza/pozi/pozu`, `puza/puzi/puzu`, `rarfao`, `vanci`, `vensa`, `zoza/zozi/zozu`.
    - **47 активных слов в БД**, отсутствующих в TDR: `Cvaitz, lao` и 46 комплексов (`2-Cpx`: 28, `3-Cpx`: 18 — вероятные дубли/варианты написания).
    - **7 изменённых определений**: `bea`, `bi`, `bilti` (удалён 4-й аргумент, `4/4/2026`), `guu`, `ho` (исправлен пример `hu` → `ho`), `paknurvia`, `vau`.
    - **Расхождения ключей (`en`)**: +8 новых в TDR (`clitoris`, `does that`, `does this`, `end of the world`, `from now`, `makeup`, `prophesies`, `shows`), −2 убранных из `bi` (`same thing as`, `selfsame`).
