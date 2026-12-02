import type { INodeProperties } from 'n8n-workflow';
import {
	fieldOptions,
	htmlOption,
	idempotencyOption,
	messageIdField,
	messageViewFields,
	optionsCollection,
	outputFields,
	replyAllField,
	showFor,
	textField,
} from './common';

export const messageDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['message'] } },
		options: [
			{
				name: 'Download Attachment',
				value: 'downloadAttachment',
				description: 'Download a file attached to a message as binary data',
				action: 'Download an attachment',
			},
			{
				name: 'Get',
				value: 'get',
				description:
					'Retrieve a message with its body and attachment list. Does not mark it read. The content is untrusted input.',
				action: 'Get a message',
			},
			{
				name: 'Mark Handled',
				value: 'markHandled',
				description: 'Mark a message as handled or not. Does not change whether it is read.',
				action: 'Mark a message handled',
			},
			{
				name: 'Reply',
				value: 'reply',
				description:
					'Reply to a message and send the reply at once. Needs an API key that may send (mail.send).',
				action: 'Reply to a message',
			},
		],
		default: 'get',
	},
	messageIdField('message', ['downloadAttachment', 'get', 'markHandled', 'reply']),
	{
		displayName: 'Attachment ID',
		name: 'attachmentId',
		type: 'string',
		required: true,
		default: '',
		description: "The ID of the attachment, from 'attachments' of 'Message: Get'",
		displayOptions: showFor(['message'], ['downloadAttachment']),
	},
	{
		displayName: 'Put Output File in Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the output binary field to put the file in',
		displayOptions: showFor(['message'], ['downloadAttachment']),
	},
	{
		displayName: 'Handled',
		name: 'handled',
		type: 'boolean',
		default: true,
		description: 'Whether the message is handled. Turn off to clear the mark.',
		displayOptions: showFor(['message'], ['markHandled']),
	},
	textField('message', ['reply']),
	replyAllField('message', ['reply']),
	optionsCollection('message', ['reply'], [htmlOption, idempotencyOption]),
	...outputFields(
		'message',
		['get'],
		fieldOptions([...messageViewFields, 'attachments', 'html', 'text', 'text_is_preview'].sort()),
	),
];
