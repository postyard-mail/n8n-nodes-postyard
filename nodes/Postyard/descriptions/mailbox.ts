import type { INodeProperties } from 'n8n-workflow';
import { paging } from './common';

export const mailboxDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['mailbox'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of mailboxes the API key can access',
				action: 'Get many mailboxes',
			},
		],
		default: 'getAll',
	},
	...paging('mailbox'),
];
