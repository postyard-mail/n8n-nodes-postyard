import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectPages } from '../dist/nodes/shared/pagination.js';

/** A list of `total` numbers in pages of at most `limit`, with the calls it got. */
function source(total) {
	const calls = [];
	const fetchPage = async (cursor, limit) => {
		calls.push({ cursor, limit });
		const start = cursor ? Number(cursor) : 0;
		const end = Math.min(start + limit, total);
		const items = Array.from({ length: end - start }, (_, i) => start + i);
		return { items, next_cursor: end < total ? String(end) : null };
	};
	return { calls, fetchPage };
}

test('follows cursors to the end when everything is wanted', async () => {
	const { calls, fetchPage } = source(250);
	assert.equal((await collectPages(fetchPage)).length, 250);
	assert.deepEqual(
		calls.map(({ cursor }) => cursor),
		[undefined, '100', '200'],
	);
});

test('asks for no more than the limit', async () => {
	const { calls, fetchPage } = source(250);
	const items = await collectPages(fetchPage, 130);
	assert.deepEqual([items.length, items.at(-1)], [130, 129]);
	assert.deepEqual(
		calls.map(({ limit }) => limit),
		[100, 30],
	);
});

test('stops at the last page when there are fewer items than the limit', async () => {
	const { calls, fetchPage } = source(3);
	assert.equal((await collectPages(fetchPage, 50)).length, 3);
	assert.equal(calls.length, 1);
});

test('refuses a cursor that repeats instead of looping forever', async () => {
	const fetchPage = async () => ({ items: [1], next_cursor: 'same' });
	await assert.rejects(collectPages(fetchPage), /same page cursor twice/);
});
