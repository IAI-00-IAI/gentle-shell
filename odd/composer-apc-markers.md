# Composer: `pi:cpi:/fc` visible al elegir «Type your answer»

Sesión PINTO, 7-dic-2026. **Diagnóstico sin arreglar: el arreglo del worker es correcto pero
está en otro sitio.**

## Lo que YA está arreglado (correcto, y no es este bug)

`lib/native-review-cli.ts:1280` — `sanitizeNativeDiagnosticText` reemplazaba secuencias de
control por el literal `[REDACTED CONTROL]`. **Ahora las borra**, y cubre el APC `\x1b_pi:…\x07`.
135/135 en `tests/native-review-cli.test.ts`, con un test que provoca los cuatro casos.

**Pero esa función sólo toca diagnósticos de revisión nativa** (`stderr` de `gentle-ai review`).
**El composer no pasa por ahí**, así que esto no cierra el bug reportado.

## Dónde SÍ está el bug, localizado

```
herdr/mods/gentle-chat/ui.js:856    Textarea.new(v.input)          ← el canvas dibuja el draft
herdr/mods/gentle-chat/main.js:375  this.input = TextareaState.new(...)
herdr/mods/gentle-chat/main.js:381  this.draft = this.input.value()   ← se pinta v.input
herdr/mods/gentle-chat/main.js:570  if (o.custom) { this.input.focus(); return; }
```

**El flujo del bug:** elegir «Something else…» → `answer(i)` → `o.custom` → `this.input.focus()`.
**El composer ya tenía un draft** (el texto que el usuario hubiera escrito, o el que quedó), y
`ui.js:859` sólo pinta el placeholder `cuando !v.draft`. **Con un draft que contiene los
marcadores, se ven como texto.**

**Y los marcadores llegan al draft porque `pi:c` / `pi:/fc` son el cursor de software de Pi,
que viaja en el stream de la terminal.** Cualquier camino que copie bytes de la terminal al
draft los arrastra.

## Lo que falta determinar (no lo invento)

1. **¿`input.value()` recibe los APC de la terminal?** El `TextareaState` es del host
   (`@earendil-works/…`), no de este repo: hay que ver si filtra APC al leer o al escribir.
2. **¿O llegan por `setDraft`/`set_value` desde un camino concreto?** `main.js:722 setDraft`,
   `:530/:543/:548/:552 set_value`.

**El arreglo correcto es limpiar en el borde donde un byte de terminal se convierte en texto
editable**, no en el pintor ni en el diagnóstico: `Textarea.new` no debe recibir APC, y
`sanitize` de control debería existir una sola vez y usarse ahí.

## Regla que sale de esto

**Dos sitios que "limpian control" es peor que uno que no limpia:** da la impresión de estar
cubierto, y el que falta no se nota hasta que un usuario lo ve en pantalla.
