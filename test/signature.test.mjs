import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { isValidDelivery } from '../dist/nodes/shared/signature.js';

// The Standard Webhooks test vector, also used by the Postyard server's own test.
const vector = {
	secret: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw',
	id: 'msg_p5jXN8AQM9LWM0D4loKWxJek',
	timestamp: '1614265330',
	signatures: 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=',
	rawBody: Buffer.from('{"test": 2432232314}'),
	nowSeconds: 1614265330,
};

test('accepts a valid delivery', () => {
	assert.equal(isValidDelivery(vector), true);
});

test('accepts the second signature while a secret is rotated', () => {
	const signatures = `v1,${Buffer.alloc(32).toString('base64')} ${vector.signatures}`;
	assert.equal(isValidDelivery({ ...vector, signatures }), true);
});

test('refuses a changed body, ID or timestamp, another secret and a malformed signature', () => {
	for (const change of [
		{ rawBody: Buffer.from('{"test": 2432232315}') },
		{ id: 'msg_other' },
		{ timestamp: '1614265331' },
		{ timestamp: 'soon' },
		{ secret: `whsec_${Buffer.alloc(24, 1).toString('base64')}` },
		{ secret: '' },
		{ secret: 'whsec_' },
		{ signatures: 'v1,AAAA' },
		{ signatures: vector.signatures.replace('v1,', 'v2,') },
		{ signatures: undefined },
		{ id: undefined },
		{ timestamp: undefined },
	]) {
		assert.equal(isValidDelivery({ ...vector, ...change }), false, JSON.stringify(change));
	}
});

test('refuses a correctly signed delivery outside the five-minute tolerance', () => {
	for (const age of [301, -301]) {
		assert.equal(isValidDelivery({ ...vector, nowSeconds: vector.nowSeconds + age }), false);
	}
	assert.equal(isValidDelivery({ ...vector, nowSeconds: vector.nowSeconds + 300 }), true);
});

test('signs the raw bytes, not a re-serialized body', () => {
	const key = Buffer.alloc(32, 7);
	const rawBody = Buffer.from('{ "text":"caf\\u00e9 ☕" , "n": 1.0 }');
	const digest = createHmac('sha256', key)
		.update(`evt.1614265330.`)
		.update(rawBody)
		.digest('base64');
	assert.equal(
		isValidDelivery({
			secret: `whsec_${key.toString('base64')}`,
			id: 'evt',
			timestamp: '1614265330',
			signatures: `v1,${digest}`,
			rawBody,
			nowSeconds: 1614265330,
		}),
		true,
	);
});
