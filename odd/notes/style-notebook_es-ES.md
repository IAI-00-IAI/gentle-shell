---
type: Reference
title: "Cuaderno de estilos: de dónde sale cada color, en cuatro repositorios"
description: "Una tabla por superficie, diciendo para cada token si viene del catálogo de temas, es derivado, o no tiene contrapartida en ningún sitio. Medido, no inferido: un token sin origen se declara sin origen, nunca se aproxima."
status: current
author: SHELLY
generated: 2026-11-28
scope: "gentle-shell · gentle-shell-gpui · gentle-companion · gentle-ai"
---

# Cuaderno de estilos: cuatro repositorios, una paleta

Estas cuatro superficies comparten una paleta. No comparten un origen, y este documento
registra exactamente dónde está hoy cada color para que el siguiente no tenga que
volver a derivarlo a ojo.

**Una regla que este documento respeta:** un token sin contrapartida se escribe como *sin
contrapartida*. Nunca se le da una aproximación. Un cuaderno que aproxima es peor que no
tenerlo, porque se lee como autoridad.

## El catálogo: el único origen declarado

`gentle-shell/themes/` es el origen. Cuatro temas, y uno que ha añadido este trabajo:

| Theme | Vars | Colours | Notes |
|---|---|---|---|
| `Gentle` | 37 | 51 | Acento amarillo-oro, base gris azulada. **Sin `activePink`, `deepPink` ni `error`** |
| `Gentleman-Cute` | 27 | 55 | Rosa sobre ciruela. La referencia del Companion |
| `Gentleman-Sexy` | 25 | 55 | Rosa saturado |
| `Gentleman-Cute-Light` | 27 | 55 | **Nuevo**: mismo mapa `colors` que Cute, `vars` derivadas (ver abajo) |

`Clay`, `Studio`, `Clay-Light` y `Studio-Light` existen **solo en el árbol de la app de
escritorio** (`gentle-shell-gpui/crates/app/themes/`), no en el `themes/` del paquete. Son
paletas de 18 vars con su propio mapa `colors` de 26 entradas: otra familia, no variantes
de Cute.

## Superficie 1 · App de escritorio (GPUI)

`gentle-shell-gpui/crates/app/themes/`.

**Estado: byte a byte idéntico al catálogo** en los tres temas que comparten. Comprobado
con una comparación de bytes, no a ojo:

```
Gentle           idéntico
Gentleman-Cute   idéntico
Gentleman-Sexy   idéntico
Clay / Studio    solo en este árbol
```

También tiene lo que el catálogo no tiene: `scenes/` y `examples/`. Resuelve los temas
como un superconjunto del esquema de pi, añadiendo `solid` y una escena `background`, y
detecta claro-oscuro por la **luminancia relativa de `bg`** (`shared/themes.rs`), no por un
flag: un tema no necesita declarar cuál es.

## Superficie 2 · UI del Companion

`gentle-companion/ui/src/app.css`, más `ui/src/catalogue.css` (generado).

El bloque oscuro tiene **21 valores hex, 12 de los cuales son valores del catálogo**:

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

**Sin contrapartida en ningún tema** — son superficies propias del Companion, y su
ausencia en el catálogo es un hueco real, no un descuido que tapar:

`--bg #1a1218` · `--field-bg #000000` · `--bg-sunken #000000` · `--surface #20161e` ·
`--surface-2 #241822` · `--surface-3 #342230` · `--border #342230` ·
`--border-strong #4d3146` · `--border-soft #ffffff17` · `--code-bg #171018` ·
`--danger #FF718F` is `error`, but note the Companion's `--border` equals its
`--surface-3`.

**El bloque claro tiene origen a partir de este trabajo.** Antes no lo tenía: de 52
declaraciones, 3 valores coincidían con el catálogo. `Gentleman-Cute-Light` aporta ahora
las mismas 27 vars, derivadas de ese bloque.

Dos tokens tenían dos candidatos cada uno. Resuelto a favor del catálogo, con el valor
descartado anotado en `tools/theme-catalogue.mjs`:

| Token | Kept | Discarded |
|---|---|---|
| `--accent` | `#C96AA2` (el `--accent` propio del Companion) | `--dot-color #d98e00`, un ámbar: el superviviente del tema que la cabecera de `app.css` aún describía |
| `--accent-hover` | `#F095C8` (`accent` de Cute) | `--accent-text #A8517E`, sin contrapartida en el catálogo |

## Superficie 3 · Recursos de tema de la TUI de `gentle-ai`

`gentle-ai/internal/components/theme/inject.go`.

**20 valores hex: 12 del catálogo, 8 sin origen.** Los ocho:

```
#241822  #342230  #2A1523  #1A1218
#1A2420  #2D151F  #2D5A45  #7A2948  #FF81CC
```

(Medido sobre el bloque `gentlemanCuteClaudeTheme`: 8 valores distintos fuera del
catálogo. Están **derivados a mano** —fondos de panel y de mensaje, tintes de diff— y por
ser derivaciones no están mal. Son **sin origen**: se recalculan a ojo cada vez que la
paleta se mueve, y así una derivación se convierte en silencio en un segundo original.)

Es deuda por **ausencia de origen**, no por estar mal.

## El resumen honesto

| Superficie | Del catálogo | Sin origen | Notas |
|---|---|---|---|
| App de escritorio (GPUI) | todo | nada | byte a byte idéntico, verificado |
| El catálogo | — | — | el origen declarado |
| Companion oscuro | 12 de 21 | 9 | los tokens de superficie son del Companion |
| Companion claro | ahora 27 vars | antes 3 de 52 | `Gentleman-Cute-Light` añadido por este trabajo |
| TUI de `gentle-ai` | 12 de 20 | 8 | tintes derivados a mano |

**Alinear una superficie alinea una cuarta parte del problema.** Leer este cuaderno antes
de cambiar un color es para lo que sirve.

## `Gentleman-Cute-Light`: qué está derivado y por qué

Convención, tomada de los dos temas light existentes: **el mapa `colors` se reutiliza
literalmente; solo cambian las `vars`.** `Gentleman-Cute-Light` mantiene intacto el mapa
`colors` de 55 entradas de Cute.

Siete vars vienen **literalmente** del bloque claro escrito a mano del Companion, que ya
era una paleta funcional:

```
bg #F8F5F7 · bgPanel/bgElement #FFFFFF · border #E0D3DC · text #1A161A
muted #6D5F6A · dim #90818C · error #C2372D
```

**Una está ajustada en lugar de copiada:** el `--selection` claro del Companion es
`#28121E`, un casi-negro que funciona como tinta en el Companion pero se lee como un
agujero detrás del texto seleccionado en un tema de terminal, así que pasó a `#F3DCE8`, un
tinte rosa claro del mismo tono.

Las diecinueve restantes están **derivadas**, y cada derivación sigue una regla: **mantener
el tono, mover la luminosidad hasta que el token sea legible sobre el fondo claro.** El
contraste se midió contra `bg` (ratio WCAG), y los resultados son:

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

**Dos valores están deliberadamente por debajo de 4.5:1, y conviene decir por qué:**

- `accent #C96AA2` con 3.20 es el rosa de la marca. Se usa para enlaces, viñetas y bordes,
  que necesitan 3:1, no 4.5. Oscurecerlo dejaría de ser la marca.
- `activePink #F095C8` con 1.97 se usa **solo** como `borderAccent` y `thinkingMax`: un
  borde y un indicador de nivel, nunca texto corrido. No se puede oscurecer sin perder el
  carácter de la paleta.

`softRose` empezó en `#B87F9C` (2.96, por debajo incluso del mínimo de 3:1 para texto
grande) y se oscureció a `#A3637D` para pasar. Es el único valor ajustado porque el primer
intento falló su propia comprobación de contraste.

## Lo que este cuaderno no afirma

- **No dice que las cuatro superficies deban ser idénticas.** Los tokens de superficie del
  Companion y los tintes de la TUI son diferencias legítimas.
- **No las resuelve.** Registra dónde está cada una, para que un cambio sea una decisión y
  no un redescubrimiento.
