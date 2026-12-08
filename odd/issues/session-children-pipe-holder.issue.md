---
type: Issue-draft
title: "A child that outlives its session keeps a pipeline open, and nothing shows the process waiting"
description: "An orphan inheriting a pipe's descriptor makes a shell command wait forever, and timeout cannot help because it kills the process it was given, not the descriptor's holder. Measured twice, 70 and 11 minutes. The panel shows nothing to act on."
status: draft
author: SHELLY
generated: 2026-12-08
measured-by: ORQ
target: "gentle-shell — filing is Ricardo's decision"
---

# A child that outlives its session keeps a pipeline open

## What happened, twice in one day

```
pid      etimes   cpu(times)  command
1849786   4181 s   0.00 s      bash -c "timeout 200 cargo test … | tail -20"
1836757    686 s   0.00 s      bash -c "cargo build … | grep -cE '^error' | xargs …"
```

**The first carried `timeout 200` and still ran 70 minutes.** The timeout did its job: it killed
`cargo`. The command kept waiting for another 68 minutes.

## The mechanism, in three parts

```
1. a child survives the process that started it
2. that child inherited a pipe descriptor (stderr is the easiest to forget)
3. the other end of that pipe is what the shell command is waiting on
```

**Remove any one and there is no hang.** In the measured case:

```
bash -c "… | grep -cE '^error' | xargs …"    0 CPU
  └ grep   waiting for EOF on pipe:[10175563]
    └ tailcat (orphan, ppid 1)  fd 2 → pipe:[10175563]   ← the holder
```

Killing the orphan released both commands immediately.

## Why `timeout` does not protect anyone

**`timeout` kills the process it was given. It does not kill whoever holds the descriptor.**
The reader waits for EOF, EOF needs every writer closed, and a writer that was never the
timeout's child is never closed.

**This is the part worth writing down**, because it makes the failure inevitable rather than a
mistake: the standard guard does not guard, and nothing says so.

## What exists today, and why it does not help

Checked in this repository:

| surface | has | lacks |
|---|---|---|
| `JobRecord` (`lib/background-jobs.ts:105-130`) | `command`, `cwd`, `startedAt`, `status`, `exitCode`, `endedAt`, `tail` | **no `pid`, no CPU** |
| desktop feed `jobs` block (`lib/desktop-feed.ts:711`) | `running`, `recent`, same fields | **no `pid`, no CPU** |
| desktop feed `identity` | the **session's own** `pid`/`ppid` (`lib/desktop-feed.ts:128-129`) and its ancestors (`lib/desktop-feed-sources.ts:95`) | nothing about its children |

**And the bigger gap: a job is something the model explicitly starts as a background job**
(`createJobRegistry`, `extensions/gentle-agents.ts:449,1311`). **A foreground `bash` tool call is
never a job**, so it is invisible to every one of those surfaces — which is exactly the case
that hung.

**No `/proc` inspection exists for session children.** The repository reads `/proc` only for
scratch paths, a review owner probe, clipboard images and agent limits — never to list what a
session is running.

## What would have made this visible

**One indicator, and it is not "show processes": it is "tell work apart from waiting."**

A process with a high `etimes` and `times` at 0 is **not running, it is waiting for someone to
close a descriptor**. That distinction is what a plain process list does not give, and a
`cargo build` that has been going for 20 minutes looks identical to a hang if you only show the
clock.

Concretely:

1. **List each session's child processes**: `pid`, elapsed, CPU time, command.
2. **Mark the ones at `0` CPU for more than N minutes.** This is the part that turns a list
   into a diagnosis.
3. **On selecting a row, show the descriptors** — `/proc/<pid>/fd` — so the answer to "waiting
   on what" is one keystroke away.

**Why the descriptor read belongs on selection and not on refresh:** it is cheap per process and
expensive per list. Fourteen sessions refreshing every second is hundreds of reads a second for
a number that only matters once something is already wrong.

## One producer was fixed; the class was not

An orphaned `tailcat` inheriting `stderr` was one instance, and it now writes to its own log.
**That removes part 2 for one producer, not the class.** Any child that outlives its session and
was started with a descriptor it should not have reproduces the same wait.

## How to confirm a live occurrence

**Do not identify the process by its command line.** Tried and it failed: `ps | grep '[t]ail -2'`
returned a pid whose `fd 0` was `/dev/null` and `fd 1` a socket, with an unrelated database open —
a different process whose arguments merely contain that string. **A real `tail` may also hold a
`fd 0` that is not the pipe you assumed.** Matching by name is wrong at both ends: it finds
others, and it misreads the one it finds.

**Use the process group instead.** Start the pipeline in its own session and walk its members:

```bash
setsid bash -c 'cargo test <filter> 2>&1 | tail -2' &
PGID=$!
# every member of that group, with the clock and the CPU actually burned
ps -o pid,ppid,etimes,times,pcpu,args -g "$PGID" --no-headers
# the descriptor behind a member that is old and idle
ls -l /proc/<pid>/fd | grep pipe
```

**The signature to look for is a member with a high `etimes` and `times` at 0** — not working,
waiting. Then check whether it holds the write end of a pipe whose reader is still alive.

## Scope note

**This is not a rendering fix.** Listing children needs the spawn sites to keep their `pid`
(today only the session's own pid is recorded), and CPU needs a `/proc` read that nothing does
yet. **It is a feature with a design decision inside it** — which processes count as a session's
children, and whether they are sampled or read on demand.
