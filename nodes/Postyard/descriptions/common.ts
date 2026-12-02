import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

/** Shows a field for the given operations of a resource. */
export function showFor(
	resource: string[],
	operation: string[],
): INodeProperties['displayOptions'] {
	return { show: { resource, operation } };
}

export function mailboxField(resource: string, operation: string[]): INodeProperties {
	return {
		displayName: 'Mailbox',
		name: 'mailboxId',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		description: 'The mailbox to write from',
		displayOptions: showFor([resource], operation),
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchMailboxes', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 018f3c1e-5b7a-7c3d-9a51-2f6f3c8e1b20',
			},
		],
	};
}

export function messageIdField(resource: string, operation: string[]): INodeProperties {
	return {
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 018f3c1e-5b7a-7c3d-9a51-2f6f3c8e1b20',
		description: 'The ID of the message, for example from the trigger or from a conversation',
		displayOptions: showFor([resource], operation),
	};
}

export function draftIdField(operation: string[]): INodeProperties {
	return {
		displayName: 'Draft ID',
		name: 'draftId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 018f3c1e-5b7a-7c3d-9a51-2f6f3c8e1b20',
		description: 'The ID of the draft. Updating a draft does not change it.',
		displayOptions: showFor(['draft'], operation),
	};
}

export function recipientsAndSubject(resource: string, operation: string[]): INodeProperties[] {
	return [
		{
			displayName: 'To',
			name: 'to',
			type: 'string',
			required: resource === 'send',
			default: '',
			placeholder: 'e.g. nathan@example.com',
			description: 'Email addresses, separated by commas',
			displayOptions: showFor([resource], operation),
		},
		{
			displayName: 'Subject',
			name: 'subject',
			type: 'string',
			default: '',
			placeholder: 'e.g. Your order',
			description: 'The subject of the message',
			displayOptions: showFor([resource], operation),
		},
	];
}

export function textField(resource: string, operation: string[]): INodeProperties {
	return {
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 5 },
		default: '',
		description: "The message as plain text. Leave empty to derive it from 'HTML'.",
		displayOptions: showFor([resource], operation),
	};
}

export function replyAllField(resource: string, operation: string[]): INodeProperties {
	return {
		displayName: 'Reply All',
		name: 'replyAll',
		type: 'boolean',
		default: false,
		description: 'Whether to also address everyone else on the original message',
		displayOptions: showFor([resource], operation),
	};
}

export const htmlOption: INodeProperties = {
	displayName: 'HTML',
	name: 'html',
	type: 'string',
	typeOptions: { rows: 5 },
	default: '',
	description:
		"The message as HTML, sent with 'Text' as its alternative. Postyard keeps simple formatting only: paragraphs, emphasis, lists, quotes, headings and links.",
};

export const recipientOptions: INodeProperties[] = [
	{
		displayName: 'BCC',
		name: 'bcc',
		type: 'string',
		default: '',
		placeholder: 'e.g. nathan@example.com',
		description: 'Email addresses, separated by commas',
	},
	{
		displayName: 'CC',
		name: 'cc',
		type: 'string',
		default: '',
		placeholder: 'e.g. nathan@example.com',
		description: 'Email addresses, separated by commas',
	},
	{
		displayName: 'From',
		name: 'from',
		type: 'string',
		default: '',
		placeholder: 'e.g. support@example.com',
		description:
			"One of the mailbox's own addresses, such as an alias. Leave empty for its main address.",
	},
];

export const idempotencyOption: INodeProperties = {
	displayName: 'Idempotency Key',
	name: 'idempotencyKey',
	type: 'string',
	default: '',
	placeholder: 'e.g. order-1234-confirmation',
	description:
		"Sending the same message again with the same key never sends it twice, for 180 days. Leave empty to create one automatically: it stays the same when 'Retry On Fail' repeats the item in this execution. 1 to 255 characters, without spaces.",
};

export function optionsCollection(
	resource: string,
	operation: string[],
	options: INodeProperties[],
): INodeProperties {
	return {
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: showFor([resource], operation),
		options,
	};
}

export function paging(resource: string): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: showFor([resource], ['getAll']),
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1 },
			default: 50,
			description: 'Max number of results to return',
			displayOptions: { show: { resource: [resource], operation: ['getAll'], returnAll: [false] } },
		},
	];
}

/**
 * 'Simplify' in a workflow, and 'Output' when an AI agent uses the node as a tool, where the
 * fields can be chosen one by one (n8n UX guidelines).
 */
export function outputFields(
	resource: string,
	operation: string[],
	fields: INodePropertyOptions[],
): INodeProperties[] {
	return [
		{
			displayName: 'Simplify',
			name: 'simplify',
			type: 'boolean',
			default: true,
			description: 'Whether to return a simplified version of the response instead of the raw data',
			displayOptions: { show: { resource: [resource], operation, '@tool': [false] } },
		},
		{
			displayName: 'Output',
			name: 'output',
			type: 'options',
			default: 'simplified',
			description: 'Which fields the AI agent gets',
			displayOptions: { show: { resource: [resource], operation, '@tool': [true] } },
			options: [
				{ name: 'Raw', value: 'raw', description: 'All available fields' },
				{
					name: 'Selected Fields',
					value: 'selectedFields',
					description: 'Only the fields you choose',
				},
				{ name: 'Simplified', value: 'simplified', description: 'The most useful fields' },
			],
		},
		{
			displayName: 'Fields',
			name: 'fields',
			type: 'multiOptions',
			default: [],
			description: 'The fields to return. The ID is always included.',
			displayOptions: {
				show: { resource: [resource], operation, output: ['selectedFields'], '@tool': [true] },
			},
			options: fields,
		},
	];
}

/** Dropdown entries for API field names. */
export function fieldOptions(names: string[]): INodePropertyOptions[] {
	return names.map((value) => ({
		name: value
			.split('_')
			.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
			.join(' '),
		value,
	}));
}

export const messageViewFields = [
	'attachment_count',
	'cc',
	'conversation_id',
	'direction',
	'drafted_by',
	'folder',
	'from',
	'from_name',
	'has_attachments',
	'is_handled',
	'is_read',
	'mailbox_id',
	'preview',
	'received_at',
	'reply_to',
	'scheduled_send',
	'subject',
	'to',
];
