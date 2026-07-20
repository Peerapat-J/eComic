# Design QA — Issue #3

## Comparison target

- Source visual truth: the committed cover reference at
  [`public/content/energy-school-mission-cover.png`](public/content/energy-school-mission-cover.png)
  and the supplied comic-page references. These establish the actual series artwork, manga tone, Thai title treatment, and the current single-episode scope; they are not a reference for a website layout.
- Implementation: the committed desktop capture at
  [`docs/qa/issue-3-home-desktop.png`](docs/qa/issue-3-home-desktop.png), taken from the local demo at a desktop viewport on 2026-07-17. Reproduce it with `npm run dev -- --host 127.0.0.1` and open the printed local URL.
- State: local development demo content, one published series and one published episode.

## Full-view comparison evidence

The implementation presents the supplied Episode 1 cover as the visual anchor, then concentrates the page on one series title and one episode card. This avoids the empty multi-card/rail treatment that would misrepresent the current catalogue size. The composition deliberately uses a dark, content-first reading-platform surface rather than the colourful school-information-poster style used in the supplied artwork.

Focused region comparison was not needed: the source assets are cover and comic-page artwork rather than a screen layout, and the implementation uses the full cover as the only image region.

## Required fidelity surfaces

- Fonts and typography: high-contrast Thai-capable system fallbacks create one clear display hierarchy for the series title, with compact metadata and episode labels kept subordinate. No text is truncated at the inspected desktop state.
- Spacing and layout rhythm: one cover, one text column, and one episode row use generous but bounded spacing. The single-entry state remains intentional rather than sparse.
- Colors and visual tokens: near-black background, off-white content, slate dividers, and restrained teal status accents separate the platform UI from the bright supplied comic art.
- Image quality and asset fidelity: the user-supplied cover is reused directly and cropped in its frame without replacing it with synthetic artwork. The crop preserves the title, main characters, remote, and 28°C visual hook.
- Copy and content: copy identifies the actual project, the single series, Episode 1 title, and the 3–5 page reading length without claiming a larger catalogue.

## Findings

No actionable P0, P1, or P2 visual findings at the inspected desktop state.

## Follow-up polish

- Replace the temporary locally supplied cover screenshot with the clean exported cover asset when it is available; the current source includes a thin PDF-viewer edge at the top.
- Verify the real Supabase-backed content state after the first series and episode are inserted.

## Comparison history

1. Initial capture showed the cover before image decode completed. The capture was repeated after the series heading and image were visible.
2. The cover crop was tightened to prioritise the artwork and remove most surrounding viewer chrome. The revised desktop capture was reviewed.

final result: passed

## Reader theme selection — 2026-07-18

### Comparison target

- User direction: retain the theme cards but remove the custom color editor to keep reader settings focused.
- Implementation: `http://127.0.0.1:5174/#/series/energy-school-mission/episodes/why-is-the-air-conditioner-still-28`, Reader Settings → Theme. Verified in the local browser at desktop size.

### Result

- Theme cards remain the only theme control and continue to use the single settings-content scrollbar.
- Selecting a card applies that preset immediately and persists the selected theme.
- No custom color picker, HEX editor, or reset action remains in the reader settings.

### Findings

No actionable P0, P1, or P2 visual findings at the inspected desktop state.

---

# Design QA — Mobile reader wireframe

- Design source: [eComic Mobile Reader wireframe](https://www.figma.com/design/cObtH8iWtc1x3MdrRUY25D) (`2:2`)
- Implementation route: `#/series/energy-saving-classroom/episodes/energy-school-mission-chapter-1`
- Mobile viewport: `390 × 844`
- Desktop viewport: `1440 × 900`

## Visual comparison

- Compact mobile controls match the approved hierarchy: reader label, accented series title, chapter, and three 44px-or-larger controls.
- The mobile settings surface opens as a right-side 90% drawer with a dimmed backdrop; comic artwork remains the real Supabase content rather than wireframe placeholders.
- Selected rating stars use a solid accent fill and tinted control surface; unselected stars remain outlined.
- Desktop retains the existing sticky right-hand reader panel without adopting the mobile overlay.
- Reader color themes continue to drive all surfaces; comparison screenshots used the Default theme from the wireframe.

## Interaction checks

- Drawer opens from Chapter, Page, and Menu controls.
- X, Escape, and backdrop close the drawer; document scrolling is locked while it is open.
- Compact controls hide on downward scroll, return on upward scroll, and return when the comic canvas is tapped.
- Long-strip page tracking starts at `1 / 4`, recalculates after image layout completes, and reaches `4 / 4` at the document end.
- Mobile and desktop controls remain keyboard accessible, with focus moved to the drawer close button when opened.

## Automated checks

- `npm test -- --run`: 15 files, 42 tests passed.
- `npm run lint`: passed.
- `npm run type-check`: passed.
- `npm run build`: passed.

## Final result

passed

---

# Design QA — Shared application theme

- Date: 2026-07-19
- Scope: Catalog, authentication/access pages, Admin home, Content Manager,
  reading dashboard, administrator permissions, and Audit Log.
- Visual source of truth: the Reader Default theme, captured at desktop and
  mobile sizes in `/tmp/ecomic-theme-source-reader-default.png` and
  `/tmp/ecomic-theme-source-reader-mobile.png`.
- Implementation captures: `/tmp/ecomic-theme-after-catalog-natural.png`,
  `/tmp/ecomic-theme-after-catalog-mobile.png`,
  `/tmp/ecomic-theme-after-admin-content-desktop.png`,
  `/tmp/ecomic-theme-after-admin-content-mobile.png`,
  `/tmp/ecomic-theme-after-admin-home-mobile.png`,
  `/tmp/ecomic-theme-after-dashboard-mobile.png`,
  `/tmp/ecomic-theme-after-users-mobile.png`, and
  `/tmp/ecomic-theme-after-audit-mobile.png`.
- Combined comparison evidence:
  `/tmp/ecomic-theme-reader-admin-comparison.png`,
  `/tmp/ecomic-theme-reader-admin-mobile-comparison.png`, and
  `/tmp/ecomic-theme-catalog-before-after.png`.

## Fidelity review

- Typography: the application now shares one Thai-capable font stack, one
  display-title scale, compact eyebrow styling, and consistent control text.
  Admin titles remain intentionally larger than Reader control labels so each
  page keeps its information hierarchy.
- Spacing and layout: all surfaces use shared page gutters, content widths,
  control heights, border radii, and panel spacing. Catalog retains its
  content-first composition while Admin keeps its task-oriented forms and
  tables.
- Colors and tokens: the Reader Default near-black canvas, dark gray controls,
  slate borders, off-white text, muted text, and orange accent now drive the
  application shell. Admin stays on this fixed default palette in this round
  and does not follow the Reader's user-selectable theme.
- Components and states: buttons, form controls, panels, page headers, status
  messages, table containers, and dangerous actions share central primitives.
  Existing loading, empty, error, disabled, focus, and selected states remain
  distinguishable.
- Responsive behavior: at 390 x 844, Admin headers stack, action buttons become
  full width where appropriate, the dashboard summary becomes one column, and
  tabular Admin data becomes labeled cards. Catalog intro content stacks into
  one column. No horizontal overflow was observed.
- Accessibility: semantic buttons, links, selects, inputs, labels, headings,
  tables, details/summary controls, and visible focus outlines are retained.
  Mobile controls meet or exceed the shared 44px control height.
- Assets: existing Supabase-backed cover and comic imagery are reused without
  replacement, synthetic artwork, or CSS illustrations.

## Interaction and runtime checks

- Catalog episode link opens the published Reader route.
- Audit Log detail rows expand and collapse correctly.
- Authenticated Admin routes render the expected Super Admin content at
  desktop and mobile sizes.
- Browser QA found only pre-existing environment noise: a Chrome extension
  message-channel error and the existing Supabase warning about multiple
  GoTrueClient instances. Neither was introduced by the theme changes or
  affected the verified interactions.

## Findings

No actionable P0, P1, or P2 visual, responsive, interaction, or accessibility
findings remain in the inspected states. The responsive work was completed
inside the Admin/Catalog alignment change, so a separate corrective mobile
commit was not required.

final result: passed

---

# Design QA — Analytics dashboard responsive layout

## Source of truth

- Reported broken state: `/var/folders/sk/13qhfl4j5r3g7x5bcn5ttx_c0000gn/T/codex-clipboard-1299807d-f6b2-446c-b712-d71d8edc3aa9.png`
- Verified implementation: `/private/tmp/ecomic-dashboard-responsive-after-900-viewport.png`
- Route: `http://127.0.0.1:5174/#/admin/dashboard`
- Visual state: authenticated dashboard shell with analytics load-error fallback (the new Supabase analytics migrations are not yet available in the connected project)

## Full-view comparison

The reported state overflowed horizontally: at a 900 px viewport the document measured 1,214 px wide. Filter controls, tabs, the error card, and supporting copy were clipped outside the visible page. The corrected 900 px capture fits the document to the viewport with the complete header, filters, tabs, error state, and footer copy visible without page-level horizontal scrolling.

## Focused comparison

The analytics filter surface was the source of the overflow. Its fixed eight-column grid is now responsive:

- 8 columns on wide desktop displays
- 4 columns on laptop and compact desktop displays
- 2 columns on small tablets
- 1 column on phones

Quick date presets wrap on narrow screens. Dashboard tabs and metric switches contain their own overflow instead of widening the document. The focused filter comparison therefore covers the only layout region that exceeded the viewport; no additional image-region crop was needed.

## Responsive verification

| Viewport width | Document overflow | Filter columns |
| --- | --- | --- |
| 1,440 px | No | 8 |
| 1,366 px | No | 8 |
| 1,200 px | No | 4 |
| 1,024 px | No | 4 |
| 900 px | No | 4 |
| 768 px | No | 4 |
| 760 px | No | 2 |
| 640 px | No | 1 |
| 480 px | No | 1 |
| 390 px | No | 1 |
| 320 px | No | 1 |

## Fidelity surfaces

- Fonts: existing application typefaces and hierarchy preserved.
- Spacing: desktop density preserved; compact displays stack the header and reduce column count without compressing controls below usable sizes.
- Colors and borders: existing shared analytics theme preserved.
- Images: no image assets were changed.
- Copy: labels, dates, tab names, error state, and explanatory copy are unchanged.
- Tables: analytics session rows switch to labelled cards on phones so populated data will not force page-level horizontal scrolling.

## Comparison history

1. Reproduced the reported state at 900 px and measured 1,214 px of document width.
2. Traced the excess width to the fixed analytics filter grid and unconstrained navigation/table wrappers.
3. Added fluid container constraints, responsive column breakpoints, internal navigation scrolling, and mobile session cards.
4. Rechecked viewport widths from 320 px through 1,440 px; every width matched its document width and browser console output remained clean.

## Findings

- No remaining P0, P1, or P2 responsive-layout findings.
- Populated chart and session-table visual QA still requires the analytics migrations in the connected Supabase project; responsive chart grids and table markup are covered by the component suite and CSS inspection.

## Result

passed
