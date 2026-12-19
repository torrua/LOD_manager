# Feature Specification: Web Mode Data Parity with Local Dictionary

**Feature Branch**: `001-web-api-data-parity`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Ensure complete data parity between web mode and local database mode, starting with accurate word counts in Types and Authors, complete dictionary statistics, word spelling variants, faithful word relationships in HTML exports, and honest representation of unavailable metrics during transition."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Accurate Word Counts for Types and Authors (Priority: P1)

As a dictionary reader or editor using LOD Manager in web mode, I want to see the real number of words associated with each word type and each author—just like in the desktop edition—so I can understand dictionary composition and trust the numbers shown in reference tables.

**Why this priority**: Currently every type and author row displays `0` in web mode, actively misleading users into believing the dictionary has no words assigned to any type or author.

**Independent Test**: Open the Types tab and Authors tab in web mode and compare each row's word count against the same dictionary opened in desktop mode; counts must match exactly. When a data source omits a count, the UI displays an unavailable indicator (`—`) rather than `0`.

**Acceptance Scenarios**:

1. **Given** a dictionary with populated words linked to types and authors, **When** a user opens the Types or Authors view in web mode, **Then** each row displays the exact count of associated words matching the desktop edition.
2. **Given** a type or author genuinely has zero linked words, **When** viewed in either web or desktop mode, **Then** the count column displays `0`.
3. **Given** an older remote service version that omits word count values, **When** the user opens the Types or Authors view in web mode, **Then** the count column displays `—` (unavailable) instead of a misleading `0`.
4. **Given** a user adds, edits, or deletes a word, type, or author, **When** the Types or Authors list refreshes, **Then** the displayed counts reflect the updated dictionary state.

---

### User Story 2 - Complete & Fast Dictionary Statistics (Priority: P1)

As a dictionary user opening the Tools / Settings drawer in web mode, I want to view the complete set of dictionary statistics—including total words, definitions, events, types, authors, affixes, spelling variants, and release metadata (including release date)—with minimal waiting time and zero placeholder zeros.

**Why this priority**: Affix and spelling counts are currently hardcoded to `0` and the release date is missing, while gathering stats requires multiple separate round-trips that slow down drawer startup and weaken offline caching.

**Independent Test**: Open the Tools / Settings drawer in web mode and compare every metric and metadata field against the desktop edition for the same dictionary dataset. All counts and metadata fields must match, with no hardcoded zeros.

**Acceptance Scenarios**:

1. **Given** a connected dictionary with affixes, spelling variants, and release settings, **When** the user opens the statistics view in web mode, **Then** all seven counts and release metadata (version, release label, last entry ID, and release date) match the desktop edition.
2. **Given** a user is on a slow or high-latency network, **When** the statistics view loads, **Then** metrics are fetched in a single unified request rather than many separate calls.
3. **Given** a remote service temporarily omits affix or spelling counts, **When** the user views statistics, **Then** those metrics are clearly marked as unavailable (`—`) rather than displaying `0`.

---

### User Story 3 - Complete Word Details Including Spelling Variants (Priority: P2)

As a dictionary reader viewing a word entry in web mode, I want to see the same complete entry details as in desktop mode—including alternate spelling variants where they exist—so no linguistic information is silently dropped.

**Why this priority**: Web mode currently always presents an empty list of spelling variants, creating silent data loss compared to the desktop edition.

**Independent Test**: Open a word entry that has spelling variants in both desktop and web mode and verify that all variants appear identically in both views.

**Acceptance Scenarios**:

1. **Given** a word entry has recorded spelling variants, **When** the user views that word in web mode, **Then** all recorded spelling variants are displayed accurately.
2. **Given** a word entry has no spelling variants, **When** viewed in web mode, **Then** the spelling section remains empty/hidden without broken placeholders.

---

### User Story 4 - Faithful Relationships in Exported HTML Dictionary (Priority: P2)

As a dictionary maintainer exporting an HTML dictionary from web mode, I want derived affixes, parent/child relationships, complex-word usage lists, and definitions to be faithfully exported directly from authoritative dictionary links rather than guessed from free-text origin fields.

**Why this priority**: Fallback heuristic parsing of word origin strings can miss valid links or introduce false positives in published dictionary exports.

**Independent Test**: Export the same dictionary (or event slice) from both desktop mode and web mode and compare the resulting word entries, definitions, affix lists, and "used in" lists. Entries must contain the same authoritative relationships.

**Acceptance Scenarios**:

1. **Given** a dictionary with linked affixes and complex words, **When** the user exports an HTML dictionary in web mode, **Then** each entry's affixes, definitions, and "used in" references match the authoritative links stored in the dictionary.
2. **Given** an event-scoped export is requested, **When** the export completes in web mode, **Then** only entries belonging to that event are included, with their complete definitions and relationships.

---

### User Story 5 - Honest Presentation of Server-Managed Maintenance & Extra Metadata (Priority: P3)

As a web-mode user or editor, I want maintenance actions that only apply to local files (such as search index rebuilding or storage compaction) to be clearly distinguished as server-managed, and optional dictionary metadata fields (type descriptions, parentable flags, definition notes) to stay available whenever needed.

**Why this priority**: Prevents confusion when users press maintenance buttons that do nothing meaningful in web mode and keeps the data model ready for future editing workflows without breaking existing views.

**Independent Test**: Inspect the Tools / Settings drawer in web mode and confirm that local-only maintenance actions are clearly labeled as server-managed or disabled with explanatory text rather than silently returning dummy values.

**Acceptance Scenarios**:

1. **Given** the user is in web mode, **When** viewing maintenance tools (index rebuild, compaction), **Then** the UI clearly indicates these operations are managed by the server.
2. **Given** a dictionary record contains optional metadata (type description, parentable flag, or definition notes), **When** returned by the remote source, **Then** the client preserves those fields without errors or dropped data.

### Edge Cases

- **Legacy remote service**: An older server instance omits `word_count`, `affix_count`, `spelling_count`, or `spellings`. The app must degrade gracefully, displaying `—` for absent counts instead of `0` and never crashing.
- **Truly empty counts**: A newly created type or author with zero linked words must display `0`, clearly distinguished from `—` (unknown/unavailable).
- **Offline / cached mode**: Previously fetched word counts and stats remain visible from local cache when the network is temporarily unreachable, and refresh cleanly once connectivity returns.
- **Large dictionaries**: Fetching statistics or exporting HTML for thousands of words must remain responsive and avoid unnecessary repeated round-trips.
- **Dual-theme & pixel-perfect presentation**: All `—` placeholders, counts, and server-managed labels must use semantic design tokens, `tabular-nums` alignment for numeric columns, and remain legible in both dark and light themes on desktop and mobile widths.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST supply accurate, authoritative word counts for every word type in web mode, matching local dictionary counts.
- **FR-002**: System MUST supply accurate, authoritative word counts for every author in web mode, matching local dictionary counts.
- **FR-003**: System MUST distinguish between a known count of `0` and an unavailable/missing count (`null`), rendering `0` for zero and `—` for unavailable values in both Types and Authors views.
- **FR-004**: System MUST provide a unified dictionary statistics payload containing total counts for words, definitions, events, types, authors, affixes, and spelling variants, along with release metadata including version, release label, last word ID, and release date.
- **FR-005**: System MUST load dictionary statistics in a single round-trip when supported by the remote source, avoiding multiple redundant per-table requests.
- **FR-006**: System MUST expose alternate spelling variants in word entry details in web mode whenever they exist in the dictionary.
- **FR-007**: System MUST export HTML dictionaries in web mode using authoritative word definitions and relationship links (affixes and complex-word usage) without relying on heuristic text parsing when authoritative links are available.
- **FR-008**: System MUST preserve optional dictionary fields (type parentable flag, type description, definition notes) when provided by the remote source.
- **FR-009**: System MUST clearly indicate in web mode when local-file maintenance actions (search index rebuild, database compaction) are server-managed instead of presenting fake completion metrics.
- **FR-010**: System MUST cache fetched counts and statistics consistently so offline/revisit flows show accurate last-known values without reverting to hardcoded zeros.
- **FR-011**: System MUST format numeric count columns with consistent visual alignment (`tabular-nums`) and follow the project's dark/light design tokens and smooth interaction standards (`constitution.md` Principle VI).

### Key Entities

- **Word Type**: Dictionary grammatical/word category with name, abbreviation, group, optional parentable flag, optional description, and associated `word_count` (integer or unavailable).
- **Author**: Contributor record with initials/abbreviation, optional full name, optional notes, and associated `word_count` (integer or unavailable).
- **Dictionary Statistics**: Snapshot of dictionary scale and release state (`word_count`, `definition_count`, `event_count`, `type_count`, `author_count`, `affix_count`, `spelling_count`, and release settings including date).
- **Word Detail**: Full dictionary entry including definitions, metadata, authoritative relationships (`affixes`, `used_in`, `parents`, `children`), and alternate `spellings`.
- **HTML Export Package**: Complete word list (optionally filtered to a single event) paired with ordered definitions and authoritative affix/complex-word links.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of word types and authors show exact word counts matching the desktop edition when connected to an updated remote source (zero false `0` values).
- **SC-002**: 100% of missing/omitted count fields render as `—` (unavailable) rather than `0` when connected to an older remote source.
- **SC-003**: Opening the statistics view in web mode retrieves all 7 dictionary counts and full release metadata in 1 request instead of 6 separate requests.
- **SC-004**: 100% of words with recorded spelling variants display them identically in desktop and web mode.
- **SC-005**: HTML dictionary exports produced in web mode and desktop mode for the same dataset match on word count, definitions, affix lists, and "used in" links.
- **SC-006**: Numeric count columns in Types, Authors, and Statistics align cleanly in both dark and light themes at desktop (`1280×800`) and mobile (`390×844`) viewports with zero horizontal overflow.

## Assumptions

- The desktop edition's local dictionary counts and relationships are the canonical reference for parity.
- Remote service updates are maintained alongside or separately from the frontend client; therefore, backward-compatible handling of missing fields (`null` → `—`) is mandatory during rollout.
- Local-file maintenance operations (compacting storage, rebuilding a local search index) remain server-managed in web mode and are intentionally out of scope for remote execution by regular web clients.
- Authentication/authorization rules for editing types, authors, words, and events remain unchanged.
