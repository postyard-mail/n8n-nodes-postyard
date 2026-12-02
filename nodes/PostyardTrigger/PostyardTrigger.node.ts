import type {
	ICredentialsDecrypted,
	ICredentialTestFunctions,
	IDataObject,
	IHookFunctions,
	ILoadOptionsFunctions,
	INodeCredentialTestResult,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { jsonParse, NodeApiError, NodeConnectionTypes } from 'n8n-workflow';
import { pathSegment, postyardJson, postyardRequest, type ApiCredential } from '../shared/api';
import { mailboxOptions } from '../shared/methods';
import { shapeMessageDetail } from '../shared/output';
import { isSigningSecret, isValidDelivery } from '../shared/signature';
import type { MessageDetail, WebhookEndpoint, WebhookEvent } from '../shared/types';

/** The automatic mode is the only one that calls the API. */
const credential: ApiCredential = 'postyardTriggerApi';

function isAutomatic(context: IHookFunctions | IWebhookFunctions): boolean {
	return context.getNodeParameter('webhookMode', 'manual') === 'automatic';
}

/**
 * What the automatic mode keeps about its webhook in the workflow's static data. n8n gives a test
 * run static data of its own, so a test never touches the webhook of the active workflow. The
 * manual mode keeps nothing there.
 */
interface Registration extends IDataObject {
	webhookId: string;
	secret: string;
	/** The settings it was created with: other settings need another webhook. */
	settings: string;
}

function registration(context: IHookFunctions | IWebhookFunctions): Partial<Registration> {
	return context.getWorkflowStaticData('node') as Partial<Registration>;
}

function forget(context: IHookFunctions): void {
	const staticData = context.getWorkflowStaticData('node');
	delete staticData.webhookId;
	delete staticData.secret;
	delete staticData.settings;
}

/** What deliveries are signed with: from the encrypted credential, or from the node's own webhook. */
async function signingSecret(context: IWebhookFunctions): Promise<string> {
	if (isAutomatic(context)) return registration(context).secret ?? '';
	const stored = await context.getCredentials<{ signingSecret?: string }>('postyardWebhookApi');
	return (stored.signingSecret ?? '').trim();
}

/** The manual mode's mailbox filter. A webhook made in the app can be limited to domains only. */
function isWantedMailbox(context: IWebhookFunctions, event: WebhookEvent): boolean {
	const value = context.getNodeParameter('mailboxFilter', '') as string | string[];
	const ids = (Array.isArray(value) ? value : String(value ?? '').split(','))
		.map((id) => String(id).trim())
		.filter(Boolean);
	if (ids.length === 0 || event.type === 'webhook.test') return true;
	return ids.includes(String(event.data.mailbox_id));
}

/** The body of `POST /v1/webhooks` for the node's parameters. */
function webhookInput(context: IHookFunctions): IDataObject {
	const events = context.getNodeParameter('events', []) as string[];
	const mailboxIds = context.getNodeParameter('mailboxIds', []) as string[];
	const input: IDataObject = {
		url: context.getNodeWebhookUrl('default'),
		description: `n8n workflow ${context.getWorkflow().id ?? ''}`.trim(),
		event_types: events.includes('*') ? ['*'] : [...events].sort(),
	};
	// Without a mailbox the API uses what the API key may access.
	if (mailboxIds.length > 0) {
		input.restriction = { type: 'mailboxes', ids: [...mailboxIds].sort() };
	}
	return input;
}

async function listWebhooks(context: IHookFunctions): Promise<WebhookEndpoint[]> {
	const { data } = (await postyardJson.call(context, {
		credential,
		method: 'GET',
		path: '/v1/webhooks',
	})) as { data: WebhookEndpoint[] };
	return data;
}

/** Deletes a webhook. One that is already gone is fine. */
async function deleteWebhook(context: IHookFunctions, id: string): Promise<void> {
	try {
		await postyardRequest.call(context, {
			credential,
			method: 'DELETE',
			path: `/v1/webhooks/${pathSegment(id)}`,
		});
	} catch (error) {
		if (error instanceof NodeApiError && error.httpCode === '404') return;
		throw new NodeApiError(context.getNode(), error);
	}
}

export class PostyardTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Postyard Trigger',
		name: 'postyardTrigger',
		icon: { light: 'file:../../icons/postyard.svg', dark: 'file:../../icons/postyard.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when mail arrives in a Postyard mailbox, or on other events',
		defaults: {
			name: 'Postyard Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'postyardWebhookApi',
				required: true,
				testedBy: 'signingSecretTest',
				displayOptions: { show: { webhookMode: ['manual'] } },
			},
			{
				name: 'postyardTriggerApi',
				required: true,
				displayOptions: { show: { webhookMode: ['automatic'] } },
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Email content is untrusted input. Anyone can write to a mailbox, so never let text from a message decide what your workflow may do.',
				name: 'untrustedNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Webhook Setup',
				name: 'webhookMode',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Manual',
						value: 'manual',
						description:
							'You add the webhook in Postyard and paste its signing secret. No API key.',
					},
					{
						name: 'Automatic',
						value: 'automatic',
						description:
							'The node adds and deletes the webhook. Needs a key with the preset Read, draft and webhooks.',
					},
				],
				default: 'manual',
			},
			{
				displayName:
					'In the Postyard app, open Agents & API > Webhooks, add an endpoint with the Production URL above and the events you choose here, and paste its signing secret in the credential. Delete the endpoint when you no longer need this workflow.',
				name: 'manualNotice',
				type: 'notice',
				default: '',
				displayOptions: { show: { webhookMode: ['manual'] } },
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['message.received'],
				description:
					'The events that start the workflow. In the manual mode the webhook in Postyard must send them too. In the automatic mode, usage and organization events need an Admin key.',
				options: [
					{ name: 'All Events', value: '*' },
					{ name: 'Domain Status Changed', value: 'domain.status_changed' },
					{ name: 'Domain Verified', value: 'domain.verified' },
					{ name: 'Message Bounced', value: 'message.bounced' },
					{ name: 'Message Complained', value: 'message.complained' },
					{ name: 'Message Delivered', value: 'message.delivered' },
					{ name: 'Message Failed', value: 'message.failed' },
					{ name: 'Message Received', value: 'message.received' },
					{ name: 'Message Sent', value: 'message.sent' },
					{ name: 'Organization Sending Paused', value: 'organization.sending_paused' },
					{ name: 'Usage Threshold Reached', value: 'usage.threshold_reached' },
					{ name: 'Webhook Test', value: 'webhook.test' },
				],
			},
			{
				displayName: 'Mailbox Names or IDs',
				name: 'mailboxIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getMailboxes' },
				default: [],
				description:
					'Only events of these mailboxes, or of everything the API key may access if empty. Events without a mailbox (domain, usage and organization events) do not arrive when you choose one. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				displayOptions: { show: { webhookMode: ['automatic'] } },
			},
			{
				displayName: 'Mailbox IDs',
				name: 'mailboxFilter',
				type: 'string',
				default: '',
				placeholder: 'e.g. 0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b35',
				description:
					'Only events of these mailboxes, separated by commas, or every event the webhook sends if empty. Events without a mailbox (domain, usage and organization events) do not start the workflow when you set one. The Postyard node lists the IDs with Mailbox: Get Many.',
				displayOptions: { show: { webhookMode: ['manual'] } },
			},
			{
				displayName: 'Fetch Full Message',
				name: 'fetchMessage',
				type: 'boolean',
				default: false,
				description:
					"Whether to add the message with its body and attachment list to 'Message Received' events. Does not mark it read.",
				displayOptions: { show: { webhookMode: ['automatic'] } },
			},
			{
				displayName: 'Simplify',
				name: 'simplify',
				type: 'boolean',
				default: true,
				description:
					'Whether to return a simplified version of the response instead of the raw data',
				displayOptions: { show: { webhookMode: ['automatic'], fetchMessage: [true] } },
			},
			{
				displayName: 'Ignore Junk',
				name: 'ignoreJunk',
				type: 'boolean',
				default: true,
				description: 'Whether to skip received messages that are in the Junk folder',
				displayOptions: { show: { webhookMode: ['automatic'], fetchMessage: [true] } },
			},
		],
	};

	methods = {
		loadOptions: {
			async getMailboxes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return await mailboxOptions(this, credential);
			},
		},
		credentialTest: {
			async signingSecretTest(
				this: ICredentialTestFunctions,
				{ data }: ICredentialsDecrypted,
			): Promise<INodeCredentialTestResult> {
				return isSigningSecret(String(data?.signingSecret ?? '').trim())
					? { status: 'OK', message: 'This looks like a signing secret' }
					: { status: 'Error', message: 'A signing secret starts with whsec_. Copy all of it.' };
			},
		},
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				if (!isAutomatic(this)) return false;
				const { webhookId, settings } = registration(this);
				if (!webhookId || settings !== JSON.stringify(webhookInput(this))) return false;
				const webhooks = await listWebhooks(this);
				// Postyard disables a webhook after repeated failures: that one is created again.
				return webhooks.some(({ id, disabled_at: disabled }) => id === webhookId && !disabled);
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const stored = registration(this);
				if (!isAutomatic(this)) {
					// Only after a switch from the automatic mode, when its webhook could not be deleted.
					if (stored.webhookId) {
						this.logger.warn('Postyard Trigger: delete the old webhook in the Postyard app', {
							webhookId: stored.webhookId,
						});
					}
					forget(this);
					return true;
				}
				const input = webhookInput(this);
				// What an earlier activation left behind would count towards the limits on webhooks.
				for (const { id, url } of await listWebhooks(this)) {
					if (id === stored.webhookId || url === input.url) await deleteWebhook(this, id);
				}
				const { endpoint, secret } = (await postyardJson.call(this, {
					credential,
					method: 'POST',
					path: '/v1/webhooks',
					body: input,
				})) as { endpoint: WebhookEndpoint; secret: string };
				const created: Registration = {
					webhookId: endpoint.id,
					secret,
					settings: JSON.stringify(input),
				};
				Object.assign(this.getWorkflowStaticData('node'), created);
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const { webhookId } = registration(this);
				if (!webhookId) return true;
				try {
					await deleteWebhook(this, webhookId);
				} catch (error) {
					// Stopping the workflow must not depend on the API. The ID stays, so that the next
					// activation deletes the webhook.
					this.logger.error('Postyard Trigger: the webhook could not be deleted', {
						webhookId,
						error: (error as Error).message,
					});
					return false;
				}
				forget(this);
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const { rawBody } = this.getRequestObject() as unknown as { rawBody?: Buffer };
		const headers = this.getHeaderData();
		const valid =
			rawBody !== undefined &&
			isValidDelivery({
				secret: await signingSecret(this),
				id: headers['webhook-id'] as string | undefined,
				timestamp: headers['webhook-timestamp'] as string | undefined,
				signatures: headers['webhook-signature'] as string | undefined,
				rawBody,
				nowSeconds: Math.floor(Date.now() / 1000),
			});
		if (!valid) {
			this.getResponseObject().status(401).json({ message: 'Invalid webhook signature' });
			return { noWebhookResponse: true };
		}

		// Parsed from the signed bytes, so what was verified is what the workflow gets.
		const event = jsonParse<WebhookEvent>(rawBody.toString('utf8'));
		const events = this.getNodeParameter('events', []) as string[];
		const wanted =
			events.includes(event.type) || (events.includes('*') && event.type !== 'webhook.test');
		const automatic = isAutomatic(this);
		if (!wanted || (!automatic && !isWantedMailbox(this, event))) return {};

		const json: IDataObject = { ...event };
		const fetch = automatic && event.type === 'message.received';
		if (fetch && this.getNodeParameter('fetchMessage', false)) {
			const detail = await fetchMessage(this, event.data.message_id);
			if (detail?.message.folder === 'junk' && this.getNodeParameter('ignoreJunk', true)) return {};
			const mode = this.getNodeParameter('simplify', true) ? 'simplified' : 'raw';
			// `null`: the message was deleted, or moved out of reach, before it could be fetched.
			json.message = detail ? shapeMessageDetail(detail, { mode }) : null;
		}
		const item: INodeExecutionData = { json };
		return { workflowData: [[item]] };
	}
}

/**
 * The message of an event, or `null` when it is gone. Other API errors throw: n8n then answers
 * with an error, and Postyard delivers the event again later.
 */
async function fetchMessage(
	context: IWebhookFunctions,
	id: unknown,
): Promise<MessageDetail | null> {
	try {
		return (await postyardJson.call(context, {
			credential,
			method: 'GET',
			path: `/v1/messages/${pathSegment(id)}`,
		})) as MessageDetail;
	} catch (error) {
		if (error instanceof NodeApiError && error.httpCode === '404') return null;
		throw new NodeApiError(context.getNode(), error);
	}
}
