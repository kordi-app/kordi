---
name: Kordi Neutral
colors:
  canvas: '#ffffff'
  sidebar: '#f7f7f8'
  foreground: '#171717'
  muted-foreground: '#52525b'
  primary: '#171717'
  primary-foreground: '#ffffff'
  accent: '#f0f0f1'
  border: 'rgba(23, 23, 23, 0.12)'
  control-border: '#8e8e94'
  ring: '#52525b'
  success: '#18734f'
  warning: '#8b5308'
  destructive: '#b42318'
typography:
  family: system-ui
  mono: Geist Mono
  body: 400
  control: 500
  heading: 600
---

# Kordi Neutral

A quiet, ChatGPT-inspired interface for practicing piano. Use white reading
surfaces, a soft gray sidebar, and near-black primary actions. Preserve Kordi's
layout, musical feedback, and artwork. This is Kordi's theme, not a copy of
OpenAI's branding or an exact reproduction of its fonts.

## Source of truth

`src/app/globals.css` implements the palette, semantic tokens, typography,
spacing, and shape aliases. The web, Storybook, and Mac renderer consume the
same stylesheet. Keep this document and the tokens in sync. The application
currently ships one light theme.

## Color

| Role | Value | Use |
|---|---|---|
| Canvas, card, popover | `#ffffff` | Main reading, input, and practice surfaces |
| Sidebar | `#f7f7f8` | Secondary application chrome |
| Accent | `#f0f0f1` | Neutral hover and selected surfaces |
| Foreground | `#171717` | Body, titles, icons, and primary fills |
| Muted foreground | `#52525b` | Descriptions and supporting text |
| Divider | `rgba(23, 23, 23, 0.12)` | Passive grouping and separators |
| Control border | `#8e8e94` | Input and outlined control boundaries |
| Focus | `#52525b` | Visible keyboard focus, distinct from a passive divider |
| Success | `#18734f` | Correct answers, progress, and MIDI connected |
| Warning | `#8b5308` | Caution and ranking accents |
| Destructive | `#b42318` | Errors and destructive actions |

Use semantic utilities such as `bg-background`, `text-muted-foreground`,
`bg-primary`, `border-border`, and `ring-ring` in components. Do not introduce
a second gray ladder with one-off color literals. Use color with a label, icon,
or another cue for important states. Information and avatar tints may retain
their own semantic hues.

## Type

- Use the OS sans-serif stack for headings and ordinary interface text. It
  works without a font CDN on the web and in the offline Mac app.
- Use 400 for body, 500 for controls, and 600 for headings by default.
  Prominent chord names and scores can retain stronger weight.
- Keep the existing `text-t*` scale and semantic type roles so mobile layouts
  remain stable. Use tabular numerals when values change.
- Reserve the bundled Geist Mono for code-like values, shortcuts, and musical
  readouts. Pixel lettering embedded in game art is not a UI typeface.

## Components and boundaries

- A loaded page should be visually flat. Use quiet dividers and gray hover
  fills. Keep modest elevation for floating menus, dialogs, and toasts.
- Primary buttons are flat near-black with white labels. Secondary buttons
  use a neutral fill. Outline buttons and inputs use the control border.
  Use a visible focus ring rather than a shadow alone.
- The piano uses neutral white and black keys. Green remains a playing
  signal, and amber remains a hint. Do not delay audio or live feedback.
- The 3D piano world and adventure sprite art keep their authored materials
  and colors. App controls and overlays use the same UI tokens as other pages.
- Keep primitives in `shared/ui`, reusable compositions in their FSD slices,
  and page composition in `views`. Desktop and web share the same theme and
  common components, with platform-specific adapters for navigation and saving.

When changing the shared theme, check common controls in Storybook and verify
a public page, a practice page, and the Mac renderer. Check visible focus,
muted text, and correct/error states against their actual surfaces.
