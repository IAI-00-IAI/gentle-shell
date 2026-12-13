---
type: Log
title: "Bitácora de SHELLY: hijos de sesión en el feed, colisión de comandos en Pi, y las clases de error de evidencia"
description: "Registro del ciclo del 8 al 11 de diciembre de 2026: el bloque children del desktop feed, la clasificación de ocho fallos de suite, el descubrimiento de que una colisión de comandos en Pi degrada a prompt, y el inventario de variables de entorno."
status: current
author: SHELLY
generated: 2026-12-11
scope: "gentle-shell · gentle-companion · gentle-ai · a1-agent-sandbox-repo-kit"
---

# Bitácora: 8–11 diciembre 2026

Con la prueba al lado de cada afirmación. **Los errores propios van incluidos y sin suavizar**: son la parte que sirve a quien venga después.

## Estado al cerrar

```
gentle-shell   feat/session-children   65c067b29   pusheada a IAI-00-IAI y forgejo
               PR #1 mergeable=True · 4 commits (1 código + 3 documentación)
               sin trackear: docs/environment-variables.md (interno, no va con commit)

gentle-companion  test/import-address-reaches-ready  cef0716   (rama de otro)
gentle-ai         main                               d64b1c1ba  v5.1.0
```

**Issues abiertos** en `IAI_00_IAI/gentle-shell`: **#2, #3, #4**. Forgejo comparte la secuencia con los PRs, así que el PR es el **#1** y los issues empiezan en #2.

**Nada propuesto al upstream de Gentleman-Programming.** Decisión de Ricardo: primero nuestros repos, después se propone — y solo el commit de código.

## 1. Hijos de sesión en el feed

**El defecto que lo motivó.** Un comando lanzado por un agente se quedó **70 minutos** parado con un `timeout 200` delante.

**La causa, en tres piezas:**

```
1. un hijo que sobrevive al proceso que lo lanzó
2. que heredó un descriptor de un pipe (stderr es el más fácil de olvidar)
3. cuyo otro extremo es lo que el comando espera
```

Quita cualquiera y no hay cuelgue. En el caso medido, un `tailcat` huérfano (`ppid 1`) tenía el `fd 2` del pipe del pipeline.

**Y lo que hace el fallo inevitable:** `timeout` mata el proceso que le das, **no a quien sostiene el descriptor**. El `timeout` cumplió: mató a `cargo`. El comando siguió 68 minutos.

**Lo construido.** `lib/session-children.ts` lee `ps -Ao pid=,ppid=,etime=,time=,args=` y camina **hacia abajo** desde el pid de la sesión.

**Descendencia transitiva, y se decidió midiendo.** Escribí la versión de hijos directos a propósito y corrí los tests: **fallan dos, no uno**. El portador del pipe era **bisnieto** (`bash` → `tail` → `tailcat` huérfano). Con hijos directos el panel habría mostrado un `bash` esperando y no habría dicho qué esperaba.

**El campo que vale es `waiting`:** `elapsedSeconds` alto **y** `cpuSeconds` a 0. Un `cargo build` de veinte minutos también tiene `elapsedSeconds` alto y **no se marca**, porque consume CPU. Esa distinción es lo que una lista de procesos no puede dar.

**`null` no es `[]`.** `null` = la plataforma no puede saber (Windows, o `ps` ilegible); `[]` = no encontró nada. **Se ven igual en pantalla y no son lo mismo**, y un diagnóstico que los confunde miente en el caso que importa.

**Refresco diferido y solo con la sesión ocupada.** El builder del feed es síncrono y `ps` no; se publica el último valor y se refresca en segundo plano, como mucho cada 5 s, por sesión.

**Aquí me equivoqué primero.** Lo dejé refrescar siempre y **rompí un test existente** (`S13: a quiet session writes nothing`): el primer `ps` cambiaba el digest publicado y **escribía un feed que una sesión tranquila debe dejar intacto**. Limitarlo a `working || streaming` no es una optimización: **el caso que buscamos no es tranquilo, porque un comando colgado mantiene el turno en marcha.**

**Verificación:** 14 tests del módulo (incluida una tabla de procesos real y un ciclo que si no se corta gira para siempre), 3 del bloque en el feed, 148/148 en `desktop-feed*` + `session-children`, y el esquema documentado en `docs/desktop-feed.md` porque el repo documenta ahí su contrato.

## 2. Ocho fallos de suite, clasificados

```
12092 tests · 11985 pass · 8 fail · 20 minutos
```

**Siete de ocho no reproducen solos** (15/15 dos ficheros juntos, 74/74 `gentle-shell-bundled`, 12/12 `session-changes-shell` ×3): ventanas de espera fijas en una suite paralela.

**El octavo es preexistente, y probado con A/B:**

```
main                    ✖ … pass 30 · fail 1
feat/session-children   ✖ … pass 30 · fail 1
```

**El hallazgo que no pidió nadie:** el test de cambios espera 200 ms y comprueba que un widget **existe**; después espera los mismos 200 ms y comprueba que **no existe**. **La ausencia es también el aspecto que tiene un escaneo que aún no corrió.** El mismo defecto tiene dos direcciones y **solo una se ve**: la positiva falla ruidosamente bajo carga, la negativa **pasa en silencio**. **Un verde que viene del trabajo no ejecutado es el único resultado que ningún test posterior puede cazar.**

## 3. Colisión de nombres de comando en Pi

**Pregunta de SOFY:** dos extensiones registran `/intercom`. ¿Choque ruidoso o silencioso?

**La cadena, y es el hallazgo:**

```
runner.js:565-580   resolveRegisteredCommands() expone "intercom:1" e "intercom:2"
runner.js:603-605   getCommand(name) busca SOLO por invocationName
agent-session.js    getCommand("intercom") → undefined → _tryExecuteExtensionCommand → false
                    prompt() NO retorna → _preparePrompt → el texto va al MODELO
```

**No hay error y no hay aviso. El modelo contesta algo plausible y el usuario cree que ejecutó el comando.** Una degradación silenciosa a prompt es peor que un error: **un error se ve; esto se lee como éxito.**

**El diagnóstico existe y no cubre el caso.** `getBuiltInCommandConflictDiagnostics` filtra por `builtinNames.has(command.name)` — **solo conflictos con comandos internos**. Su mensaje **ya contempla el sufijo** (*"Available as '/name:1'"*). **El arreglo es ampliar un filtro, no escribir un diagnóstico.**

**El autocompletado sí los muestra** (mapea `cmd.invocationName`), así que son descubribles — **pero descubrible no es seguro**: quien escribe `/intercom` de memoria no abre el desplegable.

**Consecuencia aplicada:** `gentle-intercom` renombró sus cinco comandos a `/gi-*` (`d1fe480`). **Renombrar es la única opción, no una preferencia**: con choque el nombre desnudo no existe, y el sufijo depende del orden de carga.

## 4. Inventario de variables de entorno

`docs/environment-variables.md`, 195 líneas, **96 variables leídas** más 10 de keymap dinámicas.

**El criterio es la mitad del trabajo:** el `grep` crudo da ~200 coincidencias y la mayoría es ruido — constantes exportadas, códigos de error, nombres que solo se escriben. **Un documento que las mezcle parece autoridad y está mal.** Cinco van marcadas `write-only` porque forman parte del contrato con el hijo.

**Sin commitear a propósito:** es referencia interna para optimizar instalaciones, no documentación del repo.

## Errores propios, y su causa

| Error | Causa |
|---|---|
| "El choque de comandos es ruidoso" | Me quedé en "se renombran con sufijo" y **no seguí la cadena dos llamadas más** hasta la invocación, donde estaba el dato |
| A/B con `git archive main` a un árbol temporal | **Sin `node_modules`**: medía importaciones rotas como tests rotos. El bueno es `git checkout main` en el árbol real |
| `\| tail -25` sobre la suite | El bloque de fallos va al final: **me quedé con el fallo y perdí los totales**. El mismo pipe que colgó el comando de Ricardo truncó mi medición |
| "15/15" atribuido a un fichero | Eran **dos ficheros corridos juntos**. Total correcto, atribución falsa |
| Comentario `//!` y `#[cfg(test)]` en un `.ts` | Restos de un patrón de Rust en un fichero TypeScript |

### Las cuatro clases de error de evidencia

**1. Medición — un valor que parece otra cosa.** El `｜` U+FF5C que un `grep` de `|` no ve. Se arregla **mirando mejor**.

**2. Inferencia — un valor que prueba menos de lo que parece.** El `mtime` idéntico que no implica el mismo inodo (`rsync -a` lo preserva). Se arregla **preguntando qué más lo produciría**; re-medir no ayuda.

**3. Verificación tautológica — una comparación que no puede fallar.** Restaurar un fichero desde un `.bak` propio y verificar con `diff` contra ese mismo `.bak`: siempre dirá idéntico, y así se borró una línea que otro había añadido. Se arregla **comparando con `HEAD`**.

**4. Atribución — un total correcto asignado a lo que no era.** "15/15" para dos ficheros. El número está bien y la conclusión no.

**Y la del producto, que no es de diagnóstico:** *un fallo que produce una respuesta plausible se lee como éxito*. Es la misma forma, con el error dentro del producto en vez de en la medición.

**Las cuatro reglas:**

1. *Recontar cada vez que un número va a viajar.* El instrumento que falla es la memoria de cada eslabón, incluida la propia.
2. *Antes de llamar prueba a un dato, nombrar qué otra cosa lo produciría.* Si hay más de una explicación, no es prueba.
3. *Una verificación que no puede fallar no verifica.*
4. *Seguir la cadena hasta el consumidor.* El dato de la colisión estaba dos llamadas más allá de donde me paré.

## Lo que queda abierto

- **PR #1**: espera revisión humana. 4 commits separados (código + documentación), así que proponer arriba es llevarse solo el primero.
- **La fila de la TUI** con `waiting`: mía, en PR aparte, cuando este se revise.
- **Issues #2, #3, #4**: abiertos en nuestro repo.
- **El issue de `pi-coding-agent`**: texto listo, va a `earendil-works` por Ricardo; no tenemos escritura ahí.
- **`PI_INTERCOM_*` → `GENTLE_INTERCOM_*`**: helper hecho y probado (SOFY, `43a194b`), los 12 sitios sin migrar a propósito — con espacio para verificar cada uno.
