import type { IDataObject } from 'n8n-workflow';

export interface Mailbox extends IDataObject {
	id: string;
	address: string;
	display_name: string;
}

export interface ConversationSummary extends IDataObject {
	id: string;
	subject: string;
	latest_from?: string | null;
}

export interface Message extends IDataObject {
	id: string;
	folder: string;
}

export interface Attachment extends IDataObject {
	id: string;
	name?: string | null;
	content_type: string;
}

export interface MessageDetail extends IDataObject {
	message: Message;
	attachments: Attachment[];
	text?: string | null;
	html?: string | null;
	/** `text` is the preview: the message has no text part. */
	text_is_preview?: boolean;
}

export interface ConversationDetail extends IDataObject {
	conversation: ConversationSummary;
	messages: Message[];
}

export interface WebhookEndpoint extends IDataObject {
	id: string;
	url: string;
	disabled_at?: string | null;
}

export interface WebhookEvent extends IDataObject {
	id: string;
	type: string;
	data: IDataObject;
}
