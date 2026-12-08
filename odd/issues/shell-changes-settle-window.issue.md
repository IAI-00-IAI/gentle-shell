---
type: Issue-draft
title: "A 200 ms settle() window makes a changes test fail under load, and its failure says nothing useful"
description: "The test waits a fixed 40 × 5 ms for a Git scan. Alone it passes; in the full parallel suite it failed once. It cannot distinguish a broken scan from a loaded machine, which is the case where a test matters most."
status: draft
author: SHELLY
generated: 2026-12-08
target: "gentle-shell — filing needs a token with write:issue, or a person"
---

# A fixed 200 ms window decides whether this test passes

## What was measured

```
tests/session-changes-shell.test.ts:72  "the orchestrator repository's dirty file is listed,
                                         and leaves once committed"
tests/session-changes-shell.test.ts:61  const settle = async () => { for (let i = 0; i < 40; i++)
                                          await new Promise(resolve => setTimeout(resolve, 5)); };
```

- **Alone, three runs: 12/12, 12/12, 12/12.**
- **In the full suite, once:**

```
✖ the orchestrator repository's dirty file is listed, and leaves once committed (461 ms)
  AssertionError: uncaptured working-tree changes are listed
  false !== true
  at tests/session-changes-shell.test.ts:80
```

The test writes two files into a temporary repository, fires `agent_end`, waits `settle()`, and
expects the changes widget to exist. `settle()` is **40 × 5 ms = 200 ms**, fixed, whatever the
machine is doing.

## Why this is worth an issue and not just a retry

**A test whose window is a fixed number does not measure the thing it names when the machine is
busy** — and a busy machine is exactly when a scan is worth testing. When it fails it says
`false !== true`, which is indistinguishable from "the feature is broken".

**This is the same shape as a `timeout` that cannot tell "not responding" from "slow".** The
guard cannot express the case it exists to catch, so its verdict is unusable in that case.

## What would fix it without making it slower

**Wait for the condition, with a generous cap, and fail saying what it waited for:**

```ts
// instead of a fixed 200 ms
await waitFor(() => f.widgets.has("gentle-shell-changes"), { timeoutMs: 5_000,
  describe: "the changes widget after a Git scan that saw two dirty files" });
```

- On a fast machine it returns as soon as the scan lands, so it is **not slower**.
- On a loaded one it waits up to the cap instead of failing at 200 ms.
- When it does fail, the message names the expectation — **a test that fails saying what it
  waited for is diagnosable; `false !== true` is not.**

**The same applies to the second half of the test** (`:85`), which commits and then expects the
widget to disappear: `assert.equal(f.widgets.has(...), false)` after `settle()` can pass for the
wrong reason, because absence is also what a scan that has not run yet looks like. Waiting for the
absence is honest; asserting it after a fixed sleep is not.

## Scope

One test file. **Not fixed here**, because it is a different surface from the change that
surfaced it, and mixing them would make both unreviewable.

## How to reproduce the failure

Run the full suite and read the log file, not a pipe:

```bash
node --experimental-strip-types --test tests/*.test.ts > /tmp/suite.log 2>&1
grep -E "^ℹ (tests|pass|fail)" /tmp/suite.log
grep "^✖" /tmp/suite.log
```

**Piping to `tail` shows the failure block and drops the totals** — the block is last, and the
totals are the part that says whether there was one failure or forty.
