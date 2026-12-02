import type { INodeProperties } from 'n8n-workflow';
import {
	draftIdField,
	fieldOptions,
	htmlOption,
	idempotencyOption,
	mailboxField,
	messageIdField,
	messageViewFields,
	optionsCollection,
	outputFields,
	recipientOptions,
	recipientsAndSubject,
	replyAllField,
	textField,
} from './common';

export const draftDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['draft'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create a new draft for a person to review. Nothing is sent.',
				action: 'Create a draft',
			},
			{
				name: 'Create Reply',
				value: 'createReply',
				description:
					'Create a draft that answers a message in its conversation, for a person to review. Nothing is sent.',
				action: 'Create a reply draft',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete an unsent draft permanently',
				action: 'Delete a draft',
			},
			{
				name: 'Send',
				value: 'send',
				description: 'Send an existing draft. Needs an API key that may send (mail.send).',
				action: 'Send a draft',
			},
			{
				name: 'Update',
				value: 'update',
				description:
					'Replace the recipients, subject and body of an unsent draft. Its attachments are kept.',
				action: 'Update a draft',
			},
		],
		default: 'create',
	},
	mailboxField('draft', ['create']),
	messageIdField('draft', ['createReply']),
	draftIdField(['delete', 'send', 'update']),
	...recipientsAndSubject('draft', ['create', 'update']),
	textField('draft', ['create', 'createReply', 'update']),
	replyAllField('draft', ['createReply']),
	optionsCollection('draft', ['create'], [...recipientOptions, htmlOption]),
	optionsCollection('draft', ['createReply'], [htmlOption]),
	optionsCollection('draft', ['send'], [idempotencyOption]),
	optionsCollection(
		'draft',
		['update'],
		[
			...recipientOptions,
			htmlOption,
			{
				displayName: 'Replace HTML Draft',
				name: 'replace',
				type: 'boolean',
				default: false,
				description:
					"Whether to replace a draft that has an HTML part, such as one a person edited in a mail app. This drops its HTML and its attachments. Without it, 'Update' refuses such a draft.",
			},
		],
	),
	...outputFields('draft', ['create', 'createReply', 'update'], fieldOptions(messageViewFields)),
];
