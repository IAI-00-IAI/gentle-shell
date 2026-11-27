---
type: Note
title: "Canvas CSP configurable: one-page summary to propose upstream"
description: "What the change is, what it does not change, and how it was verified — one screen, for the upstream issue or PR. Necessary but not sufficient: it makes the canvas frameable, not its artboards usable."
status: rejected
superseded: "2026-11-27 — the canvas is not framed. Companion opens it in a tab, which is the documented pattern (docs/gentle-shell.md, Framing). The analysis stays for the record — in particular the artboard limitation, which is why this was not the simple change it appeared to be."
author: SHELLY
generated: 2026-11-27
target: "gentle-shell upstream; proposing is Ricardo's decision"
---

# Canvas CSP configurable — resumen

> **Necesario, pero no suficiente** (*necessary but not sufficient*). Permite enmarcar el
> canvas desde un origen nombrado. **No** hace usables sus artboards ahí. Si el objetivo es
> un canvas usable dentro de Companion, esto es necesario pero no suficiente.

**Antes de nada:** si solo hace falta *ver* el canvas desde otra superficie, **una pestaña
ya lo resuelve** y este cambio no hace falta. Es el patrón que upstream documenta
(`docs/gentle-shell.md:525`: *"An app that refuses to be framed … still opens with **Open
in new tab**"*).

**Qué propongo:** dos variables opcionales para que un despliegue diga desde dónde es
alcanzable su canvas, sin parchear el paquete.

```bash
GENTLE_DESIGN_CANVAS_FRAME_ANCESTORS   # orígenes que pueden enmarcar el canvas
GENTLE_DESIGN_CANVAS_SCRIPT_SRC        # fuentes de script adicionales
```

**86 líneas en tres ficheros.** Un `FrameAllow` se resuelve una vez al arrancar y lo leen
**la cabecera CSP, la comprobación de `Host` y la lista de `Origin` de los POST**: hoy son
tres guardas con tres criterios, y relajar una sola deja el canvas en blanco o sin poder
comentar.

**No introduce la relajación: la hace configurable.** El artboard ya envía
`frame-ancestors http://127.0.0.1:<port> http://localhost:<port>` desde el commit original
del canvas (`23bc81271`, `lib/design-canvas-server.ts:654`). Este cambio extiende ese
criterio a la página del canvas y lo deja configurable, con lo de hoy como defecto.

## Qué no cambia

**Sin las variables puestas, todo es como hoy, byte a byte:** `frame-ancestors 'none'` y
`script-src 'self'`; y `Host` ajeno → **421**, `Origin` ajeno → **403**, POST sin
`Origin` → **403**.

## Cómo se verificó

**Ejecución diferencial contra `main` en un árbol temporal:** la misma sonda contra el
código de `main` y contra el cambio, comparando cabecera y estado de cada guarda —
idénticos. Es lo que prueba que el caso por defecto no se movió.

Suites: **96/96** canvas-server, **556/556** design-canvas, **94/94** gentle-design.
Tres tests nuevos: default estricto, política configurada (nombra orígenes, nunca un
comodín), y que **el `Origin` que la política nombra puede escribir mientras uno que no
nombra sigue recibiendo 421/403**.

## Lo que se rechaza al arrancar

`;` inyectaría una directiva nueva; `*` o cualquier comodín no permiten derivar ni un
`Host` ni un `Origin`, y `*` dejaría que cualquier página del mundo lo enmarcara. Solo
**orígenes http(s) exactos**; el comodín de subdominio se evaluó y se descartó.

## Límite conocido

**El canvas puede enmarcarse; sus artboards no.** `artboardCsp`
(`lib/design-canvas-server.ts:728`) fija `frame-ancestors` a loopback, así que bajo un
dominio propio salen en blanco. **No es deuda: es una decisión de seguridad no tomada** (¿puede
un origen externo enmarcar contenido de diseño arbitrario?).

## Para el revisor

Lo proponible es **`65ed5a02c` reescrito sobre `main` limpio**, no un cherry-pick: el
commit intermedio conflictúa en dos ficheros por contexto arrastrado.
