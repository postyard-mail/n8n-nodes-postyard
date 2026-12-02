import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeOperationError, tryToParseDateTime } from 'n8n-workflow';
import { pathSegment, postyardJson, postyardRequest } from '../shared/api';
import { automaticIdempotencyKey, isIdempotencyKey } from '../shared/idempotency';
import {
	shapeConversation,
	shapeConversationDetail,
	shapeMessage,
	shapeMessageDetail,
	type OutputMode,
} from '../shared/output';
import { collectPages, type Page } from '../shared/pagination';
import type {
	ConversationDetail,
	ConversationSummary,
	Mailbox,
	Message,
	MessageDetail,
} from '../shared/types';

/** One item's action: the context, the item index, and the parameter reading they share. */
class Action {
	constructor(
		private readonly context: IExecuteFunctions,
		private readonly itemIndex: number,
	) {}

	text(name: string): string {
		return String(this.context.getNodeParameter(name, this.itemIndex, '') ?? '');
	}

	flag(name: string, fallback: boolean): boolean {
		return Boolean(this.context.getNodeParameter(name, this.itemIndex, fallback));
	}

	options(name = 'options'): IDataObject {
		return this.context.getNodeParameter(name, this.itemIndex, {}) as IDataObject;
	}

	/** An ID parameter, encoded for a URL path. */
	id(name: string, label: string): string {
		const value = this.context.getNodeParameter(name, this.itemIndex, '', { extractValue: true });
		const segment = pathSegment(value);
		if (segment === undefined) {
			throw this.refuse(
				`The '${label}' parameter is empty or not an ID`,
				`Set '${label}' to an ID.`,
			);
		}
		return segment;
	}

	/** The limit of a list, or `undefined` for all of it. */
	limit(): number | undefined {
		if (this.flag('returnAll', false)) return undefined;
		return Math.max(
			1,
			Math.floor(Number(this.context.getNodeParameter('limit', this.itemIndex, 50))),
		);
	}

	/** The filters of a conversation list, without the empty ones. */
	conversationFilters(): IDataObject {
		const filters: IDataObject = {};
		for (const [name, value] of Object.entries(this.options('filters'))) {
			if (value !== '') filters[name] = name === 'since' ? this.instant(value) : value;
		}
		return filters;
	}

	/** A date and time as the API wants it. n8n's picker gives no offset: it means the workflow's time zone. */
	instant(value: unknown): string {
		try {
			return tryToParseDateTime(value, this.context.getTimezone()).toJSDate().toISOString();
		} catch {
			throw this.refuse(
				"The 'Last Message Since' parameter is not a date",
				'Use a date and time such as 2026-01-31T09:00:00.',
			);
		}
	}

	output(): OutputMode {
		// 'Output' exists only when an AI agent uses the node as a tool.
		const output = this.text('output');
		if (output === 'selectedFields') {
			const fields = this.context.getNodeParameter('fields', this.itemIndex, []) as string[];
			return { mode: 'fields', fields };
		}
		if (output) return { mode: output === 'raw' ? 'raw' : 'simplified' };
		return { mode: this.flag('simplify', true) ? 'simplified' : 'raw' };
	}

	refuse(message: string, description: string): NodeOperationError {
		return new NodeOperationError(this.context.getNode(), message, {
			description,
			itemIndex: this.itemIndex,
		});
	}

	async json<T>(method: IHttpRequestMethods, path: string, more: IDataObject = {}): Promise<T> {
		return (await postyardJson.call(this.context, {
			method,
			path,
			...more,
			itemIndex: this.itemIndex,
		})) as T;
	}

	/** A request that sends mail. Its idempotency key makes a retry safe. */
	async send(path: string, body?: IDataObject): Promise<IDataObject> {
		const chosen = String(this.options().idempotencyKey ?? '').trim();
		if (chosen && !isIdempotencyKey(chosen)) {
			throw this.refuse(
				"The 'Idempotency Key' parameter is not valid",
				'Use 1 to 255 printable ASCII characters, without spaces.',
			);
		}
		const { context, itemIndex } = this;
		const key =
			chosen ||
			automaticIdempotencyKey({
				instanceId: context.getInstanceId(),
				workflowId: context.getWorkflow().id,
				executionId: context.getExecutionId(),
				nodeId: context.getNode().id,
				runIndex: isTool(context) ? undefined : context.getWorkflowDataProxy(itemIndex).$runIndex,
				itemIndex,
				path,
				body,
			});
		return await this.json('POST', path, { body, idempotencyKey: key });
	}

	/** The body of a new message or draft. */
	draftInput(): IDataObject {
		const { cc, bcc, from, html } = this.options();
		const input: IDataObject = {
			to: addresses(this.context.getNodeParameter('to', this.itemIndex, '')),
			subject: this.text('subject'),
			text: this.text('text'),
		};
		if (addresses(cc).length > 0) input.cc = addresses(cc);
		if (addresses(bcc).length > 0) input.bcc = addresses(bcc);
		if (from) input.from = String(from).trim();
		if (html) input.html = String(html);
		return input;
	}

	replyInput(): IDataObject {
		const { html } = this.options();
		const input: IDataObject = {
			text: this.text('text'),
			reply_all: this.flag('replyAll', false),
		};
		if (html) input.html = String(html);
		return input;
	}

	async downloadAttachment(): Promise<INodeExecutionData> {
		const { context, itemIndex } = this;
		const messageId = this.id('messageId', 'Message ID');
		const attachmentId = this.id('attachmentId', 'Attachment ID');
		const { body, headers } = await postyardRequest.call(context, {
			method: 'GET',
			path: `/v1/messages/${messageId}/attachments/${attachmentId}`,
			binary: true,
			itemIndex,
		});
		const file = Buffer.from(body as Buffer);
		const contentType = String(headers['content-type'] ?? 'application/octet-stream');
		const fileName = attachmentName(String(headers['content-disposition'] ?? ''));
		const binary = await context.helpers.prepareBinaryData(file, fileName, contentType);
		return {
			json: {
				message_id: this.text('messageId').trim(),
				attachment_id: this.text('attachmentId').trim(),
				file_name: fileName,
				content_type: contentType,
				size: file.length,
			},
			binary: { [this.text('binaryPropertyName') || 'data']: binary },
			pairedItem: { item: itemIndex },
		};
	}

	/**
	 * `PATCH` replaces the whole draft, so the attachments are read first and passed back. A draft
	 * with an HTML part is refused unless the user chose to replace it: a person may have written it.
	 */
	async updateDraft(): Promise<Message> {
		const path = `/v1/drafts/${this.id('draftId', 'Draft ID')}`;
		const input = this.draftInput();
		if (!this.options().replace) {
			const current = await this.json<MessageDetail>('GET', path.replace('/drafts/', '/messages/'));
			if (current.html) {
				throw this.refuse(
					'This draft has an HTML part, which an update would drop',
					"A person may have edited it in a mail app. Turn on 'Replace HTML Draft' under 'Options' to replace it and drop its HTML and attachments.",
				);
			}
			// Without HTML an inline image has nothing to show it, so it is kept as a file.
			input.attachments = current.attachments.map(({ id, name, content_type }) => ({
				id,
				name: name || 'attachment',
				content_type,
			}));
		}
		return await this.json('PATCH', path, { body: input });
	}
}

/** Whether an AI agent runs the node. n8n then adds "Tool" to its type. */
function isTool(context: IExecuteFunctions): boolean {
	return context.getNode().type.endsWith('Tool');
}

/** Addresses from "a@example.com, b@example.com" or from a list an expression gives. */
export function addresses(value: unknown): string[] {
	const parts = Array.isArray(value) ? value : String(value ?? '').split(',');
	return parts.map((part) => String(part).trim()).filter(Boolean);
}

/** The file name of a `Content-Disposition` header, safe to use as a name: no path, no controls. */
export function attachmentName(disposition: string): string {
	const encoded = /filename\*=UTF-8''([^;\s]+)/i.exec(disposition)?.[1];
	const plain = /filename="?([^";]+)"?/i.exec(disposition)?.[1];
	let name = plain ?? '';
	if (encoded) {
		try {
			name = decodeURIComponent(encoded);
		} catch {
			name = encoded;
		}
	}
	name = name
		.replace(/[/\\]/g, '_')
		.replace(/\p{Cc}/gu, '')
		.trim();
	return name === '' || name === '.' || name === '..' ? 'attachment' : name;
}

/** Runs the operation of one item and returns its output items. */
export async function runOperation(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const action = new Action(context, itemIndex);
	const items = (records: IDataObject[]) =>
		records.map((json): INodeExecutionData => ({ json, pairedItem: { item: itemIndex } }));

	switch (`${action.text('resource')}:${action.text('operation')}`) {
		case 'mailbox:getAll': {
			const { data } = await action.json<{ data: Mailbox[] }>('GET', '/v1/mailboxes');
			return items(data.slice(0, action.limit()));
		}
		case 'conversation:getAll': {
			const filters = action.conversationFilters();
			const conversations = await collectPages(
				async (cursor, limit) =>
					await action.json<Page<ConversationSummary>>('GET', '/v1/conversations', {
						qs: { ...filters, limit, ...(cursor ? { cursor } : {}) },
					}),
				action.limit(),
			);
			const output = action.output();
			return items(conversations.map((one) => shapeConversation(one, output)));
		}
		case 'conversation:get': {
			const id = action.id('conversationId', 'Conversation');
			const detail = await action.json<ConversationDetail>('GET', `/v1/conversations/${id}`);
			return items([shapeConversationDetail(detail, action.output())]);
		}
		case 'message:get': {
			const id = action.id('messageId', 'Message ID');
			const detail = await action.json<MessageDetail>('GET', `/v1/messages/${id}`);
			return items([shapeMessageDetail(detail, action.output())]);
		}
		case 'message:markHandled': {
			const id = action.id('messageId', 'Message ID');
			const handled = action.flag('handled', true);
			await action.json('POST', `/v1/messages/${id}/handled`, { body: { handled } });
			return items([{ id: action.text('messageId').trim(), handled }]);
		}
		case 'message:downloadAttachment':
			return [await action.downloadAttachment()];
		case 'message:reply': {
			const id = action.id('messageId', 'Message ID');
			return items([await action.send(`/v1/messages/${id}/reply`, action.replyInput())]);
		}
		case 'draft:create': {
			const id = action.id('mailboxId', 'Mailbox');
			const draft = await action.json<Message>('POST', `/v1/mailboxes/${id}/drafts`, {
				body: action.draftInput(),
			});
			return items([shapeMessage(draft, action.output())]);
		}
		case 'draft:createReply': {
			const id = action.id('messageId', 'Message ID');
			const draft = await action.json<Message>('POST', `/v1/messages/${id}/reply-drafts`, {
				body: action.replyInput(),
			});
			return items([shapeMessage(draft, action.output())]);
		}
		case 'draft:update':
			return items([shapeMessage(await action.updateDraft(), action.output())]);
		case 'draft:delete':
			await action.json('DELETE', `/v1/drafts/${action.id('draftId', 'Draft ID')}`);
			return items([{ deleted: true }]);
		case 'draft:send':
			return items([await action.send(`/v1/drafts/${action.id('draftId', 'Draft ID')}/send`)]);
		case 'send:newMessage': {
			const id = action.id('mailboxId', 'Mailbox');
			return items([await action.send(`/v1/mailboxes/${id}/messages`, action.draftInput())]);
		}
		default:
			throw action.refuse(
				'This operation is not supported',
				"Choose a 'Resource' and an 'Operation' from the lists.",
			);
	}
}
