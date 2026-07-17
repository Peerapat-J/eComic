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

## Reader theme editor — 2026-07-18

### Comparison target

- User-provided Codex theme-settings reference: a compact, flat settings list with a left-aligned label, a thin divider, and one compact color-plus-HEX control on the right.
- Implementation: `http://127.0.0.1:5174/#/series/energy-school-mission/episodes/why-is-the-air-conditioner-still-28`, Reader Settings → Theme. Verified in the local browser at desktop size.

### Result

- Theme cards remain unchanged and continue to use the single settings-content scrollbar.
- The editor now has a light divider before it; individual color rows no longer have their own card background or outer container.
- Each row uses a compact theme-colored control with a circular swatch, native color picker, and HEX input. The browser's default white input surface was removed for dark themes.
- Color descriptions remain available through each row's hover title while the visual list stays compact.

### Findings

No actionable P0, P1, or P2 visual findings at the inspected desktop state.
