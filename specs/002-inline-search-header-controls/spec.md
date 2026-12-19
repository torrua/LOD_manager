# Feature Specification: Integrated Inline Search & Header Search Controls

**Feature Branch**: `002-inline-search-header-controls`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Integrate the search bar directly into the word list (hybrid B+A: borderless integrated first-row search line + desktop type-to-search), move the type-filter and search-mode toggle buttons up to the header behind a vertical divider (visible on Words tab), and relocate Back/Forward history controls to the left side of the mobile bottom bar so mobile remains spacious."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Header Search Controls Behind Divider (Priority: P1)

As a dictionary user on the Words tab, I want the word-type filter button and search-mode toggle (`Aᴸ` / `L` / `E`) positioned in the top header separated by a vertical divider from navigation tabs, so search controls stay grouped with global chrome and the word list gains clean vertical space.

**Why this priority**: Declutters the sidebar and unlocks the integrated inline word-list search row.

**Independent Test**: Open the Words tab on desktop and mobile; verify type filter and search-mode buttons appear in the header after a vertical divider, function identically (type menu opens/filters, search mode cycles), and hide cleanly when switching to Events, Types, or Authors.

**Acceptance Scenarios**:

1. **Given** the user is on the Words tab, **When** viewing the header, **Then** the type-filter and search-mode buttons appear after a vertical divider and match the unified `38×30` keycap geometry and `--gap-xs` spacing.
2. **Given** a specific word type filter is active, **When** looking at the header button, **Then** the filter button displays an active accent state (`--gold`) so the active filter stays immediately visible.
3. **Given** the user switches to Events, Types, or Authors, **When** viewing the header, **Then** the Words-only divider and search controls are hidden.
4. **Given** the user is on mobile (`≤ 640px`), **When** viewing the header and bottom bar, **Then** Back/Forward history buttons appear on the left side of the bottom bar while the header keeps tabs + filter + search-mode with zero overflow.

---

### User Story 2 - Integrated Inline Search Row (Hybrid B) (Priority: P1)

As a dictionary reader, I want the search bar to look and behave like the first row of the word list itself—without a bulky boxed input—and show the compact match count inside the same row, so searching feels native and directly inside the list.

**Why this priority**: Core visual and ergonomic goal of the feature.

**Independent Test**: Open the Words tab and inspect the top of the word list: the search row shares the list's background, font (`JetBrains Mono`), `--pad-x` edge alignment, and thin bottom divider, with a compact count/clear control on the right and no separate boxed input or stacked status line.

**Acceptance Scenarios**:

1. **Given** the Words tab is open, **When** viewing the word list, **Then** the search input blends into the top row of the list (`background: transparent`, no outer box border, subtle bottom divider `--border`), showing a compact inline count on the right (and a clear `×` button when a query is active).
2. **Given** the user types a prefix or English query, **When** results update, **Then** the inline count updates live and the reticle/list immediately filters underneath.
3. **Given** the user clears the query with `×` or `Escape`, **When** the input empties, **Then** the full word list restores immediately.

---

### User Story 3 - Desktop Type-to-Search (Hybrid A Mechanics) (Priority: P2)

As a desktop user browsing the dictionary, I want to start typing letters while focused on the word list (outside any form input) and have focus jump seamlessly into the inline search row with my typed character preserved, so I can search without reaching for the mouse or `Ctrl+F`.

**Why this priority**: Delivers effortless keyboard-first "searching directly inside the list" ergonomics.

**Independent Test**: On desktop, click anywhere in the word list or word detail (not an input/textarea/select) and type `"bak"`; verify focus moves to the inline search input and the query reads `"bak"`.

**Acceptance Scenarios**:

1. **Given** the user is on the Words tab with focus outside editable fields, **When** they press a printable letter/character (without `Ctrl`/`Alt`/`Meta`), **Then** focus moves to the inline search input and the character is inserted naturally.
2. **Given** the user is editing a word, definition, form field, or Settings input, **When** they type characters, **Then** type-to-search does NOT intercept keystrokes.
3. **Given** the user presses `Escape` while the inline search input is focused and non-empty, **When** the key is handled, **Then** the query clears cleanly.

### Edge Cases

- **Active E→L sub-filters (FTS / Keywords)**: Still remain cleanly accessible below the integrated search row whenever `app.searchMode === 'el'`.
- **Active type/event filter with zero query**: Inline count reflects filtered count accurately, and a subtle active state/tooltip shows the active filter.
- **Mobile keyboard UX**: Type-to-search does not interfere with touch scrolling; tapping the inline search row opens the mobile keyboard normally.
- **Zero header overflow at `390px`**: Moving Back/Forward to the left side of the mobile bottom bar guarantees plenty of room in the `390px` header.
- **Design system parity**: Respects `constitution.md` Principle VI (`--pad-x`, `--gap-xs`, `--bg` borderless header/footer, `38×30` keycaps, dual `dark`/`light` themes, `--focus-ring`, `--tr-fast`).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST render the word-type filter button and search-mode toggle in the top header behind a vertical divider when on the Words tab.
- **FR-002**: System MUST hide the Words-only search divider and buttons on non-Words tabs.
- **FR-003**: System MUST relocate Back/Forward history buttons to the left side of the mobile bottom bar on viewports `≤ 640px`.
- **FR-004**: System MUST style the sidebar search input as a borderless integrated top row of the word list aligned to `--pad-x` with a subtle bottom hairline (`--border`).
- **FR-005**: System MUST display the compact result count inside the integrated search row on the right (replacing the stacked `TDR:` status row in default view) alongside the clear `×` button when non-empty.
- **FR-006**: System MUST support desktop type-to-search on the Words tab when focus is outside editable controls (`input`, `textarea`, `select`, `contenteditable`).
- **FR-007**: System MUST preserve `Escape` to clear the active search query and `Ctrl+F` to focus the search input.

### Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On mobile (`390×844`), the Words tab displays 0 horizontal overflow in both header and bottom bar, and gains at least `36px` of extra vertical list height.
- **SC-002**: Typing a character on desktop while focused on the word list immediately routes input into the inline search row in 100% of tested cases without intercepting form fields.
- **SC-003**: Both dark and light themes pass visual inspection with crisp contrast, aligned `--pad-x` edges, and unified `38×30` keycap geometry.
