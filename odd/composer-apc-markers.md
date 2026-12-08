# Composer: `pi:cpi:/fc` visible al elegir «Something else…»

Sesión PINTO, 7-dic-2026. **Diagnóstico cerrado, sin arreglar: el arreglo del worker es correcto y
está en otro sitio.**

## Lo que ya está arreglado (correcto, y NO es este bug)

`lib/native-review-cli.ts:1280` — `sanitizeNativeDiagnosticText` reemplazaba secuencias de control
por el literal `[REDACTED CONTROL]`. Ahora **las borra**, y cubre el APC `\x1b_pi:…\x07`.
135/135 en `tests/native-review-cli.test.ts`, con un test que provoca los cuatro casos.

**Pero esa función sólo toca `stderr` de `gentle-ai review`.** El composer no pasa por ahí.

## La causa real: una regresión, y Ricardo la reconoció

> *"En alguna versión no aparecían en el renderizado."*
> *"El bug viene desde que pusimos el cursor personalizado (los marcadores)"*

**Los marcadores no son un defecto: son intencionales, y la intención está escrita.**

```
lib/shell-prompt.ts:96    const EMPTY_FAKE_CURSORS = ["\x1b[7m \x1b[0m", "\x1b_pi:fc\x07 \x1b_pi:/fc\x07"];
```

**Y el commit que los introdujo, `330330456`:**

> *"Pi 1.2 changes only editor cursor rendering to paired pi:fc/pi:/fc APC markers resolved by the
> host TUI (including hardware-cursor suppression). Keep these markers intact…"*

**Ahí está la regresión, entera:** el cambio se diseñó para **el TUI del host**, que consume los
marcadores para no dibujar el cursor de hardware. **El desktop lee el mismo stream y no los
consume**, así que los pinta. **Ninguno de los dos está mal por separado; lo que faltó fue el
segundo consumidor.**

## Dónde se ve

```
herdr/mods/gentle-chat/ui.js:856    Textarea.new(v.input)             ← el canvas dibuja el draft
herdr/mods/gentle-chat/main.js:375  this.input = TextareaState.new(...)
herdr/mods/gentle-chat/main.js:381  this.draft = this.input.value()
herdr/mods/gentle-chat/main.js:570  if (o.custom) { this.input.focus(); return; }
```

**Elegir «Something else…» enfoca la caja de entrada; si el draft trae los marcadores, se ven.**

## Lo que falta para arreglarlo, y no lo invento

**El arreglo correcto es un consumidor, no un pintor:** el desktop necesita su propia supresión de
APC, análoga a la del host. **Dos opciones, y hay que elegir una:**

1. **Limpiar en el borde donde el stream se convierte en texto editable** — al leer para el draft,
   no al pintar. **Un solo sitio, y vale para todo el desktop.**
2. **Que el compositor de Pi no emita los marcadores cuando el consumidor no los pide** — es un
   cambio del host, no de este repo.

**La 1 es de este repo y es la que se puede hacer.** **Falta confirmar si `TextareaState` recibe el
texto crudo del stream o ya filtrado; el host es otro paquete.**

## La regla que sale de esto

**Un marcador de protocolo que sólo un consumidor entiende es un marcador que el resto pinta.**

**Y la corolario de la medición:** el `330330456` conservó los marcadores con un comentario que
explica **por qué el host los necesita**. **Ningún commit de esa serie dice qué pasa con los otros
consumidores**, porque en ese momento no había otro. **Una decisión correcta deja de serlo cuando
aparece un segundo lector, y eso no se detecta leyendo el commit que la tomó: se detecta viendo el
síntoma en el segundo lector.**

## Estado

- `lib/native-review-cli.ts` — arreglado y commiteado (`6811f5106`).
- Composer — **sin arreglar, causa exacta conocida**, pendiente de decidir entre las dos opciones.

---

## Cerrado: `d5e50b7c6`

**Ricardo dio la clave:** *«aparece eso como si fuera el cursor, es puro renderizado»*. **Y lo es.**

**El TUI dibuja el caret del prompt vacío así:**

```
\x1b_pi:c\x07                  abre el span
\x1b_pi:fc\x07 \x1b_pi:/fc\x07   el cursor falso y su cierre
```

**El host devuelve el texto tal como lo recibió.** **El mod pintaba el PAYLOAD del sobre como
caracteres.** **Quitá ESC y BEL y queda exactamente `pi:cpi:fc pi:/fc` — el informe identificó los
bytes sin saberlo.**

**Mi nota anterior acertaba el mecanismo y erraba el sitio.** **No es el `Textarea` del host, ni
falta un limpiador global: los bytes de terminal se vuelven algo que una persona lee en UN sitio —
el `change` del composer — y ahí se borran.**

**Tres fronteras, no una, porque los marcadores llegaban por tres caminos:**

| Frontera | Por qué |
|---|---|
| `change` | el valor del campo se vuelve el draft. **Y ahora se reescribe el campo limpio:** dejarlos dentro los mantendría en pantalla con el draft limpio, y entonces Send discreparía de lo que se ve |
| `setDraft` | lo usan el menú `/`, los comandos y los cambios de sesión |
| el envío | lo último que llega a la sesión |

**`prompt-text.js` los borra y conserva tabulador y salto de línea, que son maquetación.** **El orden
importa: primero las secuencias multi-byte, porque quitar sólo el ESC es lo que deja `pi:c` detrás.**
**Sin sustituto textual** — el sanitizador de revisión nativa escribía `[REDACTED CONTROL]`, y ése es
el mismo defecto con otra frase.

**Un test mío estaba mal y el test lo cazó:** un `payload` entre dos APC completos es texto normal y
sobrevive; sólo se va cada sobre. **Corregido, no ampliado.**

**755 tests de desktop/chat (745 + 10) · árbol idéntico `2c0ace9b…`.**

**Rama `feat/composer-apc-markers` en `IAI-00-IAI/gentle-shell`.** **El push a `Gentleman-Programming`
sigue dando 403: no es mi repo.**
