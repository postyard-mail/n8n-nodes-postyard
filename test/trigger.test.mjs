import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { Postyard } from '../dist/nodes/Postyard/Postyard.node.js';
import { PostyardTrigger } from '../dist/nodes/PostyardTrigger/PostyardTrigger.node.js';

const key = Buffer.alloc(32, 7);
const secret = `whsec_${key.toString('base64')}`;
const trigger = new PostyardTrigger();

/** What n8n gives a trigger in the manual mode. Any API call fails: there is no `httpRequest`. */
function context({ event, params = {}, signedWith = key, staticData = {} }) {
	const rawBody = Buffer.from(JSON.stringify(event ?? {}));
	const timestamp = String(Math.floor(Date.now() / 1000));
	const digest = createHmac('sha256', signedWith).update(`evt.${timestamp}.`).update(rawBody);
	const response = { status: (code) => ({ json: () => (response.code = code) }) };
	return {
		staticData,
		response,
		logger: { warn: () => {}, error: () => {} },
		getNodeParameter: (name, fallback) => params[name] ?? fallback,
		getWorkflowStaticData: () => staticData,
		getCredentials: async (type) => {
			assert.equal(type, 'postyardWebhookApi');
			return { signingSecret: ` ${secret}\n` };
		},
		getRequestObject: () => ({ rawBody }),
		getResponseObject: () => response,
		getHeaderData: () => ({
			'webhook-id': 'evt',
			'webhook-timestamp': timestamp,
			'webhook-signature': `v1,${digest.digest('base64')}`,
		}),
	};
}

const event = { id: 'evt', type: 'message.received', data: { mailbox_id: 'm1' } };
const params = { events: ['message.received'] };
const run = async (options) => {
	const ctx = context({ event, params, ...options });
	return { ctx, result: await trigger.webhook.call(ctx) };
};

test('the manual mode verifies with the credential, without static data or an API key', async () => {
	const { ctx, result } = await run({});
	assert.deepEqual(result.workflowData, [[{ json: event }]]);
	assert.deepEqual(ctx.staticData, {});

	// A secret in static data is not used.
	const other = Buffer.alloc(32, 9);
	const refused = await run({
		signedWith: other,
		staticData: { secret: `whsec_${other.toString('base64')}` },
	});
	assert.deepEqual(refused.result, { noWebhookResponse: true });
	assert.equal(refused.ctx.response.code, 401);
});

test('the manual mode registers nothing and drops what an automatic one left', async () => {
	const ctx = context({ staticData: { webhookId: 'w', secret, settings: '{}' } });
	const { checkExists, create, delete: remove } = trigger.webhookMethods.default;
	assert.equal(await checkExists.call(ctx), false);
	assert.equal(await create.call(ctx), true);
	assert.deepEqual(ctx.staticData, {});
	assert.equal(await remove.call(ctx), true);
});

test('the manual mode starts for the chosen events and mailboxes only', async () => {
	const started = async (more) => Boolean((await run(more)).result.workflowData);
	assert.equal(await started({ params: { ...params, mailboxFilter: 'm0, m1' } }), true);
	assert.equal(await started({ params: { ...params, mailboxFilter: 'm2' } }), false);
	assert.equal(await started({ params: { events: ['message.sent'] } }), false);
});

test('a key that manages webhooks has a credential type that the Postyard node does not offer', () => {
	const types = (node) => node.description.credentials.map(({ name }) => name);
	assert.deepEqual(types(new Postyard()), ['postyardApi']);
	assert.deepEqual(types(trigger), ['postyardWebhookApi', 'postyardTriggerApi']);
});

test('the credential test accepts a signing secret and refuses anything else', async () => {
	const { signingSecretTest } = trigger.methods.credentialTest;
	const status = async (signingSecret) =>
		(await signingSecretTest.call({}, { data: { signingSecret } })).status;
	assert.equal(await status(secret), 'OK');
	for (const bad of ['', 'whsec_', 'py_live_abc', secret.slice(0, 20), `${secret} x`]) {
		assert.equal(await status(bad), 'Error', bad);
	}
});
