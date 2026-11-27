---
type: Proposal
title: "Configurable canvas CSP: frame-ancestors and script-src (proposal for gentle-shell upstream)"
description: "The design canvas hardcodes frame-ancestors 'none' and script-src 'self', so it cannot be embedded by any deployment's own surfaces and an external relay's inline shim is blocked. Proposal: two opt-in environment variables with the strict default unchanged."
tags: [proposal, gentle-shell, canvas, csp, upstream]
status: proposed
author: ORQ
generated: 2026-11-25
target: "IAI-00-IAI/gentle-shell (fork); proposed upstream"
---

# Propuesta: hacer configurable el CSP del canvas

## Resumen

El servidor del canvas de diseño (`lib/design-canvas-server.ts`) emite una política de
seguridad fija. Dos de sus directivas impiden casos de uso legítimos:

| Directiva | Valor actual | Qué impide |
|---|---|---|
| `frame-ancestors` | `'none'` | Cualquier despliegue que quiera mostrar el canvas dentro de su propia aplicación |
| `script-src` | `'self'` | Un relay externo (el puente de Companion) que inyecta un script inline para reescribir rutas |

**Propuesta: dos variables de entorno opcionales. Sin definir, el comportamiento es
exactamente el actual.**

```bash
GENTLE_DESIGN_CANVAS_FRAME_ANCESTORS  # orígenes que pueden enmarcar el canvas
GENTLE_DESIGN_CANVAS_SCRIPT_SRC       # fuentes de script adicionales
```

## Por qué variables de entorno y no código

Un dominio de despliegue **no pertenece al paquete**. Cualquier valor concreto en el
código fuente obligaría a cada instalación a llevar el dominio de otra persona.

Y no es una preferencia: es la razón por la que esta propuesta existe en vez de un PR
que simplemente cambie la constante. El fork ya tiene ese cambio, y no se puede
proponer hacia arriba porque metería `torre-nueva.net` en el código de todos.

## Diseño

**Tipos nuevos en `lib/design-canvas-server.ts`:**

```ts
export type CanvasPolicy = {
	/** Extra `frame-ancestors` sources, e.g. "https://example.com". */
	frameAncestors?: string[];
	/** Extra `script-src` sources, e.g. "'unsafe-inline'". */
	scriptSrc?: string[];
};
```

**Se pasa como dependencia, no se lee de `process.env` dentro del servidor:**

```ts
startDesignCanvasServer({ designRoot, onComment, policy })
```

Razón: el servidor es hoy puro respecto al entorno, y sus 96 tests lo verifican sin
tocar variables. Leer `process.env` dentro rompería esa propiedad y haría los tests
dependientes del entorno de quien los ejecuta.

**El entorno se lee en la capa que arranca** (`extensions/gentle-design.ts`), que ya
tiene acceso a `process.env` y es donde vive la configuración de despliegue.

## El default debe seguir siendo estricto

```ts
// Resuelto una vez al arrancar; la cabecera y las dos guardas leen este mismo valor.
const frameAncestors = frames.origins.size === 0
	? "'none'"                                  // sin configurar: sigue prohibido
	: [...LOOPBACK_FRAME_SOURCES, ...policy.frameAncestors].join(" ");
```

**`'none'` y no `'self'` en el default.** `'self'` seguiría permitiendo enmarcar el
canvas desde el mismo origen, que es una relajación real. Un canvas sin configurar debe
seguir rechazando **todo** marco, como hoy.

## Seguridad: lo que esto no abre

- **Nunca un comodín.** `frame-ancestors` acepta **solo orígenes http(s) exactos**. `*`,
  `'self'` y cualquier origen que contenga `*` se rechazan al arrancar, y el test lo
  comprueba explícitamente: no solo que el dominio de un despliegue no aparezca, sino que
  `*` y una directiva inyectada fallen. La alternativa —admitir comodín de subdominio—
  se evaluó y se descartó por decisión del responsable del proyecto: un origen exacto es
  suficiente para los casos reales y deja un guard que se explica en una línea.
- **`'unsafe-inline'` es opt-in**, nunca default. Quien lo activa sabe que está
  permitiendo script inline.
- **Un valor pasa literalmente si es un origen exacto.** Se rechaza al arrancar si lleva
  `;`, que inyectaría una directiva nueva, o `*`, del que no se puede derivar ninguna
  guarda. Filtrar en silencio dejaría al operador con una política que no pidió y no
  puede explicar.
- Un valor inválido **falla al arrancar**, no se ignora.

## Los otros dos cambios que hacen falta con `frame-ancestors`

Relajar el CSP **no basta**. El servidor tiene dos guardas más que rechazan la petición
antes de llegar a la página:

| Guarda | Línea | Comportamiento | Cambio |
|---|---|---|---|
| Comprobación de `Host` | `handle()` | 421 si el host no es loopback | acepta los hosts de `frameAncestors` |
| `ownOrigins` | `start()` | 403 en POST si el `Origin` no está | incluye los orígenes de `frameAncestors` |

Sin los tres, el canvas carga en blanco o falla al comentar. **Es un solo cambio
conceptual —"de dónde es alcanzable este canvas"— expresado en tres sitios**, y por eso
sale de un único valor: `FrameAllow`, resuelto una vez al arrancar y leído por la
cabecera y por las dos guardas. Un `frameAncestors` que no sea un origen http(s)
completo, o que contenga `*`, se rechaza al arrancar porque no se puede derivar una
guarda de él.

## Verificación

```
tests/design-canvas-*.test.ts    556 pass, 0 fail
tests/gentle-design*.test.ts      94 pass, 0 fail
tsc --noEmit                      sin errores en los ficheros tocados
```

Tres tests nuevos, uno por dirección:

1. **Sin política**, la cabecera es idéntica a la de antes: `frame-ancestors 'none'`,
   `script-src 'self'`. Comprobado además con una ejecución diferencial contra `main`
   sobre un árbol temporal: la cabecera sale byte a byte igual.
2. **Con política**, nombra los orígenes y añade la fuente de script, y **nunca emite
   `frame-ancestors *`**.
3. **La política es la que decide quién escribe**: el `Origin` nombrado recibe 202 al
   comentar, y un `Host` que la política no nombra sigue recibiendo 421.

## Sobre el issue existente

Antes de abrir nada conviene buscar en `Gentleman-Programming/gentle-shell` si ya hay
una petición de "permitir embeber el canvas" o "CSP configurable". Si existe, esta
propuesta va como comentario allí en lugar de como issue nuevo.

Conviene mirar también `lib/design-canvas-server.ts` en el `main` actual: ya hay una
relajación `frame-ancestors` hacia loopback para otro contexto, así que parte de esta
conversación puede estar empezada upstream.

## Estado en el fork

**Lo que se propone upstream es exactamente la suma `65ed5a02c`, más la corrección de
este documento (`254a3f3a8`) si se incluye la prosa. Nada anterior.**

Rama `feat/canvas-frame-ancestors`, cinco commits sobre `main` sincronizado
(`d4c88c7f1`, tag `v5.0.0`):

| Commit | Qué es | ¿Va upstream? |
|---|---|---|
| `2635ea464` | los tres cambios funcionales, con el dominio de un despliegue incrustado | **no** |
| `fac8b4522` | los mismos, como `CanvasPolicy`; hereda el dominio, no lo quita | **no** |
| `12a6e3ae3` | esta propuesta, primera versión | no |
| `65ed5a02c` | los guards derivados de la política y el rechazo movido al servidor | **sí** |
| `254a3f3a8` | esta propuesta, corregida tras la revisión | sí, junto al anterior |

Cómo leer esa tabla sin equivocarse: **ningún commit intermedio es proponible por
separado.** `fac8b4522` anuncia que quita el dominio y no lo hace —`ALLOWED_HOSTS`
seguía en el código y el `Host` y `ownOrigins` seguían cableados a él—, así que la
política relajaba la cabecera mientras el servidor seguía respondiendo 421 y 403.
`65ed5a02c` es el que lo resuelve: borra la lista cableada, deriva los tres sitios del
mismo valor resuelto al arrancar, y sin configurar deja una cabecera byte a byte igual a
la de `main`.

Un PR upstream, por tanto, no es un `cherry-pick` de un commit de esta rama: es el
cambio de `65ed5a02c` reescrito sobre `main` limpio. Se comprobó que `fac8b4522` no
aplica limpio sobre `main` (conflicta en dos ficheros por contexto arrastrado del primer
commit), y `65ed5a02c` arrastra el mismo contexto.
