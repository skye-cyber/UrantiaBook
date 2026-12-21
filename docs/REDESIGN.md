# Urantia Book app redesign

Design record for the UI/UX rebuild. It documents what was observed, what was
decided, and why. It is deliberately written before and updated after the
implementation so the reasoning survives the code.

---

## 1. What the app is today

A Tauri 2 cross-platform reader (desktop + Android/iOS) for *The Urantia Book*,
built with React 19, Tailwind, MUI icons, and a Rust backend.

The data layer is sound and is kept: the book ships as structured JSON, the Rust
commands read content, persist notes, bookmarks, favourites and configuration,
and text-to-speech is generated natively. The **presentation layer** is the
problem, and it is rebuilt from scratch.

### 1.1 Observations

**Structure**

- `App.jsx` is a 58-line assembly of seven unrelated subsystems: header,
  reader, left panel, right panel, settings, notes, search results, toasts,
  status UI, and two portal containers.
- UI is rendered through a home-grown "portal bridge": React components are
  registered by string name, mounted into empty `<div>`s found in the DOM with
  `waitForElement`, and driven by a global event bus. Navigation is
  `element.click()` on DOM nodes (`BookNavigator`).
- State is spread across five stores: `src/ui/State/appState.jsx`,
  `src/ui/components/Reader/appState.jsx`, `StateManager`, `settingsManager`,
  and `localStorage`. The two `appState` files export different shapes under
  the same name.
- Settings are read from and written to `~/.UBook/config/user-settings.json`
  through a manager that imports DOM-dependent UI classes. On mobile the
  frontend computes `~/.UBook` itself, which is not the sandboxed app data
  directory the Rust side documents in `paths.rs`.
- `SettingsPage.jsx` is 693 lines and also registers the global
  `perform:search` handler. One component owns settings, search execution and
  TTS config dialogs.
- The Tailwind setup has two sources of truth: a v3 `tailwind.config.js` plus
  `config.css` with v3 directives, and a committed v4 `index.css`. The `dev`
  script runs a watcher that can overwrite the v4 file with the v3 one.
- The UI mixes `.js`, `.jsx`, `.ts` and `.tsx`. `tsconfig.ui.json` is invalid
  (`tsx` is not a compiler option, `moduleResolution: node10` is deprecated),
  and `npm run type-check` fails on a `rootDir` violation before it checks
  anything.
- `npm run build` currently fails: Vite 8 declares `esbuild` as an optional
  peer, the build config explicitly requests the esbuild minifier, and esbuild
  is not installed.

**Reading experience**

- The app always opens on the Foreword, regardless of where the reader was.
  There is no reading-position persistence anywhere in the codebase.
- The navigation panel renders *every section of every part* as a flat list.
  The full book is roughly two thousand entries in one unvirtualised column.
- Opening a section replaces the reader DOM with `innerHTML`. There is no
  React-owned reading state, so scroll position, selection and search context
  are lost at every transition.
- Section content is shown with three competing heading treatments, two
  paragraph-number styles and hard-coded colour accents (lime, indigo, amber,
  emerald).
- Font size, font family and theme are duplicated between the header menu, the
  control bar, the settings page and the reader theme manager.

**Search**

- Search is triggered from the header input or `Ctrl+S`, with the actual
  handler living in the settings page.
- A Lunr index is rebuilt **from scratch on every search** by reading and
  flattening the selected 1–8 MB JSON files. On a phone this can freeze the
  UI for seconds, and it repeats on the next search.
- A second, separate title search exists with different UI (the left panel).
- Results are injected as HTML strings into a modal; pagination state and the
  "load more" logic disagree (`hasMore` compares the total against 10 while
  the first render already shows 10).
- Highlighting is done with regex replacement over raw HTML, then HTML tags
  are restored through random placeholders. It is fragile for any content
  containing `<`, `>` or entity-like text.
- There is no search history, no filter by part, no keyboard navigation, and
  no snippet context.

**Mobile and safe areas**

- `index.html` disables pinch zoom (`maximum-scale=1.0, user-scalable=no`),
  an accessibility regression.
- The root element is `h-[100vh] w-[100vw]`, the body is capped at
  `max-h-[90dvh]` on mobile and the main layout is `h-screen w-screen`.
  Safe-area padding is applied to `#ui-root` while fixed elements ignore it.
- Panels are hard-coded to `h-[90dvh]` / `h-[93vh]`, so they float over the
  header and under the system bars depending on the device.
- Layout decisions are made with `window.innerWidth` checks in render bodies
  and `useMediaQuery` in others; there is no single responsive strategy.
- On-screen keyboard handling is absent: the note composer, search modal and
  settings are fixed overlays that do not react to `visualViewport`.

**Visual language**

- Multiple competing palettes in one screen: `indigo-800` header,
  `#160041` purple buttons, `#004754` teal dark header, `primary` sky-blue,
  `indigo-950` gradients, pink favourites, blue bookmarks, emerald notes.
- Dark mode is a mixture of `#0a0a1f`, `#080819`, `gray-950`, `slate-800` and
  `#0e0e2c`.
- Icons are emoji (📖 🌀 🌍 📜 ✝️ ⭐ 🔖 📔 🎨 🔍) mixed with hand-written SVG paths
  and MUI icons.
- Tap targets as small as the 8 px book indicator; several icon buttons have
  no accessible label.

**Accessibility**

- Zoom disabled; low-contrast text on tinted gradients; no focus trap in the
  modal overlays; no skip link; `aria` attributes only in a few places;
  animations do not respect `prefers-reduced-motion`.

---

## 2. The redesign

### 2.1 Principles

1. **Reading first.** The book is the product. Chrome recedes, text gets the
   space and the typography.
2. **One obvious next action.** On launch the app offers *continue where you
   left off*, not a table of contents.
3. **Never lose the reader's place.** Section and scroll position survive
   restarts, navigation, search jumps and orientation changes.
4. **Search is a command, not a page.** `Ctrl/Cmd+K` anywhere, type, arrow,
   enter.
5. **One state, one source of truth.** A single React store for UI state; one
   persistence adapter; one settings file.
6. **The platform is not an afterthought.** Safe areas, keyboard insets and
   touch targets are part of the layout primitives, not patches on top.
7. **Calm, editorial, distinctive.** Paper and ink instead of neon gradients.

### 2.2 Information architecture

Four primary destinations, identical on every form factor:

| Destination | Purpose |
|---|---|
| **Home** | Continue reading, recently read, browse the five parts, library shortcuts, random passage |
| **Read** | The reader itself: paper/section content, typography controls, selection actions |
| **Saved** | Bookmarks, favourites, notes and highlights in one searchable library |
| **Settings** | Appearance, reading, search, audio, data, about |

Search and the book table of contents are *global overlays*, reachable from
every destination (`Ctrl/Cmd+K`, the search button, the menu button).

### 2.3 Layouts

**Desktop (≥ 1024 px)**

```
┌───────────────┬──────────────────────────────────────────────┐
│ Sidebar 300px │ Top bar: breadcrumb · search · actions       │
│  brand        ├──────────────────────────────────────────────┤
│  search       │                                              │
│  Home         │   Reader column, max 68ch, centred           │
│  Read         │                                              │
│  Saved        │                                              │
│  Settings     │                                              │
│  ──────────   │                                              │
│  Book tree    │                                              │
└───────────────┴──────────────────────────────────────────────┘
```

**Tablet (640–1023 px)** – sidebar becomes an overlay drawer; reader centred;
top bar keeps search and typography actions.

**Mobile (< 640 px)** – single column, top bar with menu + title + search, a
bottom navigation bar with four items, all padded by the safe-area insets.
Reader controls collapse into a bottom sheet (`Aa`) and the selection
toolbar docks above the keyboard.

### 2.4 Visual system

Editorial, warm, quiet: parchment surfaces, ink text, lapis primary, antique
gold accent. No gradients on interactive elements, no neon. Serif for the book
and headings, a system sans for UI, a mono for paragraph references.

**Light palette**

| Token | Hex | Use |
|---|---|---|
| `--ub-bg` | `#F5F1E8` | app background (parchment) |
| `--ub-surface` | `#FCFAF4` | panels, reader paper |
| `--ub-surface-raised` | `#FFFFFF` | dialogs, popovers |
| `--ub-surface-sunken` | `#EDE7DA` | input wells, hover fills |
| `--ub-text` | `#211F2B` | primary text (ink) |
| `--ub-text-soft` | `#4B4859` | body secondary |
| `--ub-muted` | `#676370` | metadata, placeholders (4.7:1 on parchment) |
| `--ub-border` | `#E0D9CA` | hairlines |
| `--ub-border-strong` | `#CFC6B3` | inputs, focus outlines |
| `--ub-primary` | `#33477F` | actions, active states (lapis) |
| `--ub-primary-hover` | `#263763` | hover |
| `--ub-primary-soft` | `#E6E9F4` | selected rows, chips |
| `--ub-accent` | `#8A641F` | highlights, part marks (gold, ≥4.5:1 for text) |
| `--ub-accent-soft` | `#F3E9D2` | highlight fill |
| `--ub-danger` | `#A6453B` | destructive |
| `--ub-success` | `#2E6F54` | confirmations |
| `--ub-rose` | `#A84E6E` | favourite identity (hearts) |

**Dark palette**

| Token | Hex |
|---|---|
| `--ub-bg` | `#0F1117` |
| `--ub-surface` | `#161923` |
| `--ub-surface-raised` | `#1C202C` |
| `--ub-surface-sunken` | `#0B0D12` |
| `--ub-text` | `#ECE8DD` |
| `--ub-text-soft` | `#C9C4B8` |
| `--ub-muted` | `#9793A1` |
| `--ub-border` | `#2A2E3B` |
| `--ub-border-strong` | `#3A3F50` |
| `--ub-primary` | `#97A8F2` |
| `--ub-primary-hover` | `#B3C0FF` |
| `--ub-primary-soft` | `#232945` |
| `--ub-accent` | `#D8B36A` |
| `--ub-accent-soft` | `#342C1C` |
| `--ub-danger` | `#E08A80` |
| `--ub-success` | `#7BC4A4` |
| `--ub-rose` | `#E7A0B8` |

**Reading themes** (independent of the app theme, applied to the reader paper)

| Theme | Background | Text |
|---|---|---|
| Paper | `#FCFAF4` | `#24222E` |
| Sepia | `#F3E7CE` | `#3B2F23` |
| Night | `#12141C` | `#D7D2C6` |
| Ink | `#0B0B0C` | `#EDEDED` |

**Part accents** (small markers only, never large fills)

| Part | Accent |
|---|---|
| Foreword | `#A47B2C` gold |
| I Central & Superuniverses | `#33477F` lapis |
| II Local Universe | `#2E6F6B` teal |
| III History of Urantia | `#A05A3C` terracotta |
| IV Life & Teachings of Jesus | `#6B4A78` plum |

**Highlight colours** – Amber `#F2C94C`, Sage `#9CCB9C`, Sky `#9CC4E4`,
Rose `#E8A3A3` (rendered at 30–45 % opacity behind text).

**Typography**

| Role | Stack | Size / weight |
|---|---|---|
| Book & headings | `ui-serif, Georgia, Cambria, "Times New Roman", serif` | section title 30–36, paper title 24, body 19 (adjustable 15–28), lh 1.75 |
| UI | `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | 12–16 |
| Reference / mono | `ui-monospace, "SF Mono", Menlo, Consolas, monospace` | 11–12 |

**Spacing** 4 px base. **Radii** 6 (chips), 10 (inputs/buttons), 14 (cards),
20 (sheets), full (pills). **Motion** 160 ms ease-out for controls, 240 ms for
sheets, all disabled under `prefers-reduced-motion`.

### 2.5 Feature inventory

**Present today (kept, rebuilt on the new shell)**

- Offline reading of the complete book, five parts, 196 papers plus Foreword
- Part/section navigation and previous/next section
- Full-text search and section-title search
- Bookmarks, favourites and notes
- Adjustable font size/family and light/dark theme
- Read aloud (native TTS)
- Focus mode (distraction-free reading)
- Random passage panel

**Improved**

| Area | Change |
|---|---|
| Navigation | Hierarchical, searchable Part → Paper → Section tree, expanded on demand instead of a flat list of ~2000 rows |
| Search | Command palette, one index built once (batched, non-blocking), instant substring fallback while indexing, snippets, keyboard navigation, part filter, history, title mode |
| Reader | Editorial typography, 68ch measure, four reading themes, paragraph references, progress bar, prev/next cards, keyboard shortcuts |
| Settings | Every control works or is removed; grouped in one sheet; persisted through one adapter |
| Persistence | One cross-platform store (`plugin-store` on Tauri, `localStorage` in the browser preview) instead of five ad-hoc files and globals |
| Saved items | One library with tabs and filtering; items open at their exact reference; deletion with undo-safe confirmation |
| TTS | Player surfaces in the reader with play/pause/stop and chunks long sections to the engine limit |
| Mobile | Real responsive layout, safe areas, keyboard-aware sheets, 44 px targets |
| Focus mode | Chrome (sidebar, top bar, bottom nav) hides completely; Escape or one floating button exits |
| Accessibility | Zoom re-enabled, labelled controls, focus-trapped dialogs, reduced motion, visible focus rings |
| Build health | One Tailwind source, valid tsconfigs, a type-check that runs, a build that succeeds |

**New**

- **Resume on launch** – section *and* scroll position restored after restart,
  app suspension or update.
- **Continue reading** card plus **recently read** history on Home.
- **Highlights** – four colours, persisted, listed in Saved, created from the
  selection toolbar.
- **Selection toolbar** – highlight, note, copy, bookmark, listen.
- **Search history** and **search within the current part**.
- **Reading progress** – a position bar in the reader and an overall
  book-position indicator on Home and the sidebar.
- **Reading themes** independent of the app theme.
- **Random passage** card.
- **Keyboard shortcuts** for search, settings, section navigation and text size
  (documented in Settings).
- **Browser preview mode** – the UI runs in a plain browser with bundled
  content and local persistence, so the reading experience can be developed
  and verified without a Tauri window.

**Deliberately out of scope** (kept from the project's future plans): community
forum, translations, bundled audio, cloud sync.

### 2.6 Safe-area strategy

1. `index.html` uses `viewport-fit=cover`,
   `interactive-widget=resizes-content`, and **keeps pinch zoom enabled**.
2. Exactly one place consumes the insets: CSS custom properties
   `--safe-top/right/bottom/left: env(safe-area-inset-*)` on `:root`.
3. The app shell is `height: 100dvh` (with `--app-height` driven by
   `visualViewport` when the keyboard is open). Header gets top inset, bottom
   navigation gets bottom inset, drawers get left/right insets.
4. No nested `90dvh` containers. Scrollable regions are
   `flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain`.
5. Dialogs are `max-height: calc(100dvh - safe areas)` and pad their own
   bottom for the keyboard.

### 2.7 Technical architecture

```
src/ui/app/
  App.tsx                 providers + shell
  types.ts                book, settings, progress, collection types
  lib/
    env.ts                Tauri detection
    persist.ts            key-value adapter (plugin-store / localStorage)
    collections.ts        bookmarks, favourites, notes, highlights adapters
    book.ts               content repository + lookup + references
    search.ts             batched Lunr index, title search, snippets
    settings.ts           defaults, load/save, theme application
    progress.ts           resume + history
  state/AppContext.tsx    single React store (reducer + context)
  components/             shell, home, reader, search, library, settings, ui
```

- React owns the UI; no portal bridge and no DOM injection in the new shell.
  The legacy tree is left untouched but is no longer imported by the app.
- Content is read through the existing Rust commands on Tauri and fetched from
  `src/assets/files` in browser preview mode.
- Bookmarks/favourites/notes keep using the native Rust-backed APIs so files
  remain compatible with the old build; browser preview falls back to
  `localStorage`.
- Progress, history, highlights, search history and settings use the Tauri
  store plugin (`store:default` is already in both capability sets) with a
  `localStorage` fallback.
- `src/styles/index.css` is the single Tailwind v4 entry point. The obsolete
  v3 watcher is removed from the dev pipeline.

### 2.8 Decisions

| # | Decision | Alternatives | Motivation |
|---|---|---|---|
| 1 | Rebuild the UI in `src/ui/app` and leave legacy modules unimported | Incremental restyle of existing components | The problems are architectural (DOM-driven rendering, five stores). Restyling keeps the coupling and the resume/search work would still fight it. Leaving legacy files untouched avoids a destructive rewrite of working code. |
| 2 | React state instead of the portal bridge | Keep portals and event bus | Portals add indirection with no benefit now that the whole shell is React. Direct state makes resume, focus and keyboard handling tractable. |
| 3 | Keep the Rust data layer and native file formats | New database | The backend works and is cross-platform; changing it risks user data for no UX gain. |
| 4 | `plugin-store` for new preferences/progress | Raw `~/.UBook` paths | On Android `dirs::home_dir()` is not the sandbox; `plugin-store` resolves the correct app data directory on every platform. |
| 5 | One settings file and one adapter | Continue with `SettingsManager` + `localStorage` | Removes the five-store split and the DOM imports from settings persistence. Existing `user-settings.json` values are migrated on first load when readable. |
| 6 | Resume stores section reference plus scroll ratio | Scroll pixels only | Pixels break with font size, window size and platform; the reference is stable and the ratio restores the visual position within the section. |
| 7 | Search index built once, lazily, in batches | Rebuild per search (today); prebuilt index file | Rebuilding is the current bottleneck. A prebuilt index would add a large bundle artifact and a build step; batched lazy build keeps the repo simple and the UI responsive. Substring results are shown while it builds. |
| 8 | Custom lightweight state instead of Zustand/Redux | Add a state library | One provider with `useReducer` covers the app; no new dependency for a small offline app. |
| 9 | System font stacks, no downloaded fonts | Bundle Inter / Source Serif | The app is offline-first and ships on mobile; system stacks avoid megabytes of font payload and FOUT. |
| 10 | Warm paper/ink palette with lapis and gold | Keep indigo/purple/teal mix | The book is a contemplative text; the palette should feel editorial and calm, and one coherent palette fixes the current visual noise. |
| 11 | Four destinations + global search/TOC overlays | More tabs | Matches the actual jobs (read, find, collect, configure); everything else is reachable in one tap. |
| 12 | Browser preview fallback | Require a Tauri window for every UI check | A webview window cannot always be launched in this environment; the fallback makes the UI testable and is harmless in production (guarded by Tauri detection). |
| 13 | Fix Vite minifier instead of adding esbuild | Install esbuild | Vite 8 ships the oxc minifier; the explicit esbuild request was a v7 leftover. Removing it fixes the build without a new dependency. |
| 14 | Remove the v3 Tailwind watcher from the pipeline | Keep both configs | Two sources of truth already fight each other; v4 via the Vite plugin is sufficient. The stale v3 files stay in the repository but nothing runs them. |

### 2.9 Verification plan

- `npm run type-check` passes.
- `npm run build:react` succeeds.
- Browser preview at desktop (1440), tablet (834) and mobile (390) widths:
  screenshots reviewed for overflow, contrast and hierarchy.
- Scripted interaction checks: open a section, scroll, reload, confirm the same
  section and position; search and open a result; bookmark and confirm it in
  Saved; create a highlight; change a setting and confirm it survives reload.
- Safe-area simulation with `env()` overrides is checked in the layout tests.

---

## 3. Implementation notes

Choices made while building that refine the plan above.

**Settings surface.** The legacy settings object carried controls that no
longer do anything: `search.defaultParts` (the palette now has its own part
filter), `search.historySize` (recent searches are capped at 12 chips),
`audio.pitch` (the audio player has no pitch control) and
`appearance.fontSize` (the interface scale is fixed by the design system).
Those keys are ignored during migration instead of being shown as dead
controls. `audio.speed` is real: it is applied as the playback rate of the
generated speech. Migration keeps the theme, reader size/spacing/justification,
search mode, search-history preference and speech speed from the old
`user-settings.json`.

**Search.** The index is built from the combined book document so every part is
covered by one index. Results are capped at three paragraphs per section to
keep one long section from dominating the list. The palette (and Lunr) is a
lazy-loaded chunk, so the initial app bundle does not pay for search until it is
opened. Title search needs no index.

**Storage.** Bookmarks, favourites and notes still go through the native Rust
file APIs so files stay compatible with older builds. Progress, history,
highlights, search history and settings use the Tauri store plugin, which
resolves the correct app data directory on Android and iOS; the browser preview
uses `localStorage`. Progress is written at most every ~700 ms while scrolling,
plus on section change, app hide and page unload.

**Robustness.** The new shell is wrapped in an error boundary with a recovery
screen; the legacy `confirm()` calls are replaced by an in-app confirm dialog;
all dialogs trap focus and restore it on close.

**Platform notes.** The Android activity now declares
`windowSoftInputMode="adjustResize"` and the viewport keeps pinch zoom enabled
and uses `interactive-widget=resizes-content`. The shell height follows
`visualViewport` so sheets and the search field stay above the keyboard.

---

## 4. Verification record

Run on 2026-12-20 on the development machine.

| Check | Result |
|---|---|
| `npm run type-check` (`tsconfig.common.json` + `tsconfig.ui.json`) | Passes |
| `npm run build:react` | Passes; main chunk ≈ 572 kB (164 kB gzip), search palette lazy chunk ≈ 44 kB |
| Production build of the old UI, for comparison | ≈ 1.0 MB (284 kB gzip) |
| `ui-shot` layout scan, 1440×900 / 768×1024 / 390×844, light and dark | 0 hard problems; no horizontal overflow, broken images, unlabeled controls or sub-44 px targets on the audited screens |
| WCAG AA contrast scan (Home, Reader × 4 reading themes, Search, Saved, Settings; light and dark) | 0 failures after adjusting muted/accent colours, the sepia reference colour and the search-term opacity |
| Resume | Scrolled section 32:2 to 700 px, reloaded: restored to 700 px |
| Search | `melchizedek`: 60 ranked full-text results; 46 in titles mode; part filter narrowed to 6; opening a result scrolled paragraph 35:1.1 to 24 px below the top |
| Navigation boundaries | End of Foreword → Paper 1 §0; end of Part II → Paper 57 §0; start of the book has no previous |
| Safe areas | Simulated `--safe-top: 47px` and `--safe-bottom: 34px`: header padded 47 px, bottom nav 34 px, app height 844 px |
| Selection → highlight | Mark rendered in the paragraph and the record persisted in the store |
| Note | Saved from a selection and listed in Saved → Notes with its reference |
| Focus mode | Chrome hides, floating exit appears, Escape restores the layout |
| Mobile reader vs bottom nav | Reader scroll area ends exactly at the nav top (0 px overlap) |

### Known limitations

- A full native Tauri run (Rust compile plus window) was not possible in this
  environment. Native-only paths (TTS playback, the store plugin,
  dialog-based import/export, Android insets) are implemented against the
  existing APIs but were not executed here; the browser preview covers the
  rest of the UI.
- Visual review was partial. The configured vision endpoints were partly
  unavailable and one review was cut off by a step limit. Its concrete
  findings (empty paragraph duplicate, hyphenation, redundant hints,
  selected-row affordance, drawer backdrop) were fixed. The remaining
  screens were checked with automated layout scans and contrast audits rather
  than a human/vision pass.
- Android system back-button integration is not implemented; overlays close
  with Escape or their own buttons.
- The legacy UI tree remains in the repository, unimported, so the old code
  can be referenced or removed in a follow-up.

---

## 5. Second increment

Improvements made after the first verification pass.

**New**
- **Reference jump.** The search palette recognises citation forms
  (`32`, `32:2`, `32:2.3`, `paper 32`, `§ 32:2.3`) and offers a one-row
  "Go to Paper 32 · Section 2.3" action. Enter opens it directly and scrolls to
  the exact paragraph.
- **Paper contents while reading.** The reader header shows the current
  position ("Section 2 of 6 · 8 paragraphs") and a "Paper contents" button that
  opens every section of the current paper, with the current one marked.
- **Full backup and restore.** One versioned JSON file
  (`ubook-backup`) containing settings, reading position, history, search
  history, bookmarks, favourites, notes and highlights. Restore merges into the
  device: existing items are kept, duplicates are detected by reference or
  timestamp.
- **Note editing.** Notes can now be edited from the Saved library (the native
  `notes_update` command was previously unused).
- **Copy with citation.** The selection toolbar can copy the passage together
  with its reference (`…\n\n— The Urantia Book, 32:2.3`).
- **Accessibility polish.** A skip link and a live region for the search
  result count.

**Decisions**

| # | Decision | Alternatives | Motivation |
|---|---|---|---|
| 15 | Restore merges instead of replacing | Wipe and replace | A merge cannot destroy notes or bookmarks the reader collected on this device; duplicates are cheap to detect. |
| 16 | One backup document for everything | Separate per-collection files | Moving devices should be one file, and one version field can migrate the format later. |
| 17 | Reference grammar is `paper[:section[.paragraph]]` | Natural-language parsing | It is exactly how the book cites itself, so it is unambiguous and cheap. |
| 18 | Paper contents lives in the reader header | A separate page | It is a local aid while reading; a page would add navigation noise. |
| 19 | A failed search chunk shows a message instead of crashing | Let the error boundary handle it | Search is an overlay; a missing chunk should never take the reader down. |
| 20 | Favourites use a rose token, not the gold accent | Reuse `--ub-accent` | Gold already means highlights and part marks; favourites need their own identity (the owner asked for a pinkish heart). |
| 21 | App icon is a rounded square with transparent corners | Full opaque square | Task bars and launchers display the icon shape directly; an opaque square reads as a generic block. The runtime window/tray PNGs were also opaque squares and were replaced with the same rounded mark. |

**Verification**
- `npm run type-check` and `npm run build:react` pass.
- Reference `32:2.3` opened Paper 32 §2 with paragraph 32:2.3 exactly 24 px
  below the top of the reader.
- Paper contents listed `Paper 32 · 6 sections`; choosing §3 opened it.
- Note created, edited in Saved, and the new comment persisted.
- Backup export captured a valid `ubook-backup` v1 document (settings,
  progress, 5 history entries, 2 search terms, 1 note, 3 kB).
- Restoring a crafted backup applied: dark theme, reader size 21, bookmark,
  favourite, highlight, note, progress at Paper 5 §2, and search history.
- Cite copied `"The only creation…"` followed by
  `— The Urantia Book, 32:3.1`.
- The paper contents sheet fits a 390×844 viewport with no horizontal
  overflow.
- With a reference parsed, ArrowDown selects the first result and Enter opens
  it; Enter without moving opens the reference (32:4.2 scrolled to 24 px).
- The backup parser drops a malformed position, keeps a valid one, and rejects
  an unknown format version.
- The reference row is 358 px wide in a 390 px viewport: no overflow.

---

## 6. Mobile pass and detail audit

**Mobile-specific changes**
- Form fields use 16 px text on phones (and the denser desktop size from
  `sm:`), which prevents iOS/WebKit from auto-zooming when an input is
  focused. Applies to search, contents filter, saved filter, note composers and
  selects.
- The modal layer is anchored to `--app-height` instead of the layout
  viewport, so bottom sheets and the search field stay above the on-screen
  keyboard on platforms that do not resize the layout viewport.
- Removed the grey tap flash, set `touch-action: manipulation`, stopped
  accidental label selection on buttons while keeping all form fields and book
  text selectable, and added press feedback to buttons and the bottom
  navigation.
- Re-checked every screen at 390×844: all interactive targets are ≥44 px and
  nothing overflows horizontally.

**Detail audit fixes**
- The modal focus effect no longer depends on the caller's `onClose` identity.
  Previously, typing one character in the note editor re-ran the effect and
  moved focus to the close button, discarding the rest of the edit.
- `--ub-paper-muted`, `--ub-paper-border` and `--ub-paper-highlight` are mapped
  into the Tailwind theme. The paper subtitle, metadata and divider were
  previously rendering with missing utilities (invisible divider, full-strength
  subtitle).
- Dark-mode danger buttons use ink text (7.17:1) instead of white (≈2.6:1), and
  the checked switch track is darkened in dark mode (white knob 5.61:1).
- Arrow-key section navigation is ignored while any dialog is open.
- The top bar labels the empty reader "Read", not "Settings".
- The continue card falls back to part/paper metadata when no history entry
  exists.
- Bookmarks use one identity (primary) in the top bar and the contents tree.
- The sidebar shortcut shows `⌘K` on Apple platforms.
- Every Saved empty state offers the same action: continue reading, or browse
  the book when nothing has been read.
- Segmented controls and Saved tabs use honest `role="group"` +
  `aria-pressed` instead of the tabs pattern without tab behaviour.
- Helper exports moved out of component files (`buildSegments` →
  `lib/highlights.ts`, `splitIntoChunks` → `lib/tts.ts`, `partNumeral` →
  `lib/book.ts`), which stops full page reloads during development.
- Removed unused icons, helpers, hooks and the unused `resolvedTheme` context
  field.

**Verification**
- `npm run type-check` and `npm run build:react` pass.
- `ui-shot` at 390×844 for Home, Reader, Search, Saved and Settings: 0 hard
  problems; only the intentionally `sr-only` skip link is flagged.
- Typing a character in the note editor keeps focus in the textarea
  (`restored noteZ`); the paper subtitle resolves to `#6F6B60` and the divider
  to `#E6DFD0`; ArrowRight with the paper-contents dialog open does not change
  the section.
