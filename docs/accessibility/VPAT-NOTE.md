# Accessibility Conformance Note (VPAT-style)

**Product:** Schemarick Studio (web application)
**Version:** 3.5.2
**Date:** 2026-12-21
**Target standard:** WCAG 2.1 Level AA
**Conformance status:** **Partially conformant** — many requirements are supported and
automated evidence exists, but the product is not fully conformant. Known gaps are listed
below and are tracked in `docs/HARDENING-1000.md` (Domain 16).

This note is an internal accessibility conformance report, not a certified VPAT. It documents
what has been verified, how it was verified, and what has not.

---

## 1. Testing methods

| Method | Status | Evidence |
| --- | --- | --- |
| Unit tests for pure a11y helpers | Done | `tests/a11y-*.test.ts`, `tests/i18n.test.ts`, `tests/domain16-a11y.test.ts` |
| Static JSX audits (icon buttons, dialogs, dock tabs, chart tables) | Done | `tests/a11y-toolbar-audit.test.ts`, `tests/domain16-a11y.test.ts` |
| Contrast ratio computation (WCAG formula) | Done | `src/studio/a11y-palette.ts` + domain16 tests |
| Browser automation (`axe-core`) | **Not done** — no browser/`axe-core` in the environment | item 0797 |
| Manual keyboard-only walkthrough | **Not done** | item 0798 |
| Screen reader testing (NVDA / JAWS / VoiceOver) | **Not done** | no hardware/screen reader available here |

---

## 2. WCAG 2.1 AA criteria summary

Legend: **S** = Supports, **P** = Partially supports, **N/A** = Not applicable, **NE** = Not evaluated.

| Criterion | Status | Notes |
| --- | --- | --- |
| 1.1.1 Non-text content | S | Icon-only buttons carry `aria-label`/`title`; canvas charts have `role="img"`, a label and a data table. |
| 1.2.x Time-based media | P | Hardware demo videos exist in the hardware panel; captions/audio description are not verified. |
| 1.3.1 Info and relationships | P | Inspectors use `<label>`, tables use `<th scope>`, dock uses tablist/tab/tabpanel; some clickable `<div>`/`<span>` controls remain. |
| 1.3.2 Meaningful sequence | S | DOM order follows visual order; dialog focus traps preserve reading order. |
| 1.3.4 Orientation | S | Responsive layout, no orientation lock. |
| 1.4.1 Use of color | P | Status tones always carry label + icon + shape; PCB layer palette is colorblind-safe and CVD-tested. A few inline color-only dots remain. |
| 1.4.3 Contrast (minimum) | P | Theme text tokens and status badges pass AA (automated). Inline component colors have not been exhaustively audited. |
| 1.4.4 Resize text | P | Relative sizing is used, but 200% zoom has not been verified in a browser (0771). |
| 1.4.10 Reflow | P | Responsive CSS exists for narrow viewports; verified by tests only at the stylesheet level. |
| 1.4.11 Non-text contrast | S | Every PCB layer color is ≥ 3:1 against its canvas; focus rings are high contrast. |
| 1.4.12 Text spacing | NE | Not tested. |
| 1.4.13 Content on hover/focus | P | Menus are dismissible with Escape; tooltips are native `title` attributes. |
| 2.1.1 Keyboard | P | Most controls are native buttons/inputs; drag interactions have partial keyboard alternatives; full workflow not verified (0798). |
| 2.1.2 No keyboard trap | S | Modal focus traps cycle Tab/Shift+Tab and always exit with Escape. |
| 2.1.4 Character key shortcuts | P | Single-key canvas shortcuts are ignored inside text fields, but there is no user setting to remap/disable them. |
| 2.2.x Enough time | N/A | No time limits on core workflows. |
| 2.3.1 Three flashes | S | Reduced-motion media query disables animations. |
| 2.4.1 Bypass blocks | S | `.skip-link` is present. |
| 2.4.3 Focus order | P | Logical order in owned components; not exhaustively verified across all views (0753). |
| 2.4.7 Focus visible | S | `:focus-visible` outline rules for both themes and forced-colors mode. |
| 2.5.1 Pointer gestures | P | Pinch zoom has +/- alternatives; dragging relies on pointer with partial keyboard nudge alternatives. |
| 2.5.3 Label in name | P | Visible labels generally match accessible names; not audited everywhere. |
| 3.1.1 Language of page | S | `index.html` declares the document language; no localized builds yet. |
| 3.2.x Predictable | S | No unexpected context changes on focus. |
| 3.3.1 Error identification | S | Numeric inspector errors are inline text (`role="alert"`), never color-only. |
| 3.3.2 Labels or instructions | S | Inspector and form fields have labels or `aria-label`. |
| 4.1.2 Name, role, value | P | Native semantics preferred; remaining clickable divs are listed as gaps. |
| 4.1.3 Status messages | P | `role="status"`/`aria-live` used in several panes; not every async state change is announced (0761). |

---

## 3. Keyboard reference

All shortcuts use `Mod` = `Ctrl` on Windows/Linux, `⌘` on macOS. Single-key shortcuts are
ignored while typing in an input, textarea or select.

### Global / Studio
| Keys | Action |
| --- | --- |
| `?` | Toggle the keyboard shortcuts overlay |
| `Esc` | Close overlay/menu, cancel wiring, clear selection |
| `Mod+Z` / `Mod+Shift+Z` | Undo / redo |
| `Mod+K` | Command palette (where the palette is available) |
| `Tab` / `Shift+Tab` | Move focus; inside a dialog focus cycles within the dialog |

### Schematic / PCB canvas
| Keys | Action |
| --- | --- |
| Arrow keys | Nudge selection, otherwise pan |
| `Shift+Arrow` | Pan faster |
| `+` / `-` / `0` | Zoom in / out / reset |
| `F` or `Home` | Fit view |
| `R` / `Shift+R` | Rotate selection clockwise / counter-clockwise |
| `X` / `Y` | Flip selection |
| `Delete` / `Backspace` | Delete selection |
| `Mod+A` / `Mod+C` / `Mod+X` / `Mod+V` / `Mod+D` | Select all / copy / cut / paste / duplicate |
| `V` / `H` / `M` / `T` | Select / pan / measure / track tool |
| `G` | Cycle grid size |

### Dialogs and dock
| Keys | Action |
| --- | --- |
| `Esc` | Close the dialog and restore focus to the opener |
| `Tab` / `Shift+Tab` | Cycle focus inside the dialog |
| Arrow keys / `Home` / `End` | Move between dock layer tabs and menu items |

---

## 4. Known gaps and limitations

1. **Automated browser audits are not wired into CI** (`axe-core` is not installed; item 0797).
2. **The full keyboard-only workflow** (create → place → wire → sim → PCB → DRC → export) has not been walked end-to-end (item 0798).
3. **No screen-reader testing** has been recorded for this release.
4. **Some dialogs are not yet covered by the shared `dialog-a11y` helper** (library modals, industrial console, shortcuts overlay and Studio-level menus) (item 0751).
5. **Clickable `<div>`/`<span>` elements remain** in a few views instead of semantic buttons (item 0762).
6. **200% browser zoom / reflow** has not been verified (item 0771).
7. **Contrast outside the theme token system** (inline colors in components) has not been exhaustively measured (item 0755).
8. **No translated locale ships yet.** The i18n catalog and RTL layout rules are ready, but the UI is English; component names and net names may be technical English by nature (items 0774, 0776).
9. **Canvas drag interactions** are pointer-first; keyboard alternatives cover nudging/selection but not every gesture (item 0788).
10. **Hardware video content** may lack captions (not audited).

---

## 5. Intentional design constraints

- **EDA file numbers are always ASCII** with a `.` decimal separator, never localized
  (netlists, CSV, Gerber coordinates, JSON). Localized formatting is only allowed in the UI;
  `src/studio/i18n-format.ts` documents and enforces this boundary.
- **Schematic and PCB canvases stay LTR** even if the UI chrome is mirrored for an RTL locale.
- Status is never conveyed by color alone: each status tone has a label, icon and shape.
- The product is dark-first, with a light theme that redefines all text and status tokens for AA contrast.

---

## 6. Reporting an accessibility issue

Open an issue at <https://github.com/bnbcast/Schemarick/issues> describing the page, the assistive
technology used, and what you expected. Keyboard and screen-reader reports are especially valuable.
