import type { IDataObject } from 'n8n-workflow';
import type { ConversationDetail, ConversationSummary, Message, MessageDetail } from './types';

/** How a record is shaped for the next node. `fields` applies to AI tools only. */
export type OutputMode =
	| { mode: 'raw' }
	| { mode: 'simplified' }
	| { mode: 'fields'; fields: string[] };

const MESSAGE_FIELDS = [
	'id',
	'conversation_id',
	'mailbox_id',
	'folder',
	'from',
	'to',
	'cc',
	'subject',
	'preview',
	'received_at',
];

const CONVERSATION_FIELDS = [
	'id',
	'mailbox_id',
	'mailbox_address',
	'subject',
	'latest_from',
	'participants',
	'preview',
	'last_message_at',
	'message_count',
	'unread',
];

const CONVERSATION_MESSAGE_FIELDS = [
	'id',
	'direction',
	'folder',
	'from',
	'to',
	'preview',
	'received_at',
	'is_handled',
	'has_attachments',
];

function pick(source: IDataObject, fields: string[]): IDataObject {
	const picked: IDataObject = {};
	for (const field of fields) {
		if (source[field] !== undefined) picked[field] = source[field];
	}
	return picked;
}

function shape(raw: IDataObject, flat: IDataObject, simplified: IDataObject, output: OutputMode) {
	if (output.mode === 'raw') return raw;
	return output.mode === 'simplified' ? simplified : pick(flat, ['id', ...output.fields]);
}

/** A message or draft without its body. */
export function shapeMessage(message: Message, output: OutputMode): IDataObject {
	return shape(message, message, pick(message, MESSAGE_FIELDS), output);
}

/** A message with its body: text, or the HTML of a message without a text part. */
export function shapeMessageDetail(detail: MessageDetail, output: OutputMode): IDataObject {
	const { message, ...rest } = detail;
	const body: IDataObject =
		detail.html && (detail.text_is_preview || !detail.text)
			? { html: detail.html }
			: { text: detail.text ?? '' };
	const simplified = {
		...pick(message, ['id', 'conversation_id', 'mailbox_id', 'folder', 'from', 'to']),
		...pick(message, ['subject', 'received_at']),
		...body,
		attachments: detail.attachments,
	};
	return shape(detail, { ...message, ...rest }, simplified, output);
}

export function shapeConversation(
	conversation: ConversationSummary,
	output: OutputMode,
): IDataObject {
	return shape(conversation, conversation, pick(conversation, CONVERSATION_FIELDS), output);
}

export function shapeConversationDetail(
	detail: ConversationDetail,
	output: OutputMode,
): IDataObject {
	const { conversation, messages } = detail;
	const simplified = {
		...pick(conversation, ['id', 'mailbox_id', 'mailbox_address', 'subject', 'participants']),
		...pick(conversation, ['last_message_at', 'message_count', 'unread']),
		messages: messages.map((message) => pick(message, CONVERSATION_MESSAGE_FIELDS)),
	};
	return shape(detail, { ...conversation, messages }, simplified, output);
}
