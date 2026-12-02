import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INode,
	IWebhookFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export type PostyardContext =
	| IExecuteFunctions
	| IHookFunctions
	| ILoadOptionsFunctions
	| IWebhookFunctions;

export interface PostyardResponse {
	statusCode: number;
	headers: IDataObject;
	body: unknown;
}

/** `postyardTriggerApi` is for the trigger's automatic mode only. */
export type ApiCredential = 'postyardApi' | 'postyardTriggerApi';

interface RequestOptions {
	/** `postyardApi` when left out. */
	credential?: ApiCredential;
	method: IHttpRequestMethods;
	path: string;
	qs?: IDataObject;
	body?: IDataObject;
	/** Set for a send: makes repeating the request safe. */
	idempotencyKey?: string;
	/** Return the body as a Buffer. */
	binary?: boolean;
	itemIndex?: number;
}

const DEFAULT_BASE_URL = 'https://api.postyard.dev';

/** What the user can do about an API error code. */
const HINTS: Record<string, string> = {
	unauthenticated: 'Check the API key in the credential.',
	missing_scope:
		"The API key lacks a permission. Reading needs mail.read, drafts need mail.draft and sending needs mail.send. The trigger's automatic mode needs the preset Read, draft and webhooks.",
	forbidden:
		"The API key may not do this. The trigger's automatic mode needs a key with the preset Read, draft and webhooks, and mailboxes that this key may access.",
	billing_required:
		'This needs an active subscription. Check the Plan page in the Postyard app. Reading and receiving still work.',
	not_found: 'Check the ID, and that the API key may access this mailbox.',
	idempotency_key_reused:
		"This 'Idempotency Key' already belongs to another message. Clear it or set another one.",
	idempotency_in_flight:
		"The first attempt is still running. Turn on 'Retry On Fail' in the node settings: a retry never sends twice.",
	rate_limited: "Slow down, or turn on 'Retry On Fail' in the node settings.",
	unavailable: "Try again later, or turn on 'Retry On Fail' in the node settings.",
	limit_reached:
		"Check the limits and the spending limit on the Plan page in the Postyard app. If a webhook limit is reached in the trigger's automatic mode, delete webhooks, or create another key when this one has 8.",
	already_sent: 'This draft is already sent.',
	invalid: 'Change the named field and try again.',
};

/** Added when a send may have gone out although its answer did not arrive. */
const UNKNOWN_SEND =
	"The message may have been sent: check the Sent folder before you run the workflow again. With 'Retry On Fail' in the node settings, n8n repeats the send safely.";

/**
 * Encodes an ID for a URL path. IDs come from expressions and AI tools, so an empty one and a dot
 * segment, which would change the route, give `undefined`.
 */
export function pathSegment(id: unknown): string | undefined {
	const value = String(id ?? '').trim();
	return value === '' || value === '.' || value === '..' ? undefined : encodeURIComponent(value);
}

/** The error envelope `{ "error": { code, message, request_id } }`, if the body has one. */
function parseErrorEnvelope(body: unknown): IDataObject | undefined {
	let parsed: unknown = body;
	if (Buffer.isBuffer(body) || body instanceof ArrayBuffer || typeof body === 'string') {
		const text = typeof body === 'string' ? body : Buffer.from(body as Buffer).toString('utf8');
		try {
			parsed = JSON.parse(text);
		} catch {
			return undefined;
		}
	}
	const envelope = (parsed as IDataObject | null)?.error;
	return typeof envelope === 'object' && envelope !== null ? (envelope as IDataObject) : undefined;
}

function toNodeApiError(
	node: INode,
	response: PostyardResponse,
	{ itemIndex, idempotencyKey }: RequestOptions,
): NodeApiError {
	const { statusCode, headers } = response;
	const envelope = parseErrorEnvelope(response.body);
	const code = String(envelope?.code ?? `http_${statusCode}`);
	const message = String(envelope?.message ?? `Postyard answered with HTTP ${statusCode}`);
	const description = [
		HINTS[code],
		idempotencyKey && statusCode >= 500 ? UNKNOWN_SEND : undefined,
		headers['retry-after'] ? `Retry after ${String(headers['retry-after'])} seconds.` : undefined,
		envelope?.request_id ? `Request ID: ${String(envelope.request_id)}` : undefined,
	]
		.filter(Boolean)
		.join(' ');
	return new NodeApiError(node, { code, message, statusCode } as JsonObject, {
		message: `${message} (${code})`,
		description,
		httpCode: String(statusCode),
		itemIndex,
	});
}

/** Calls the API and returns the full response. Anything but a 2xx throws a `NodeApiError`. */
export async function postyardRequest(
	this: PostyardContext,
	request: RequestOptions,
): Promise<PostyardResponse> {
	const { credential = 'postyardApi', itemIndex, idempotencyKey } = request;
	const credentials = await this.getCredentials<{ baseUrl?: string }>(credential, itemIndex);
	const options: IHttpRequestOptions = {
		method: request.method,
		url: `${(credentials.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '')}${request.path}`,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		disableFollowRedirect: true,
		...(request.binary ? { encoding: 'arraybuffer' } : { json: true }),
		...(request.qs ? { qs: request.qs } : {}),
		...(request.body ? { body: request.body } : {}),
		...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
	};

	let response: PostyardResponse;
	try {
		response = (await this.helpers.httpRequestWithAuthentication.call(
			this,
			credential,
			options,
		)) as PostyardResponse;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			itemIndex,
			...(idempotencyKey ? { description: UNKNOWN_SEND } : {}),
		});
	}
	if (response.statusCode < 200 || response.statusCode > 299) {
		throw toNodeApiError(this.getNode(), response, request);
	}
	return response;
}

/** Calls the API and returns the JSON body. */
export async function postyardJson<T>(
	this: PostyardContext,
	request: Omit<RequestOptions, 'binary'>,
): Promise<T> {
	return (await postyardRequest.call(this, request)).body as T;
}
