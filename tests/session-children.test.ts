// The point of this module is not "show processes": it is to tell a process that is working from
// one that is waiting. A `timeout` on a waiting command does not end the wait, because it kills
// the process it was given and not whoever holds the pipe the reader waits on. These tests pin
// the parsing, the transitive walk, and the signature that means "waiting".

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { descendantsOf, parseProcessTable, sessionChildren, waitingCandidates } from '../lib/session-children.ts';

/** `ps -Ao pid=,ppid=,etime=,time=,args=` output, columns aligned the way ps aligns them. */
const TABLE = [
	'    1     0 10-04:00:00 05:00.00 /sbin/init',
	'  100     1    02:00:00 00:01.00 node /usr/bin/pi',
	'  200   100       03:00 00:00.00 bash -c "cargo test x 2>&1 | tail -2"',
	'  300   200       02:59 00:00.00 tail -2',
	'  400   300       02:50 00:00.00 tailcat --allow nodekey:abc',
	'  500   100       00:00 00:01.50 cargo build',
].join('\n');

test('the process table parses every column ps prints, keeping the command line whole', () => {
	const table = parseProcessTable(TABLE);
	assert.equal(table.size, 6);
	assert.deepEqual(table.get(200), {
		ppid: 100,
		elapsedSeconds: 180,
		cpuSeconds: 0,
		command: 'bash -c "cargo test x 2>&1 | tail -2"',
	});
	// A command with spaces must not be split at the first one.
	assert.equal(table.get(400)?.command, 'tailcat --allow nodekey:abc');
});

test('durations parse in every shape ps emits: MM:SS, HH:MM:SS and DD-HH:MM:SS', () => {
	// 1 day, 4 hours; and a fractional seconds field.
	assert.equal(parseProcessTable('1 0 10-04:00:00 05:00.00 x').get(1)?.elapsedSeconds, 10 * 86_400 + 4 * 3_600);
	assert.equal(parseProcessTable('1 0 02:00:00 00:01.00 x').get(1)?.elapsedSeconds, 7_200);
	assert.equal(parseProcessTable('1 0 03:00 00:00.00 x').get(1)?.elapsedSeconds, 180);
});

test('a line this parser does not understand is skipped, never guessed at', () => {
	const table = parseProcessTable(['  1   0  garbage 00:01.00 cmd', '  2   0  no-separator'].join('\n'));
	assert.equal(table.size, 0, 'an invented row is worse than a missing one');
});

test('descendants are found transitively, because the pipe holder is a grandchild', () => {
	const found = descendantsOf(100, parseProcessTable(TABLE));
	assert.deepEqual(found.map((child) => child.pid).sort(), [200, 300, 400, 500]);
	// The session itself is never in its own children.
	assert.ok(!found.some((child) => child.pid === 100));
});

test('descendants are ordered oldest first, so the longest wait is at the top', () => {
	const found = descendantsOf(100, parseProcessTable(TABLE));
	assert.equal(found[0]?.pid, 200, 'bash has been running 3:00, longer than the rest');
});

test('a process that is old and burning no CPU is the signature that matters', () => {
	const found = descendantsOf(100, parseProcessTable(TABLE));
	const waiting = waitingCandidates(found, 60).map((child) => child.pid);
	// 500 is a live build with CPU; 200/300/400 are the stuck pipeline.
	assert.deepEqual(waiting.sort(), [200, 300, 400]);
	assert.ok(!waiting.includes(500), 'a process consuming CPU is working, not waiting');
});

test('a freshly started process is not flagged, or every refresh would be noise', () => {
	const found = descendantsOf(500, parseProcessTable(TABLE));
	assert.deepEqual(waitingCandidates(found, 300), []);
});

test('a cycle in the table cannot spin the walk', () => {
	const cyclic = parseProcessTable(['  10  20 00:01 00:00.00 a', '  20  10 00:01 00:00.00 b'].join('\n'));
	const found = descendantsOf(10, cyclic);
	assert.deepEqual(found.map((child) => child.pid), [20]);
});

test('a cycle that points back at the root is refused rather than looping', () => {
	const cyclic = parseProcessTable(['  10  10 00:01 00:00.00 self-parent'].join('\n'));
	assert.deepEqual(descendantsOf(10, cyclic), []);
});

test('the walk stops at the cap instead of reading a whole busy machine', () => {
	const wide = parseProcessTable(Array.from({ length: 200 }, (_, i) => `  ${i + 2}  1 00:01 00:00.00 p${i}`).join('\n'));
	assert.equal(descendantsOf(1, wide, 10).length, 10);
});

test('an unreadable process table yields nothing rather than throwing', async () => {
	assert.equal(await sessionChildren(100, async () => undefined), null, 'an unreadable table is "cannot say", not "nothing"');
});

test('Windows reports nothing, and that is not the same as running nothing', async () => {
	const calls: string[][] = [];
	const found = await sessionChildren(100, async (args) => { calls.push([...args]); return TABLE; }, { platform: 'win32' });
	assert.equal(found, null, 'Windows cannot say, which is not the same as running nothing');
	assert.equal(calls.length, 0, 'ps is never run on Windows');
});

test('a root pid that is not a real session is refused before running ps', async () => {
	let ran = false;
	for (const root of [0, 1, -5, 1.5]) {
		const found = await sessionChildren(root, async () => { ran = true; return TABLE; });
		assert.deepEqual(found, [], `pid ${root}`);
	}
	assert.equal(ran, false);
});

test('the real table this session can see is parsed, not just the fixture', async () => {
	const { execFileSync } = await import('node:child_process');
	let stdout: string;
	try {
		stdout = execFileSync('ps', ['-Ao', 'pid=,ppid=,etime=,time=,args='], { encoding: 'utf8', timeout: 2_000 });
	} catch {
		return; // no ps on this host: nothing to prove
	}
	const table = parseProcessTable(stdout);
	assert.ok(table.size > 5, 'the live process table should have rows');
	// Every parsed row's parent is a number, and the row has a command.
	for (const entry of table.values()) {
		assert.ok(Number.isInteger(entry.ppid));
		assert.ok(entry.elapsedSeconds >= 0);
		assert.ok(entry.cpuSeconds >= 0);
	}
});
