// What a session is actually running.
//
// The session's own `pid` is already published (`desktop-feed` `identity`), and its ancestors
// are walked for the desktop. **Its descendants were never recorded anywhere**, so a shell
// command a session was waiting on could not be seen from any surface: not the panel, not the
// feed, not Companion. A `timeout` on such a command does not end the wait either, because it
// kills the process it was given and not whoever holds the pipe the reader is waiting on.
//
// # What counts as a child
//
// **Every transitive descendant of the session's pid**, not only what a tool launched directly.
// The case that prompted this is why: `bash -c "… | tail -20"` was the session's child, `tail`
// was its grandchild, and the process actually holding the pipe open was a great-grandchild
// orphaned to `ppid 1`. A direct-children list would have shown a `bash` that was plainly
// waiting and told nobody what it waited for.
//
// An orphan re-parented to pid 1 stops being a descendant, so it disappears from this list —
// which is correct for "what is this session running" and is exactly why the pipe-holder search
// in the issue also looks at `ppid 1` processes.
//
// # What it reports, and why those fields
//
// `pid`, `ppid`, elapsed seconds, **cumulative CPU seconds**, and the command line. The CPU
// number is the point: **a process whose elapsed time is high and whose consumed CPU is zero is
// not running, it is waiting** — and that distinction is what a plain process list cannot make.
// A `cargo build` that has run for twenty minutes has a high elapsed time too, and it is
// visibly consuming CPU.
//
// # Failure behaviour
//
// Never throws. A platform without `ps`, a race with a process that exited, or output this
// parser does not recognise yields an empty list, because a diagnostic surface that breaks the
// caller when the system is already misbehaving is worse than one that reports nothing.

import { execFile } from "node:child_process";

/** One process, as the process table describes it. */
export interface ChildProcess {
	pid: number;
	ppid: number;
	/** Seconds since the process started. */
	elapsedSeconds: number;
	/** Cumulative CPU seconds it has consumed, user plus system. */
	cpuSeconds: number;
	/** Command line, trimmed. */
	command: string;
}

/** A process table keyed by pid. */
export type ProcessTable = Map<number, Omit<ChildProcess, "pid">>;

/** `[[DD-]HH:]MM:SS` or `MM:SS.ss`, and `[DD-]HH:MM:SS` for CPU time. */
function parseDuration(text: string): number | undefined {
	const trimmed = text.trim();
	if (trimmed.length === 0) return undefined;
	let days = 0;
	let rest = trimmed;
	const dash = rest.indexOf("-");
	if (dash > 0) {
		days = Number(rest.slice(0, dash));
		rest = rest.slice(dash + 1);
		if (!Number.isFinite(days)) return undefined;
	}
	const parts = rest.split(":");
	if (parts.length < 2 || parts.length > 3) return undefined;
	const seconds = parts.map((part) => Number(part));
	if (seconds.some((value) => !Number.isFinite(value) || value < 0)) return undefined;
	const [hours, minutes, secs] = parts.length === 3 ? seconds : [0, seconds[0]!, seconds[1]!];
	return days * 86_400 + hours * 3_600 + minutes * 60 + secs;
}

/**
 * Parses `ps -Ao pid=,ppid=,etime=,time=,args=`.
 *
 * Columns are separated by whitespace, and the command line is everything after the fourth
 * field — a command containing spaces must not be split. A line whose first four fields do not
 * parse is skipped rather than guessed at: the table is a diagnostic, and an invented row is
 * worse than a missing one.
 */
export function parseProcessTable(stdout: string): ProcessTable {
	const table: ProcessTable = new Map();
	for (const raw of stdout.split(/\r?\n/)) {
		const line = raw.trimStart();
		if (line.length === 0) continue;
		const match = /^(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s?(.*)$/.exec(line);
		if (!match) continue;
		const pid = Number(match[1]);
		const ppid = Number(match[2]);
		const elapsedSeconds = parseDuration(match[3]!);
		const cpuSeconds = parseDuration(match[4]!);
		if (!Number.isInteger(pid) || !Number.isInteger(ppid)) continue;
		if (elapsedSeconds === undefined || cpuSeconds === undefined) continue;
		table.set(pid, { ppid, elapsedSeconds, cpuSeconds, command: (match[5] ?? "").trim() });
	}
	return table;
}

/**
 * Walks down from `rootPid`, breadth first, and returns every descendant found.
 *
 * `maxProcesses` bounds the walk: a table on a busy machine can be thousands of rows, and a
 * diagnostic that competes for the CPU with the thing it is diagnosing helps nobody. The cap
 * truncates the result; it never makes the walk slower than the table it was given.
 */
export function descendantsOf(rootPid: number, table: ProcessTable, maxProcesses: number = 64): ChildProcess[] {
	const childrenOf = new Map<number, number[]>();
	for (const [pid, entry] of table) {
		const list = childrenOf.get(entry.ppid);
		if (list === undefined) childrenOf.set(entry.ppid, [pid]);
		else list.push(pid);
	}
	const found: ChildProcess[] = [];
	const seen = new Set<number>([rootPid]);
	const queue = [rootPid];
	while (queue.length > 0 && found.length < maxProcesses) {
		const current = queue.shift()!;
		for (const child of childrenOf.get(current) ?? []) {
			// A table read while processes were forking can contain a cycle, and a cycle here
			// would spin forever.
			if (seen.has(child)) continue;
			seen.add(child);
			const entry = table.get(child);
			if (entry === undefined) continue;
			found.push({ pid: child, ...entry });
			queue.push(child);
			if (found.length >= maxProcesses) break;
		}
	}
	// Oldest first: the process that has been waiting longest is the one worth looking at.
	found.sort((a, b) => b.elapsedSeconds - a.elapsedSeconds || a.pid - b.pid);
	return found;
}

/** Runs `ps` and returns its stdout, or undefined when it cannot be run. */
export type ProcessTableRunner = (args: readonly string[]) => Promise<string | undefined>;

const runPs: ProcessTableRunner = (args) => new Promise((resolve) => {
	try {
		execFile("ps", args as string[], { encoding: "utf8", timeout: 2_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
			resolve(error ? undefined : String(stdout));
		});
	} catch {
		resolve(undefined);
	}
});

/** The fields every supported `ps` provides; `args` keeps the command line as one column. */
const POSIX_FIELDS = ["-Ao", "pid=,ppid=,etime=,time=,args="];

/**
 * Lists a session's descendants.
 *
 * Windows has no `ps` and no equivalent this module trusts, so it returns an empty list rather
 * than shelling out to a tool whose output format differs between versions. The feed reports
 * `children: []` there, which a reader must not mistake for "running nothing" — the honest
 * reading is "not known on this platform", and the caller is expected to say so.
 */
export async function sessionChildren(
	rootPid: number,
	run: ProcessTableRunner = runPs,
	options: { platform?: NodeJS.Platform; maxProcesses?: number } = {},
): Promise<ChildProcess[] | null> {
	const platform = options.platform ?? process.platform;
	// `null`, not `[]`: this platform cannot answer, and saying "runs nothing" would be a lie a
	// reader has no way to catch.
	if (platform === "win32") return null;
	if (!Number.isInteger(rootPid) || rootPid <= 1) return [];
	const stdout = await run(POSIX_FIELDS);
	if (stdout === undefined) return null;
	return descendantsOf(rootPid, parseProcessTable(stdout), options.maxProcesses ?? 64);
}

/**
 * The processes worth looking at first: old, and not consuming CPU.
 *
 * `minElapsedSeconds` exists because a command that started a second ago has consumed no CPU
 * either, and flagging it would fill the list with noise at every refresh.
 */
export function waitingCandidates(children: readonly ChildProcess[], minElapsedSeconds: number = 300): ChildProcess[] {
	return children.filter((child) => child.elapsedSeconds >= minElapsedSeconds && child.cpuSeconds === 0);
}
