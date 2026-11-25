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

Razón: el servidor es hoy puro respecto al entorno, y sus 94 tests lo verifican sin
tocar variables. Leer `process.env` dentro rompería esa propiedad y haría los tests
dependientes del entorno de quien los ejecuta.

**El entorno se lee en la capa que arranca** (`extensions/gentle-design.ts`), que ya
tiene acceso a `process.env` y es donde vive la configuración de despliegue.

## El default debe seguir siendo estricto

```ts
const extraAncestors = (policy.frameAncestors ?? []).filter((s) => s.trim() !== "");
const frameAncestors = extraAncestors.length === 0
	? "'none'"                                  // sin configurar: sigue prohibido
	: ["'self'", "http://localhost:*", "http://127.0.0.1:*", ...extraAncestors].join(" ");
```

**`'none'` y no `'self'` en el default.** `'self'` seguiría permitiendo enmarcar el
canvas desde el mismo origen, que es una relajación real. Un canvas sin configurar debe
seguir rechazando **todo** marco, como hoy.

## Seguridad: lo que esto no abre

- **Nunca `*`.** El test lo comprueba explícitamente.
- **`'unsafe-inline'` es opt-in**, nunca default. Quien lo activa sabe que está
  permitiendo script inline.
- **Los valores pasan literalmente** tras rechazar `;`, que inyectaría una directiva
  nueva en la cabecera. Filtrar en silencio dejaría al operador con una política que no
  pidió y no puede explicar.
- Un valor inválido **falla al arrancar**, no se ignora.

## Los otros dos cambios que hacen falta con `frame-ancestors`

Relajar el CSP **no basta**. El servidor tiene dos guardas más que rechazan la petición
antes de llegar a la página:

| Guarda | Línea | Comportamiento | Cambio propuesto |
|---|---|---|---|
| Comprobación de `Host` | `handle()` | 421 si el host no es loopback | aceptar los hosts de `frameAncestors` |
| `ownOrigins` | `start()` | 403 en POST si el `Origin` no está | añadir los orígenes de `frameAncestors` |

Sin los tres, el canvas carga en blanco o falla al comentar. **Es un solo cambio
conceptual —"de dónde es alcanzable este canvas"— expresado en tres sitios**, y por eso
conviene que salga de una sola opción.

## Verificación

```
tests/design-canvas-*.test.ts    554 pass, 0 fail
tests/gentle-design*.test.ts      91 pass, 0 fail
tsc --noEmit                      sin errores en los ficheros tocados
```

Dos tests nuevos, uno por dirección:

1. **Sin política**, la cabecera es idéntica a la de antes: `frame-ancestors 'none'`,
   `script-src 'self'`.
2. **Con política**, nombra los orígenes y añade la fuente de script, y **nunca emite
   `frame-ancestors *`**.

## Sobre el issue existente

Antes de abrir nada conviene buscar en `Gentleman-Programming/gentle-shell` si ya hay
una petición de "permitir embeber el canvas" o "CSP configurable". Si existe, esta
propuesta va como comentario allí en lugar de como issue nuevo.

## Estado en el fork

Rama `feat/canvas-frame-ancestors`, dos commits:

- `5975f9876` — los tres cambios funcionales, con `torre-nueva.net` incrustado
- `d9f8db50f` — los mismos, convertidos en `CanvasPolicy` configurable

**El primero no debe proponerse hacia arriba.** El segundo sí: no menciona ningún
dominio concreto y su default es el actual.
