import type { INodeProperties } from 'n8n-workflow';
import { fieldOptions, outputFields, paging, showFor } from './common';

const summaryFields = [
	'attachment_count',
	'draft_by',
	'has_attachments',
	'last_message_at',
	'latest_from',
	'latest_from_name',
	'mailbox_address',
	'mailbox_id',
	'message_count',
	'participants',
	'preview',
	'scheduled_at',
	'subject',
	'unread',
];

export const conversationDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['conversation'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description:
					'Retrieve a conversation and its messages, oldest first. Does not mark it read.',
				action: 'Get a conversation',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of conversations, newest first. Does not mark them read.',
				action: 'Get many conversations',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Conversation',
		name: 'conversationId',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		description:
			"The conversation to retrieve. Message bodies are not included: use 'Message: Get' for those.",
		displayOptions: showFor(['conversation'], ['get']),
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchConversations', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 018f3c1e-5b7a-7c3d-9a51-2f6f3c8e1b20',
			},
		],
	},
	...paging('conversation'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add filter',
		default: {},
		displayOptions: showFor(['conversation'], ['getAll']),
		options: [
			{
				displayName: 'Folder',
				name: 'folder',
				type: 'options',
				options: [
					{ name: 'All', value: 'all' },
					{ name: 'Drafts', value: 'drafts' },
					{ name: 'Inbox', value: 'inbox' },
					{ name: 'Junk', value: 'junk' },
					{ name: 'Sent', value: 'sent' },
				],
				default: 'inbox',
				description: 'Only conversations with a message in this folder. The inbox if not set.',
			},
			{
				displayName: 'Has Attachments',
				name: 'has_attachments',
				type: 'boolean',
				default: true,
				description: 'Whether to return only conversations with a message that carries files',
			},
			{
				displayName: 'Include Handled',
				name: 'include_handled',
				type: 'boolean',
				default: false,
				description:
					'Whether to return conversations whose received messages are all marked handled. They are returned if not set.',
			},
			{
				displayName: 'Last Message Since',
				name: 'since',
				type: 'dateTime',
				default: '',
				description: 'Only conversations whose last message is at or after this time',
			},
			{
				displayName: 'Mailbox Name or ID',
				name: 'mailbox_id',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getMailboxes' },
				default: '',
				description:
					'Only conversations of this mailbox. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Search',
				name: 'q',
				type: 'string',
				default: '',
				placeholder: 'e.g. invoice',
				description:
					'Words to find in subjects, senders, recipients and previews, at most 8. Bodies are not searched.',
			},
			{
				displayName: 'Unread Only',
				name: 'unread_only',
				type: 'boolean',
				default: true,
				description: 'Whether to return only conversations with an unread message',
			},
			{
				displayName: 'With Agent Drafts Only',
				name: 'agent_drafts',
				type: 'boolean',
				default: true,
				description:
					'Whether to return only conversations with a draft written by an API key or connection',
			},
		],
	},
	...outputFields('conversation', ['getAll'], fieldOptions(summaryFields)),
	...outputFields('conversation', ['get'], fieldOptions([...summaryFields, 'messages'].sort())),
];
