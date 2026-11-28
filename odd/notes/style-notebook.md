---
type: Reference
title: "Style notebook: where every colour comes from, across four repositories"
description: "One table per surface, saying for each token whether it comes from the theme catalogue, is derived, or has no counterpart anywhere. Measured, not inferred: a token without a source is declared without one, never approximated."
status: current
author: SHELLY
generated: 2026-11-28
scope: "gentle-shell · gentle-shell-gpui · gentle-companion · gentle-ai"
---

# Style notebook: four repositories, one palette

These four surfaces share a palette. They do not share a source, and this document
records exactly where each colour stands today so the next person does not re-derive it
by eye.

**A rule this document keeps:** a token with no counterpart is written as *no
counterpart*. It is never given an approximation. A notebook that approximates is worse
than none, because it reads as authority.

## The catalogue: the only declared source

`gentle-shell/themes/` is the source. Four themes, and one that this work added:

| Theme | Vars | Colours | Notes |
|---|---|---|---|
| `Gentle` | 37 | 51 | Yellow-gold accent, blue-grey base. **No `activePink`, `deepPink` or `error`** |
| `Gentleman-Cute` | 27 | 55 | Rose on plum. The Companion's reference |
| `Gentleman-Sexy` | 25 | 55 | Saturated rose |
| `Gentleman-Cute-Light` | 27 | 55 | **New**: same `colors` map as Cute, derived `vars` (see below) |

`Clay`, `Studio`, `Clay-Light` and `Studio-Light` exist **only in the desktop app's
tree** (`gentle-shell-gpui/crates/app/themes/`), not in the package's `themes/`. They are
18-var palettes with their own 26-entry `colors` map — a different family, not variants
of Cute.

## Surface 1 · Desktop app (GPUI)

`gentle-shell-gpui/crates/app/themes/`.

**Status: byte-identical to the catalogue** for the three themes they share. Checked with
a byte comparison, not by eye:

```
Gentle           identical
Gentleman-Cute   identical
Gentleman-Sexy   identical
Clay / Studio    only in this tree
```

It also holds what the catalogue does not: `scenes/` and `examples/`. It resolves themes
as a superset of pi's schema, adding `solid` and a `background` scene, and detects
light-vs-dark by **relative luminance of `bg`** (`shared/themes.rs`), not by a flag — so a
theme does not need to declare which it is.

## Surface 2 · Companion UI

`gentle-companion/ui/src/app.css`, plus `ui/src/catalogue.css` (generated).

The dark block is **21 hex values, 12 of which are catalogue values**:

| Companion token | Value | Catalogue var |
|---|---|---|
| `--text` | `#F6EFF3` | `text` |
| `--text-2` | `#A78E9B` | `muted` |
| `--text-3` | `#76616B` | `dim` |
| `--accent` | `#F095C8` | `accent` |
| `--accent-hover` | `#FFB1DD` | `activePink` |
| `--accent-ink` | `#28121E` | `selection` |
| `--accent-text` | `#FFB1DD` | `activePink` |
| `--deep-pink` | `#C96AA2` | `deepPink` |
| `--active-pink` | `#FFB1DD` | `activePink` |
| `--warning` | `#E0C27A` | `champagne` |
| `--ok` | `#B4E7C7` | `mint` |
| `--info` | `#A9C7EE` | `powderBlue` |

**No counterpart in any theme** — these are the Companion's own surfaces, and their
absence from the catalogue is a real gap, not an oversight to paper over:

`--bg #1a1218` · `--field-bg #000000` · `--bg-sunken #000000` · `--surface #20161e` ·
`--surface-2 #241822` · `--surface-3 #342230` · `--border #342230` ·
`--border-strong #4d3146` · `--border-soft #ffffff17` · `--code-bg #171018` ·
`--danger #FF718F` is `error`, but note the Companion's `--border` equals its
`--surface-3`.

**The light block has a source as of this work.** It previously had none: of 52
declarations, 3 values coincided with the catalogue. `Gentleman-Cute-Light` now supplies
the same 27 vars, derived from that block.

Two tokens had two candidate sources each. Resolved in favour of the catalogue, with the
discarded value recorded in `tools/theme-catalogue.mjs`:

| Token | Kept | Discarded |
|---|---|---|
| `--accent` | `#C96AA2` (Companion's own `--accent`) | `--dot-color #d98e00`, an amber — the survivor of a theme `app.css`'s header still described |
| `--accent-hover` | `#F095C8` (Cute's `accent`) | `--accent-text #A8517E`, no catalogue counterpart |

## Surface 3 · `gentle-ai` TUI theme assets

`gentle-ai/internal/components/theme/inject.go`.

**20 hex values: 12 from the catalogue, 8 with no source.** The eight:

```
#241822  #342230  #2A1523  #1A1218
#1A2420  #2D151F  #2D5A45  #7A2948  #FF81CC
```

(Measured over the `gentlemanCuteClaudeTheme` block: 8 distinct values outside the
catalogue. These are **derived by hand** — panel and message backgrounds, diff tints —
and being derivations they are not wrong. They are **sourceless**: recomputed by eye each
time the palette moves, which is how a derivation silently becomes a second original.)

This is debt by **absence of origin**, not by being incorrect.

## The honest summary

| Surface | From the catalogue | Sourceless | Notes |
|---|---|---|---|
| Desktop app (GPUI) | all | none | byte-identical, verified |
| Catalogue itself | — | — | the declared source |
| Companion dark | 12 of 21 | 9 | surface tokens are the Companion's own |
| Companion light | now 27 vars | was 3 of 52 | `Gentleman-Cute-Light` added by this work |
| `gentle-ai` TUI | 12 of 20 | 8 | hand-derived tints |

**Aligning one surface aligns one quarter of the problem.** Reading this notebook before
changing a colour is the point of it.

## `Gentleman-Cute-Light`: what is derived and why

Convention, taken from the two existing light themes: **the `colors` map is reused
verbatim; only `vars` change.** `Gentleman-Cute-Light` keeps Cute's 55-entry `colors` map
unchanged.

Seven vars came **verbatim** from the Companion's hand-written light block, which was
already a working palette:

```
bg #F8F5F7 · bgPanel/bgElement #FFFFFF · border #E0D3DC · text #1A161A
muted #6D5F6A · dim #90818C · error #C2372D
```

**One is adjusted rather than copied:** the Companion's light `--selection` is `#28121E`,
a near-black that works as ink in the Companion but reads as a hole behind selected text
in a terminal theme, so it became `#F3DCE8`, a light rose tint on the same hue.

The remaining nineteen are **derived**, and each derivation follows one rule: **keep the
hue, move the lightness until the token is legible on the light background.** Contrast was
measured against `bg` (WCAG ratio), and the results are:

| Token | Value | Ratio on `#F8F5F7` | |
|---|---|---|---|
| `text` | `#1A161A` | 16.53 | AAA |
| `mint` | `#2F6B4F` | 5.81 | AA |
| `sky` | `#41668C` | 5.54 | AA |
| `muted` | `#6D5F6A` | 5.55 | AA |
| `warning` / `peach` | `#8F5A21` | 5.31 | AA |
| `error` | `#C2372D` | 5.00 | AA |
| `powderBlue` | `#4A6E96` | 4.90 | AA |
| `deepPink` | `#A8517E` | 4.68 | AA |
| `champagne` | `#8A6A2F` | 4.64 | AA |
| `softRose` | `#A3637D` | 4.18 | AA |
| `dim` | `#90818C` | 3.40 | AA-large |
| `accent` | `#C96AA2` | 3.20 | AA-large |
| `activePink` | `#F095C8` | 1.97 | **deliberate** |

**Two values are deliberately below 4.5:1, and it is worth saying why:**

- `accent #C96AA2` at 3.20 is the brand rose. It is used for links, bullets and borders,
  which need 3:1, not 4.5. Darkening it would stop being the brand.
- `activePink #F095C8` at 1.97 is used **only** as `borderAccent` and `thinkingMax` — a
  border and a level indicator, never running text. It cannot be darkened without losing
  the palette's character.

`softRose` began at `#B87F9C` (2.96, failing even the 3:1 large-text floor) and was
darkened to `#A3637D` to pass. That is the one value adjusted because the first attempt
failed its own contrast check.

## What this notebook does not claim

- **It does not say the four surfaces should be identical.** The Companion's surface
  tokens and the TUI's tints are legitimate differences.
- **It does not resolve them.** It records where each stands, so a change is a decision
  rather than a rediscovery.
