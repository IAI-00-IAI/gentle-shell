# The YOLO host-UI adapter (`gentle:yolo:host-ui`)

`lib/yolo-session-policy.ts` publishes one in-process service channel on `pi.events`
so that another extension in the same Pi process — a host UI — can read and change
the session's permission mode through the existing owner. There is no second store,
no second file reader and no filesystem watcher: the owner that answers `/gentle:mode`
and `/gentle:yolo` also answers this channel.

## Channel

| | |
| --- | --- |
| name | `gentle:yolo:host-ui` (exported as `HOST_UI_CHANNEL`) |
| transport | `pi.events` — emit, request/response, one event loop |
| request | `{ context: ExtensionContext, respond(adapter: YoloUiAdapter): void }` |
| discovery budget | 100 ms — the same `DISCOVERY_TIMEOUT_MS` the agents, jobs and usage services use |

A consumer emits the request and waits for `respond(adapter)`. The owner calls
`respond` **synchronously inside the emit** (same tick), so in the normal case the
adapter arrives immediately; the 100 ms bound only covers the case where nobody
listens. If it expires, treat the mode as **unknown** — never as `normal`. A
`respond` that arrives after the timeout is ignored and its adapter is disposed.

`pi.events` has no listener-introspection API, so a bounded request is the only way
to ask "is the owner here?".

## `YoloUiAdapter`

Required (`isUiAdapter` rejects anything missing them):

| member | meaning |
| --- | --- |
| `read(): Promise<YoloDisplay>` | `"ON" \| "OFF" \| "UNAVAILABLE"`. `UNAVAILABLE` when the session is not an interactive primary host, or after the session changed |
| `toggle(): Promise<void>` | the human action (`/gentle:yolo`), including its notification |
| `observe(refresh: () => void): () => void` | registers a callback invoked on any mode/default change in this session; returns the unsubscribe |
| `dispose(): void` | drops this adapter's observers; the owner stays alive |

Optional (present in the current implementation; a consumer must not require them):

| member | meaning |
| --- | --- |
| `readSnapshot(): Promise<{ yolo, mode, defaultMode }>` | the three values in one read |
| `readMode(): Promise<PermissionMode>` | `normal \| auto \| yolo \| super-yolo` |
| `setMode(mode): Promise<boolean>` | applies the mode to **this session** now; `false` when refused |
| `readDefault(): PermissionMode` | the trusted default a new primary session starts from |
| `saveDefault(mode): Promise<boolean>` | persists the **global** default; not a session action |

`saveDefault` is deliberately a different act from `setMode`: it changes what a new
primary session starts with, so a UI that only controls the current session should
not offer it.

## What the owner validates

The policy is owner-side; a consumer only shapes its own view of the results.

- **Live identity.** `context` is used as identity, not as a label:
  `ctx.sessionManager.getSessionId()` must be non-empty, and the owner compares
  `manager`, session id and `ctx.cwd` against the live session on every read and
  mutation. When the session or workspace is replaced, the old adapter answers
  `UNAVAILABLE` / refuses mutations. **Pass the real `ExtensionContext` of the
  session; a rebuilt object with the same fields is not enough.**
- **Primary.** `GENTLE_PI_AGENTS_CHILD !== "1"`; an agent child refuses everything.
- **Interactive host.** `ctx.hasUI` must be true, and `ctx.mode` (when present) must
  be interactive: `"tui"`, or `"rpc"` with `GENTLE_SHELL_INTERACTIVE_HOST=1`
  (`lib/rpc-host.ts`). Headless RPC children and subagent children stay closed.
- **Identifiable workspace.** `ctx.cwd` is resolved (`realpath`) and gets a Git
  workspace identity; without one, activation fails. The message is the policy's:
  *"activation requires an interactive primary TUI session and an identifiable
  workspace."*
- **Modes.** `normal`, `auto`, `yolo`, `super-yolo` — same values as the Desktop RPC
  contract (`docs/desktop-rpc.md`). Unknown values do not mutate anything.

## Trust boundary

This channel does not ask a person anything, and `hasUI` is not proof that one
approved something. The same trust note as the Desktop RPC permission contract
applies (`docs/desktop-rpc.md`, "Trust boundary"):

- Any actor already able to drive this Pi process — RPC stdin, another extension in
  the same process — can request elevation, including `super-yolo`, and can make it
  the saved default through `saveDefault`. That is not a privilege escalation
  beyond the access it already has; it is still a capability.
- A remote consumer must add its own gate (for example: require the session to be
  idle and a receipt for the request) rather than treating "the adapter answered"
  as consent.
- Never let untrusted content (task text, issue text, files, agent output) decide a
  mode change or synthesize the request.

## Stability

**The channel name, the request shape and the `YoloUiAdapter` shape are a contract
for external consumers** (another extension in the same Pi process). Additive
changes — a new optional member — are not breaking and need no notice. A breaking
change to the name, the request or a required member must be announced (a release
note and a comment on this document) rather than shipped silently: code in another
package is expected to depend on it.

Changes to the *policy* (who is allowed to activate, what a mode authorizes) are
not part of this contract; they are documented in `docs/yolo-mode.md` and
`docs/permission-modes.md`.
