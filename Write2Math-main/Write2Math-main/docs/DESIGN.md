# Write2Math design guide

Short reference for the interface. The tokens live in `src/app/globals.css`.

## Direction

A calm math workspace: one handwriting input pane on the left, one typeset result pane on the right.
One accent colour (mahogany red) is used for the primary action and focus. Everything else is
near-white surfaces with near-black ink.

## Type

| Role | Family | Use |
| --- | --- | --- |
| Body and UI | IBM Plex Sans (400, 500, 600) | Labels, buttons, body text |
| Display and math | STIX Two Text | Page headline, typeset results |
| Code | IBM Plex Mono (400, 500) | LaTeX source, symbol slashes |

- Headline: `clamp`-like Tailwind sizes, line-height near 1.1, tight tracking.
- Body: 1.5 line-height or looser, max width 65-75 characters.
- Text fields on narrow screens use 16 px text so iOS does not zoom on focus.

## Colour and contrast

Tokens: `--palette-*` raw colours, `--background`, `--foreground`, `--primary`, `--border`, `--input`,
`--destructive` for semantic use.

| Pair | Ratio | Use |
| --- | --- | --- |
| `#0b090a` ink on `#f5f3f4` background | > 16:1 | Body text |
| `#a4161a` accent on `#ffffff` | ~7.5:1 | Links, eyebrow labels, active states |
| `#ffffff` on `#a4161a` | ~7.5:1 | Primary button label |
| `#8f8483` control border on `#ffffff` | 3.6:1 | Text field and control borders |
| `#660708` on `#f5f3f4` | ~10:1 | Error and review text |

Rules:

- Borders for inputs and controls use `--palette-control` (3:1 minimum for non-text UI).
- Errors and warnings show an icon or text label with the colour, never colour alone.
- `@media (prefers-contrast: more)` darkens borders and input lines.
- `@media (prefers-reduced-transparency: reduce)` makes translucent surfaces solid.

## Spacing and layout

- Base scale: 4, 8, 12, 16, 24, 32, 48 px.
- Page gutters: 16 px on phones, 28 px on larger screens.
- Workspace grid: 12 columns at `xl` (7 for input, 5 for result); one column below `xl`.
- Touch targets: at least 44 x 44 px on touch pointers, 32 px with a mouse.

## Motion

Tokens:

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--dur-press: 120ms;
--dur-state: 160ms;
--dur-overlay: 240ms;
```

Rules:

- Hover movement and hover shadows only apply with a fine pointer (`@media (hover: hover)`);
  touch devices get the resting state.
- Buttons respond on press with `scale(0.97)`.
- Animate `transform` and `opacity`. Do not animate `width`, `height` or spacing.
- Cards that flip use `--ease-in-out` at 420-500 ms (deliberate, occasional action).
- Status changes (copy, convert) fade in with opacity, the same timing as their exit.
- `prefers-reduced-motion: reduce`: no keyframes, no movement; colour and opacity transitions stay.

## Components and states

- Every button has default, hover, focus-visible, active and disabled states.
- Focus ring: 2 px solid `#ba181b` with 2 px offset. The flip card draws its ring on its face.
- Confirming a destructive action (remove page, delete shared examples) uses the shared
  `AlertDialog`: clear title, one cancel, one destructive action, Escape cancels, focus is trapped
  and returned to the trigger.
- The brand preloader (`Preloader.tsx`) is a drafting-paper title card: faint 28 px grid, warm glow and four
  proof-sheet crop marks. One red stroke draws the Σ (700 ms from 180 ms), the `Write2Math` wordmark in STIX
  rises letter by letter (460 ms each, 44 ms apart, from 620 ms), the `Handwriting to LaTeX` caption rises at
  1150 ms, and a hairline rule typesets in at 1300 ms. Three proof ticks track real readiness (React mounted,
  fonts ready, page loaded) beside a live `Loading the workspace` → `Ready` status. It leaves at the later of
  3 s and real readiness (6 s safety cap): the sheet lifts with `clip-path: inset(0 0 100% 0)` over 560 ms on
  `--ease-in-out` while the poster fades up, and the homepage enters under it (`html.preloader-reveal` rises
  the header, intro, input and output 14 px with 40-60 ms stagger). Under reduced motion the finished card
  shows at once and the page appears as soon as it is ready. Without JavaScript it is hidden.
- Conversion shows a status panel with plain words while work runs.
- The result pane announces changes with `aria-live="polite"`.

## Accessibility checklist

- Skip link to `#main-content`; one `h1`; landmark header, main and footer.
- Form controls have visible labels; errors appear next to the control.
- Icons that carry meaning have text; decorative icons get `aria-hidden="true"`.
- Check 320 px, 390 px and 1440 px widths for horizontal overflow.
- Keyboard pass: every action reachable, focus visible, Escape closes dialogs and inline edits.
- Reduced motion, reduced transparency and high contrast settings are handled in CSS.

## Verification

1. `npm run typecheck`
2. `npx next build` with `NODE_ENV=production`
3. Manual check at 320 px, 390 px and 1440 px plus a keyboard-only pass.
