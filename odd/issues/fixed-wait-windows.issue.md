---
type: Issue-draft
title: "Fixed wait windows make seven tests fail under a parallel suite, and one of them can pass for the wrong reason"
description: "Seven failures in one full run pass when their files run alone: they wait a fixed number of milliseconds for asynchronous work. The concrete instance is a 200 ms Git-scan window, but the class is the fixed wait itself — a test whose guard cannot tell broken from loaded."
status: draft
author: SHELLY
generated: 2026-12-08
target: "gentle-shell — filing needs a token with write:issue, or a person"
---

# Fixed wait windows in a parallel suite

One full run of `tests/*.test.ts` reported **12092 tests, 11985 pass, 8 fail**. Seven of those eight
**pass when their own files run alone**. They are not seven defects: they are one class, measured
seven times.

## The class

A test waits **a fixed number of milliseconds** for work that is asynchronous (a `git` scan, an
update check, a job settling). On an idle machine the work finishes inside the window. In a suite
that runs ~100 files in parallel it sometimes does not, and the test fails.

**The guard cannot tell "broken" from "loaded"** — the same shape as a `timeout` that cannot tell
"not responding" from "slow". In the case it exists to catch, its verdict is unusable.

## The concrete instance, with the line

```
tests/session-changes-shell.test.ts:61  const settle = async () => { for (let i = 0; i < 40; i++)
                                          await new Promise(resolve => setTimeout(resolve, 5)); };
```

**40 × 5 ms = 200 ms**, fixed, whatever the machine is doing.

The test (`:72`) writes two files into a temporary repo, fires `agent_end`, waits `settle()`, and
expects the changes widget. Alone: **12/12, three runs.** In the full suite: failed once at `:80`
with `false !== true`.

### The half that cannot be seen

The same test, at `:85`, commits and then asserts the widget is **absent** — after the same fixed
wait.

**Absence is also what a scan that has not run yet looks like.** So the defect has two directions,
and only one is visible: the positive half fails loudly under load, the negative half **passes
silently**. A green that comes from the work not having started is the worst result a test can
give, because nothing downstream can catch it.

## The seven, and how each was classified

Each failing file was re-run **alone, in the same working tree** (`node --test <files>`):

| test file (failing at) | alone |
|---|---|
| `asset-installation-runtime` + `background-jobs` (the two together) | **15/15 pass** |
| `gentle-shell-bundled` (four failures: startup notice, migration, re-verification, failed verification) | **74/74 pass** |
| `session-changes-shell` | **12/12 pass, three runs** |
| `review-relay-transport-agent` | **30/31 — still fails** → see below |

**Solo runs that pass are evidence of load sensitivity, not proof.** The honest reading: seven
failures in one parallel run, six of which are not reproducible alone, and one that is.

## What would fix the class

**Wait for the condition, with a generous cap, and fail saying what it waited for:**

```ts
// instead of a fixed 200 ms
await waitFor(() => f.widgets.has("gentle-shell-changes"), {
  timeoutMs: 5_000,
  describe: "the changes widget after a Git scan that saw two dirty files",
});
```

- On a fast machine it returns as soon as the work lands, so it is **not slower**.
- On a loaded one it waits instead of failing at 200 ms.
- When it fails, the message names the expectation. **`false !== true` is not diagnosable.**

**And it must be applied to absence too** — wait for the widget to go away, rather than check it is
gone after a nap. That is the half that currently lies.

## Separate: one pre-existing failure, proven by A/B

`tests/review-relay-transport-agent.test.ts` — *"capture forwards no selection when the lens has no
configured model…"* fails **alone**, and fails the same way on `main` with this branch's changes
absent:

```
main                       ✖ … pass 30 · fail 1
feat/session-children      ✖ … pass 30 · fail 1
```

**Preexisting, and not part of the class above.** Kept distinct so nobody folds it into "the
flaky ones".

**A method note, because the first attempt measured the wrong thing:** comparing against `main`
with `git archive main` into a temporary directory reported everything as failing — the temporary
tree has no `node_modules`, so the failures were broken imports, not broken tests. The valid
comparison is `git checkout main` **in the same tree**, so the environment is identical and the
only variable is the change.

## How to see the totals

```bash
node --experimental-strip-types --test tests/*.test.ts > /tmp/suite.log 2>&1
grep -E "^ℹ (tests|pass|fail)" /tmp/suite.log
grep "^✖" /tmp/suite.log
```

**Piping to `tail` shows the failure block and drops the totals**, because the block is last — and
the totals are the part that says whether there was one failure or forty. **A pipe can end a
measurement as cleanly as it can hang one.**
