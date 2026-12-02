import assert from 'node:assert/strict';
import { test } from 'node:test';
import { automaticIdempotencyKey, isIdempotencyKey } from '../dist/nodes/shared/idempotency.js';

const attempt = {
	instanceId: 'instance',
	workflowId: 'workflow',
	executionId: '42',
	nodeId: 'node',
	runIndex: 0,
	itemIndex: 0,
	path: '/v1/mailboxes/m/messages',
	body: { to: ['a@example.com'], subject: 'Hi', text: 'Hello' },
};

test('a retry of the same item in the same execution gets the same, valid key', () => {
	const key = automaticIdempotencyKey(attempt);
	assert.equal(automaticIdempotencyKey(structuredClone(attempt)), key);
	assert.ok(isIdempotencyKey(key));
});

test('anything that makes it another send gives another key', () => {
	const keys = [
		attempt,
		{ ...attempt, instanceId: 'other' },
		{ ...attempt, workflowId: 'other' },
		{ ...attempt, executionId: '43' },
		{ ...attempt, nodeId: 'other' },
		{ ...attempt, runIndex: 1 },
		{ ...attempt, runIndex: undefined },
		{ ...attempt, itemIndex: 1 },
		{ ...attempt, path: '/v1/mailboxes/other/messages' },
		{ ...attempt, body: { ...attempt.body, text: 'Bye' } },
	].map(automaticIdempotencyKey);
	assert.equal(new Set(keys).size, keys.length);
});

test('without an execution every attempt gets its own key', () => {
	const once = { ...attempt, executionId: undefined };
	assert.notEqual(automaticIdempotencyKey(once), automaticIdempotencyKey(once));
});

test('a key of the user must be 1 to 255 printable ASCII characters without spaces', () => {
	assert.ok(isIdempotencyKey('order-1234'));
	for (const key of ['', 'two words', 'é', 'line\n', 'x'.repeat(256)]) {
		assert.equal(isIdempotencyKey(key), false, JSON.stringify(key));
	}
});
