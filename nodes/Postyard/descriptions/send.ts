import type { INodeProperties } from 'n8n-workflow';
import {
	htmlOption,
	idempotencyOption,
	mailboxField,
	optionsCollection,
	recipientOptions,
	recipientsAndSubject,
	textField,
} from './common';

export const sendDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['send'] } },
		options: [
			{
				name: 'New Message',
				value: 'newMessage',
				description:
					"Send a new message at once. Needs an API key that may send (mail.send). Use 'Draft: Create' to let a person review it first.",
				action: 'Send a new message',
			},
		],
		default: 'newMessage',
	},
	mailboxField('send', ['newMessage']),
	...recipientsAndSubject('send', ['newMessage']),
	textField('send', ['newMessage']),
	optionsCollection('send', ['newMessage'], [...recipientOptions, htmlOption, idempotencyOption]),
];
