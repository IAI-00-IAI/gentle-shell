---
type: Issue-draft
title: "A cargo test behind a pipe takes 76 s when the tests take 0.26 s, with no known orphan"
description: "Measured symptom, mechanism unknown. Deliberately names no culprit: two processes were alive during the window, but it was not proven that either holds the pipe. Filed so the observation is not lost."
status: draft
author: SHELLY
generated: 2026-12-08
measured-by: ORQ
target: "gentle-shell — filing is Ricardo's decision"
---

# `cargo test … | tail -2` takes 76 s when the tests take 0.26 s

## What was observed

```
cargo test <filter> 2>&1 | tail -2      →  76 s wall
the tests themselves                   →   0.26 s
```

**75 seconds happen somewhere that is not the tests.**

## What was ruled out

**No orphan.** Checked during the window: `tailcat` count was **1**, the daemon's own, which is
expected. The sibling failure mode — an orphan inheriting the pipeline's `stderr` so the
reader never sees EOF — **does not apply here**, because there is no orphan.

**What was seen:** two `gentle_companion_server-<hash>` processes alive for the whole window.

**What was NOT proven:** that either of those holds the pipe. **They may be the cause, or they
may be alive for an unrelated reason while `cargo test` finishes slowly on its own.** This
document does not attribute the delay, because attributing it without measuring would be a
guess dressed as a diagnosis — and a wrong culprit costs more than an open question.

## Why it is worth an issue anyway

**A 76-second command that reports nothing for 75 of them looks hung to whoever runs it.**
An agent sees no output and no exit, so it cannot tell "slow" from "stuck", and neither can the
person watching.

## Status: waiting on a reproduction, not on a measurement

**The delay has not reproduced on demand.** An attempt to catch it live found the tests already
finished three seconds in, so there was no window to inspect. **Nothing can be measured until it
happens again**, and it should be caught in the act rather than reconstructed afterwards.

## How to settle it

**Do not identify the process by its command line.** That was tried and it matched the wrong
process — one whose arguments merely contained the string, with a `fd 0` on `/dev/null`. Use the
process group:

```bash
setsid bash -c 'cargo test <filter> 2>&1 | tail -2' &
PGID=$!
ps -o pid,ppid,etimes,times,pcpu,args -g "$PGID" --no-headers
# for a member that is old and idle, the descriptor itself
ls -l /proc/<pid>/fd | grep pipe
```

**A member with a high `etimes` and `times` at 0 is waiting, not working.** If one holds the
write end of the pipe the reader waits on, this is the same family as the orphan case and the
fix is shared. If none does, the delay is inside `cargo test` or its harness.

**If a live process holds the write end of the pipe the reader waits on, the mechanism is the
same family as the orphan case and the fix is shared. If nothing does, the delay is inside
`cargo test` or its harness and the search moves there.**

## Related

A separate, measured failure has the same visible symptom and a known mechanism: an orphaned
child that inherited the pipeline's `stderr` keeps the reader from ever seeing EOF, so
`timeout` on the command does not end the wait. Keeping the two apart matters — one has a
known holder, this one does not.
